"""
OMS Tools - Business logic functions that the Agent can call.
These tools execute real SQL queries and enforce permissions.
"""
import logging
from decimal import Decimal
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit_models import ActionType
from app.models.oms_models import Customer, Order, OrderStatus, Product
from app.services.knowledge_integrations import search_knowledge
from app.services.order_service import (
    DomainError,
    transition_order,
)
from app.services.order_service import (
    apply_discount as apply_order_discount,
)
from app.services.order_service import (
    issue_refund as issue_order_refund,
)

logger = logging.getLogger(__name__)


class ToolError(Exception):
    """Exception raised when a tool execution fails."""
    pass


class PermissionDenied(Exception):
    """Exception raised when an action requires higher permission level."""
    pass


# ============================================================================
# READ OPERATIONS (No approval needed)
# ============================================================================

async def get_order_details(db: AsyncSession, order_id: int) -> Dict[str, Any]:
    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()
    if not order:
        raise ToolError(f"Order {order_id} not found")
    return {
        "id": order.id,
        "customer_id": order.customer_id,
        "status": order.status.value,
        "total_amount": float(order.total_amount),
        "discount_percent": float(order.discount_percent),
        "refunded_amount": float(order.refunded_amount),
        "inventory_reserved": order.inventory_reserved,
        "items": [
            {
                "product_id": item.product_id,
                "product_name": item.product_name,
                "sku": item.sku,
                "quantity": item.quantity,
                "unit_price": float(item.unit_price),
                "line_total": float(item.line_total),
            }
            for item in order.items
        ],
        "shipping_address": order.shipping_address,
        "notes": order.notes,
        "is_stuck": order.is_stuck,
        "stuck_reason": order.stuck_reason,
        "created_at": order.created_at.isoformat() if order.created_at else None,
    }


async def get_customer_details(db: AsyncSession, customer_id: int) -> Dict[str, Any]:
    """
    Retrieve customer details by ID.
    Permission: READ
    """
    result = await db.execute(
        select(Customer)
        .where(Customer.id == customer_id)
    )
    customer = result.scalar_one_or_none()
    
    if not customer:
        raise ToolError(f"Customer {customer_id} not found")
    
    return {
        "id": customer.id,
        "email": customer.email,
        "name": customer.name,
        "tier": customer.tier,
        "created_at": customer.created_at.isoformat() if customer.created_at else None,
    }


async def check_inventory(db: AsyncSession, sku: str) -> Dict[str, Any]:
    """
    Check current stock level for a product SKU.
    Permission: READ
    """
    result = await db.execute(
        select(Product)
        .where(Product.sku == sku)
    )
    product = result.scalar_one_or_none()
    
    if not product:
        raise ToolError(f"Product with SKU {sku} not found")
    
    return {
        "product_id": product.id,
        "sku": product.sku,
        "name": product.name,
        "stock_level": product.stock_level,
        "price": float(product.price),
    }


async def search_orders_by_status(
    db: AsyncSession, 
    status: str, 
    limit: int = 50
) -> List[Dict[str, Any]]:
    """
    Search for orders by status.
    Permission: READ
    """
    try:
        order_status = OrderStatus(status)
    except ValueError as exc:
        raise ToolError(f"Invalid order status: {status}") from exc
    
    result = await db.execute(
        select(Order)
        .where(Order.status == order_status)
        .limit(limit)
    )
    orders = result.scalars().all()
    
    return [
        {
            "id": order.id,
            "customer_id": order.customer_id,
            "status": order.status.value,
            "total_amount": float(order.total_amount),
            "is_stuck": order.is_stuck,
        }
        for order in orders
    ]


# ============================================================================
# READ-ONLY EXTERNAL KNOWLEDGE
# ============================================================================

