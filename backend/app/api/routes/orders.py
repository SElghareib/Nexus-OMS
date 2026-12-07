"""Order API with validated queries and domain-service transactions."""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.metrics import ORDER_OPERATIONS
from app.core.security import require_roles
from app.db.session import get_db
from app.models.oms_models import Order, OrderStatus
from app.models.user_models import User, UserRole
from app.schemas.oms_schemas import OrderCreate, OrderResponse, OrderUpdate
from app.services.order_service import apply_discount, create_order, transition_order

router = APIRouter(prefix="/api/v1", tags=["orders"])


@router.get("/orders", response_model=list[OrderResponse])
async def list_orders(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    status_filter: str | None = None,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR, UserRole.VIEWER)),
):
    query = select(Order).order_by(Order.created_at.desc(), Order.id.desc())
    if status_filter:
        try:
            query = query.where(Order.status == OrderStatus(status_filter))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Invalid status: {status_filter}") from exc
    result = await db.execute(query.offset(skip).limit(limit))
    return list(result.scalars().all())


@router.get("/orders/stats")
async def order_stats(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR, UserRole.VIEWER)),
):
    result = await db.execute(
        select(
            func.count(Order.id),
            func.sum(case((Order.is_stuck.is_(True), 1), else_=0)),
            func.sum(case((Order.status.in_([OrderStatus.PENDING, OrderStatus.PROCESSING, OrderStatus.STUCK]), 1), else_=0)),
            func.coalesce(func.sum(Order.total_amount), 0),
        )
    )
    total, stuck, active, order_value = result.one()
    return {
        "total_orders": total,
        "stuck_orders": int(stuck or 0),
        "active_orders": int(active or 0),
        "order_value": float(order_value or 0),
    }


@router.get("/orders/{order_id}", response_model=OrderResponse)
async def get_order(
    order_id: int,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR, UserRole.VIEWER)),
):
    order = await db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


@router.post("/orders", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order_endpoint(
    payload: OrderCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
):
    order = await create_order(db, payload, actor_id=user.id)
    ORDER_OPERATIONS.labels("create", "success").inc()
    return order


@router.patch("/orders/{order_id}", response_model=OrderResponse)
async def update_order(
    order_id: int,
    payload: OrderUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
):
    order = await db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if payload.status is not None and payload.is_stuck is not None:
        raise HTTPException(status_code=400, detail="Provide status or is_stuck, not both")

    if payload.status is not None:
        await transition_order(db, order, OrderStatus(payload.status.value), payload.stuck_reason)
    elif payload.is_stuck is True:
        await transition_order(db, order, OrderStatus.STUCK, payload.stuck_reason)
    elif payload.is_stuck is False and order.status == OrderStatus.STUCK:
        await transition_order(db, order, OrderStatus.PROCESSING, payload.stuck_reason)

    if payload.discount_percent is not None:
        await apply_discount(db, order, payload.discount_percent)
    if payload.notes is not None:
        order.notes = payload.notes

    await db.commit()
    await db.refresh(order)
    ORDER_OPERATIONS.labels("update", "success").inc()
    return order


@router.delete("/orders/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_order(
    order_id: int,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles(UserRole.ADMIN)),
):
    order = await db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status != OrderStatus.CANCELLED or order.inventory_reserved:
        raise HTTPException(
            status_code=409,
            detail="Only cancelled orders with released inventory can be deleted",
        )
    await db.delete(order)
    await db.commit()
    ORDER_OPERATIONS.labels("delete", "success").inc()
