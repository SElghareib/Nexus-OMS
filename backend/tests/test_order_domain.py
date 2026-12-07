from decimal import Decimal

import pytest
import pytest_asyncio
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.db.session import Base
from app.models.oms_models import Customer, OrderStatus, Product
from app.schemas.oms_schemas import OrderCreate, OrderResponse
from app.services.oms_tools import ToolError, update_order_status
from app.services.order_service import (
    DomainError,
    apply_discount,
    create_order,
    issue_refund,
    transition_order,
)


@pytest_asyncio.fixture
async def sessions():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    async with factory() as session:
        customer = Customer(email="buyer@example.com", name="Buyer")
        product = Product(sku="SKU-001", name="Keyboard", price=Decimal("30.00"), stock_level=10)
        session.add_all([customer, product])
        await session.commit()
        ids = {"customer_id": customer.id, "product_id": product.id}
    yield factory, ids
    await engine.dispose()


def payload(ids: dict[str, int], **overrides):
    values = {
        "customer_id": ids["customer_id"],
        "items": [{"product_id": ids["product_id"], "quantity": 3}],
        "discount_percent": Decimal("10"),
        "idempotency_key": "order-request-0001",
    }
    values.update(overrides)
    return OrderCreate.model_validate(values)


@pytest.mark.asyncio
async def test_create_order_uses_catalog_price_and_reserves_inventory(sessions):
    factory, ids = sessions
    async with factory() as session:
        order = await create_order(session, payload(ids))
        product = await session.get(Product, ids["product_id"])
        assert order.total_amount == Decimal("81.00")
        assert order.items[0].unit_price == Decimal("30.00")
        assert order.items[0].line_total == Decimal("90.00")
        assert order.inventory_reserved is True
        assert product.stock_level == 7
        assert OrderResponse.model_validate(order).model_dump(mode="json")["total_amount"] == 81.0


@pytest.mark.asyncio
async def test_idempotency_replays_only_the_same_request(sessions):
    factory, ids = sessions
    async with factory() as session:
        first = await create_order(session, payload(ids))
        replay = await create_order(session, payload(ids))
        assert replay.id == first.id
        with pytest.raises(DomainError) as conflict:
            await create_order(session, payload(ids, items=[{"product_id": ids["product_id"], "quantity": 1}]))
        assert conflict.value.status_code == 409


@pytest.mark.asyncio
async def test_state_machine_rejects_illegal_transitions(sessions):
    factory, ids = sessions
    async with factory() as session:
        order = await create_order(session, payload(ids))
        with pytest.raises(DomainError):
            await transition_order(session, order, OrderStatus.DELIVERED)
        await transition_order(session, order, OrderStatus.PROCESSING)
        await transition_order(session, order, OrderStatus.SHIPPED)
        await transition_order(session, order, OrderStatus.DELIVERED)
        assert order.status == OrderStatus.DELIVERED


@pytest.mark.asyncio
async def test_cancellation_releases_reserved_inventory(sessions):
    factory, ids = sessions
    async with factory() as session:
        order = await create_order(session, payload(ids))
        await transition_order(session, order, OrderStatus.CANCELLED, "Customer request")
        product = await session.get(Product, ids["product_id"])
        assert product.stock_level == 10
        assert order.inventory_reserved is False
        assert order.status == OrderStatus.CANCELLED


@pytest.mark.asyncio
async def test_refunds_are_bounded_and_cumulative(sessions):
    factory, ids = sessions
    async with factory() as session:
        order = await create_order(session, payload(ids))
        await transition_order(session, order, OrderStatus.PROCESSING)
        await transition_order(session, order, OrderStatus.SHIPPED)
        await transition_order(session, order, OrderStatus.DELIVERED)
        with pytest.raises(DomainError):
            await issue_refund(session, order, Decimal("100.00"))
        _, first = await issue_refund(session, order, Decimal("40.00"))
        _, second = await issue_refund(session, order, Decimal("41.00"))
        assert first == Decimal("40.00")
        assert second == Decimal("41.00")
        assert order.refunded_amount == Decimal("81.00")
        assert order.status == OrderStatus.REFUNDED


@pytest.mark.asyncio
async def test_agent_cannot_bypass_cancellation_approval(sessions):
    factory, ids = sessions
    async with factory() as session:
        order = await create_order(session, payload(ids))
        with pytest.raises(ToolError):
            await update_order_status(session, order.id, "cancelled")
        assert order.status == OrderStatus.PENDING


@pytest.mark.asyncio
async def test_discount_recalculates_from_immutable_line_totals(sessions):
    factory, ids = sessions
    async with factory() as session:
        order = await create_order(session, payload(ids))
        await apply_discount(session, order, Decimal("25"))
        assert order.total_amount == Decimal("67.50")