async def search_operational_knowledge(
    _db: AsyncSession,
    query: str,
    top_k: int = 3,
) -> Dict[str, Any]:
    """Return source passages for an operator or administrator to review.

    Retrieved text is supporting evidence, not an authorization signal and never
    a substitute for the OMS approval policy. Provider outages are non-fatal.
    """
    bounded_top_k = min(max(top_k, 1), 5)
    try:
        result = await search_knowledge(query.strip(), top_k=bounded_top_k)
    except Exception:
        # Knowledge retrieval is optional at runtime. Its outage must not turn a
        # safe investigation into a failed OMS task or alter the approval policy.
        logger.warning("Operational knowledge lookup failed", exc_info=True)
        return {
            "query": query,
            "status": "unavailable",
            "insufficient_evidence": True,
            "providers": [
                {"provider": "aegis", "status": "unreachable"},
                {"provider": "agentic-rag", "status": "unreachable"},
            ],
            "citations": [],
        }

    return {
        "query": query,
        "status": result.get("status", "degraded"),
        "insufficient_evidence": bool(result.get("insufficient_evidence", True)),
        "providers": [
            {
                "provider": provider.get("provider"),
                "status": provider.get("status"),
                "error": provider.get("error"),
            }
            for provider in result.get("providers", [])
        ],
        "citations": result.get("citations", [])[:bounded_top_k],
    }


# ============================================================================
# LOW-RISK WRITE OPERATIONS (Auto-approved)
# ============================================================================

async def update_order_status(db: AsyncSession, order_id: int, new_status: str) -> Dict[str, Any]:
    try:
        order_status = OrderStatus(new_status)
    except ValueError as exc:
        raise ToolError(f"Invalid order status: {new_status}") from exc
    if order_status in {OrderStatus.CANCELLED, OrderStatus.STUCK, OrderStatus.REFUNDED}:
        raise ToolError("This transition requires a dedicated approval-controlled tool")
    order = await db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise ToolError(f"Order {order_id} not found")
    old_status = order.status.value
    try:
        await transition_order(db, order, order_status)
    except DomainError as exc:
        raise ToolError(exc.message) from exc
    return {
        "order_id": order_id,
        "old_status": old_status,
        "new_status": new_status,
        "success": True,
    }


async def apply_discount(db: AsyncSession, order_id: int, discount_percent: float) -> Dict[str, Any]:
    order = await db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise ToolError(f"Order {order_id} not found")
    old_discount = order.discount_percent
    try:
        await apply_order_discount(db, order, Decimal(str(discount_percent)))
    except DomainError as exc:
        raise ToolError(exc.message) from exc
    return {
        "order_id": order_id,
        "old_discount": float(old_discount),
        "new_discount": float(order.discount_percent),
        "new_total": float(order.total_amount),
        "success": True,
    }


async def add_order_notes(
    db: AsyncSession, 
    order_id: int, 
    notes: str
) -> Dict[str, Any]:
    """
    Add or update notes on an order.
    Permission: LOW_RISK_WRITE
    """
    result = await db.execute(
        select(Order)
        .where(Order.id == order_id)
    )
    order = result.scalar_one_or_none()
    
    if not order:
        raise ToolError(f"Order {order_id} not found")
    
    old_notes = order.notes
    order.notes = notes
    
    return {
        "order_id": order_id,
        "old_notes": old_notes,
        "new_notes": notes,
        "success": True,
    }


# ============================================================================
# HIGH-RISK WRITE OPERATIONS (Require approval)
# ============================================================================

async def cancel_order(db: AsyncSession, order_id: int, reason: Optional[str] = None) -> Dict[str, Any]:
    order = await db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise ToolError(f"Order {order_id} not found")
    old_status = order.status.value
    try:
        await transition_order(db, order, OrderStatus.CANCELLED, reason)
    except DomainError as exc:
        raise ToolError(exc.message) from exc
    return {
        "order_id": order_id,
        "old_status": old_status,
        "new_status": "cancelled",
        "reason": reason,
        "inventory_released": not order.inventory_reserved,
        "success": True,
        "requires_approval": True,
    }


async def issue_refund(db: AsyncSession, order_id: int, amount: Optional[float] = None) -> Dict[str, Any]:
    order = await db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise ToolError(f"Order {order_id} not found")
    try:
        _, refund_amount = await issue_order_refund(
            db, order, Decimal(str(amount)) if amount is not None else None
        )
    except DomainError as exc:
        raise ToolError(exc.message) from exc
    return {
        "order_id": order_id,
        "refund_amount": float(refund_amount),
        "success": True,
        "requires_approval": True,
    }


async def mark_order_stuck(db: AsyncSession, order_id: int, reason: str) -> Dict[str, Any]:
    order = await db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise ToolError(f"Order {order_id} not found")
    try:
        await transition_order(db, order, OrderStatus.STUCK, reason)
    except DomainError as exc:
        raise ToolError(exc.message) from exc
    return {
        "order_id": order_id,
        "is_stuck": True,
        "reason": reason,
        "success": True,
        "requires_approval": True,
    }


