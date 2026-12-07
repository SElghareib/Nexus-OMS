"""Post-deployment schema and seed smoke check used by CI."""
import asyncio

from sqlalchemy import func, select

from app.db.session import async_session_maker, engine
from app.models.oms_models import Order, OrderItem, Product
from app.models.user_models import User


async def main() -> None:
    async with async_session_maker() as session:
        users = await session.scalar(select(func.count()).select_from(User))
        orders = await session.scalar(select(func.count()).select_from(Order))
        items = await session.scalar(select(func.count()).select_from(OrderItem))
        products = await session.scalar(select(func.count()).select_from(Product))
        negative_stock = await session.scalar(
            select(func.count()).select_from(Product).where(Product.stock_level < 0)
        )
    await engine.dispose()
    assert users == 3, users
    assert orders == 200, orders
    assert items > 0, items
    assert products == 100, products
    assert negative_stock == 0, negative_stock
    print(f"PostgreSQL smoke passed: {users} users, {orders} orders, {items} lines, {products} products")


if __name__ == "__main__":
    asyncio.run(main())
