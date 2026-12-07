"""Transactional order invariants: pricing, inventory, state, and idempotency."""
import hashlib
import json
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.oms_models import Customer, Order, OrderItem, OrderStatus, Product
from app.schemas.oms_schemas import OrderCreate

CENT = Decimal("0.01")
ALLOWED_TRANSITIONS: dict[OrderStatus, set[OrderStatus]] = {
    OrderStatus.PENDING: {OrderStatus.PROCESSING, OrderStatus.CANCELLED, OrderStatus.STUCK},
    OrderStatus.PROCESSING: {OrderStatus.SHIPPED, OrderStatus.CANCELLED, OrderStatus.STUCK},
    OrderStatus.STUCK: {OrderStatus.PROCESSING, OrderStatus.CANCELLED},
    OrderStatus.SHIPPED: {OrderStatus.DELIVERED},
    OrderStatus.DELIVERED: {OrderStatus.REFUNDED},
    OrderStatus.CANCELLED: {OrderStatus.REFUNDED},
    OrderStatus.REFUNDED: set(),
}


class DomainError(Exception):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def money(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def calculate_total(items: list[OrderItem], discount_percent: Decimal) -> Decimal:
    subtotal = sum((item.line_total for item in items), Decimal("0.00"))
    return money(subtotal * (Decimal("100.00") - discount_percent) / Decimal("100.00"))


def request_hash(payload: OrderCreate) -> str:
    canonical = payload.model_dump(mode="json", exclude={"idempotency_key"})
    encoded = json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode()
    return hashlib.sha256(encoded).hexdigest()


async def create_order(db: AsyncSession, payload: OrderCreate, actor_id: int | None = None) -> Order:
    payload_hash = request_hash(payload)
    if payload.idempotency_key:
        existing = await db.scalar(
            select(Order).where(Order.idempotency_key == payload.idempotency_key)
        )
        if existing:
            if existing.idempotency_request_hash != payload_hash:
                raise DomainError("Idempotency key was already used for a different request", 409)
            return existing

    customer = await db.get(Customer, payload.customer_id)
    if not customer:
        raise DomainError("Customer not found", 404)

    consolidated: dict[int, int] = {}
    for item in payload.items:
        consolidated[item.product_id] = consolidated.get(item.product_id, 0) + item.quantity

    result = await db.execute(
        select(Product)
        .where(Product.id.in_(consolidated))
        .order_by(Product.id)
        .with_for_update()
    )
    products = {product.id: product for product in result.scalars().all()}
    missing = sorted(set(consolidated) - set(products))
    if missing:
        raise DomainError(f"Products not found: {', '.join(map(str, missing))}", 404)

    for product_id, quantity in consolidated.items():
        if products[product_id].stock_level < quantity:
            raise DomainError(
                f"Insufficient stock for {products[product_id].sku}: "
                f"requested {quantity}, available {products[product_id].stock_level}",
                409,
            )

    order = Order(
        customer_id=payload.customer_id,
        customer=customer,
        status=OrderStatus.PENDING,
        discount_percent=money(payload.discount_percent),
        shipping_address=payload.shipping_address,
        notes=payload.notes,
        idempotency_key=payload.idempotency_key,
        idempotency_request_hash=payload_hash if payload.idempotency_key else None,
        inventory_reserved=True,
        requested_by=actor_id,
        items=[],
    )
    for product_id, quantity in consolidated.items():
        product = products[product_id]
        unit_price = money(product.price)
        line_total = money(unit_price * quantity)
        product.stock_level -= quantity
        order.items.append(
            OrderItem(
                product_id=product.id,
                product_name=product.name,
                sku=product.sku,
                quantity=quantity,
                unit_price=unit_price,
                line_total=line_total,
            )
        )
    order.total_amount = calculate_total(order.items, order.discount_percent)
    db.add(order)

    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        if payload.idempotency_key:
            existing = await db.scalar(
                select(Order).where(Order.idempotency_key == payload.idempotency_key)
            )
            if existing and existing.idempotency_request_hash == payload_hash:
                return existing
        raise DomainError("Could not create order due to a conflicting request", 409) from exc

    await db.commit()
    await db.refresh(order)
    return order


async def transition_order(
    db: AsyncSession,
    order: Order,
    new_status: OrderStatus,
    reason: str | None = None,
) -> Order:
    if order.status == new_status:
        return order
    allowed = ALLOWED_TRANSITIONS.get(order.status, set())
    if new_status not in allowed:
        raise DomainError(
            f"Cannot transition order from {order.status.value} to {new_status.value}",
            409,
        )

    if new_status == OrderStatus.CANCELLED and order.inventory_reserved:
        product_ids = [item.product_id for item in order.items]
        result = await db.execute(
            select(Product).where(Product.id.in_(product_ids)).order_by(Product.id).with_for_update()
        )
        products = {product.id: product for product in result.scalars().all()}
        for item in order.items:
            products[item.product_id].stock_level += item.quantity
        order.inventory_reserved = False

    order.status = new_status
    if new_status == OrderStatus.STUCK:
        order.is_stuck = True
        order.stuck_reason = reason or "Manual intervention required"
    else:
        order.is_stuck = False
        order.stuck_reason = reason if new_status == OrderStatus.CANCELLED else None

    await db.flush()
    return order


async def apply_discount(db: AsyncSession, order: Order, discount_percent: Decimal) -> Order:
    if discount_percent < 0 or discount_percent > 100:
        raise DomainError("Discount must be between 0 and 100")
    if order.status not in {OrderStatus.PENDING, OrderStatus.PROCESSING, OrderStatus.STUCK}:
        raise DomainError("Discounts can only be changed before shipment", 409)
    order.discount_percent = money(discount_percent)
    order.total_amount = calculate_total(order.items, order.discount_percent)
    await db.flush()
    return order


async def issue_refund(db: AsyncSession, order: Order, amount: Decimal | None = None) -> tuple[Order, Decimal]:
    if order.status not in {OrderStatus.DELIVERED, OrderStatus.CANCELLED, OrderStatus.REFUNDED}:
        raise DomainError("Only delivered, cancelled, or partially refunded orders can be refunded", 409)
    remaining = money(order.total_amount - order.refunded_amount)
    refund_amount = money(amount if amount is not None else remaining)
    if refund_amount <= 0 or refund_amount > remaining:
        raise DomainError("Refund must be greater than zero and cannot exceed the remaining order total")
    order.refunded_amount = money(order.refunded_amount + refund_amount)
    await transition_order(db, order, OrderStatus.REFUNDED)
    return order, refund_amount