# ============================================================================
# Tool Registry
# ============================================================================

TOOL_REGISTRY = {
    "get_order": {
        "function": get_order_details,
        "description": "Retrieve order details by order ID",
        "permission_level": ActionType.READ,
        "requires_approval": False,
        "parameters": {
            "order_id": {"type": "integer", "description": "The order ID"}
        },
    },
    "search_operational_knowledge": {
        "function": search_operational_knowledge,
        "description": "Retrieve cited operational policy evidence from connected knowledge services",
        "permission_level": ActionType.READ,
        "requires_approval": False,
        "parameters": {
            "query": {"type": "string", "description": "The policy or procedure to research"},
            "top_k": {"type": "integer", "description": "Maximum source passages to return (1-5)"},
        },
    },
    "get_customer": {
        "function": get_customer_details,
        "description": "Retrieve customer details by customer ID",
        "permission_level": ActionType.READ,
        "requires_approval": False,
        "parameters": {
            "customer_id": {"type": "integer", "description": "The customer ID"}
        },
    },
    "check_inventory": {
        "function": check_inventory,
        "description": "Check stock level for a product SKU",
        "permission_level": ActionType.READ,
        "requires_approval": False,
        "parameters": {
            "sku": {"type": "string", "description": "Product SKU"}
        },
    },
    "search_orders": {
        "function": search_orders_by_status,
        "description": "Search for orders by status",
        "permission_level": ActionType.READ,
        "requires_approval": False,
        "parameters": {
            "status": {"type": "string", "description": "Order status to filter by"},
            "limit": {"type": "integer", "description": "Maximum results to return"}
        },
    },
    "update_order_status": {
        "function": update_order_status,
        "description": "Update the status of an order",
        "permission_level": ActionType.LOW_RISK_WRITE,
        "requires_approval": False,
        "parameters": {
            "order_id": {"type": "integer", "description": "The order ID"},
            "new_status": {"type": "string", "description": "New status value"}
        },
    },
    "apply_discount": {
        "function": apply_discount,
        "description": "Apply a discount percentage to an order",
        "permission_level": ActionType.LOW_RISK_WRITE,
        "requires_approval": False,
        "parameters": {
            "order_id": {"type": "integer", "description": "The order ID"},
            "discount_percent": {"type": "number", "description": "Discount percentage (0-100)"}
        },
    },
    "add_order_notes": {
        "function": add_order_notes,
        "description": "Add or update notes on an order",
        "permission_level": ActionType.LOW_RISK_WRITE,
        "requires_approval": False,
        "parameters": {
            "order_id": {"type": "integer", "description": "The order ID"},
            "notes": {"type": "string", "description": "Notes text"}
        },
    },
    "cancel_order": {
        "function": cancel_order,
        "description": "Cancel an order (requires approval)",
        "permission_level": ActionType.HIGH_RISK_WRITE,
        "requires_approval": True,
        "parameters": {
            "order_id": {"type": "integer", "description": "The order ID"},
            "reason": {"type": "string", "description": "Cancellation reason"}
        },
    },
    "issue_refund": {
        "function": issue_refund,
        "description": "Issue a refund for an order (requires approval)",
        "permission_level": ActionType.HIGH_RISK_WRITE,
        "requires_approval": True,
        "parameters": {
            "order_id": {"type": "integer", "description": "The order ID"},
            "amount": {"type": "number", "description": "Refund amount (optional, defaults to full order total)"}
        },
    },
    "mark_order_stuck": {
        "function": mark_order_stuck,
        "description": "Mark an order as stuck requiring intervention (requires approval)",
        "permission_level": ActionType.HIGH_RISK_WRITE,
        "requires_approval": True,
        "parameters": {
            "order_id": {"type": "integer", "description": "The order ID"},
            "reason": {"type": "string", "description": "Reason why order is stuck"}
        },
    },
}


def get_tool_info(tool_name: str) -> Optional[Dict[str, Any]]:
    """Get information about a tool by name."""
    return TOOL_REGISTRY.get(tool_name)


def list_available_tools() -> List[Dict[str, Any]]:
    """List all available tools with their metadata."""
    return [
        {
            "name": name,
            "description": info["description"],
            "permission_level": info["permission_level"].value,
            "requires_approval": info["requires_approval"],
            "parameters": info["parameters"],
        }
        for name, info in TOOL_REGISTRY.items()
    ]
