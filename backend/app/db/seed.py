"""Idempotent demo-data seeding for local portfolio environments."""
import asyncio
import random
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.core.security import hash_password
from app.models.oms_models import Customer, Order, OrderItem, OrderStatus, Product
from app.models.user_models import User, UserRole
from app.services.order_service import calculate_total, money

NUM_CUSTOMERS = 50
NUM_PRODUCTS = 100
NUM_ORDERS = 200
STUCK_ORDER_PERCENTAGE = 0.15
DEMO_ORDER_INDEX = 11


async def ensure_demo_users(db: AsyncSession) -> None:
    demo_users = [
        ("admin@nexus.dev", "Nexus Administrator", UserRole.ADMIN, settings.DEMO_ADMIN_PASSWORD),
        ("operator@nexus.dev", "Nexus Operator", UserRole.OPERATOR, settings.DEMO_OPERATOR_PASSWORD),
        ("viewer@nexus.dev", "Nexus Viewer", UserRole.VIEWER, settings.DEMO_VIEWER_PASSWORD),
    ]
    for email, full_name, role, password in demo_users:
        user = await db.scalar(select(User).where(User.email == email))
        if user is not None:
            # These reserved identities belong to the local demo. Reconcile their
            # credentials on every demo seed so all three projects stay in sync.
            user.hashed_password = hash_password(password)
            user.full_name = full_name
            user.role = role
            user.is_active = True
            continue
        db.add(User(email=email, full_name=full_name, role=role, hashed_password=hash_password(password)))
    await db.commit()


async def seed_database() -> None:
    print("Starting database seeding...")
    engine = create_async_engine(settings.DATABASE_URL, echo=False)
    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    rng = random.Random(42)
    try:
        async with session_factory() as db:
            await ensure_demo_users(db)
            if await db.scalar(select(Customer.id).limit(1)):
                print("Database already contains demo data. Skipping.")
                return

            customers = [
                Customer(
                    email=f"customer{i + 1}@example.com",
                    name=f"Customer {i + 1}",
                    tier=rng.choice(["standard", "premium", "vip"]),
                )
                for i in range(NUM_CUSTOMERS)
            ]
            db.add_all(customers)
            await db.flush()

            product_names = ["Widget", "Gadget", "Device", "Tool", "Instrument", "Module", "Unit"]
            adjectives = ["Pro", "Plus", "Max", "Ultra", "Elite", "Basic", "Advanced", "Premium"]
            products = [
                Product(
                    sku=f"PROD-{i + 1:04d}",
                    name=f"{rng.choice(adjectives)} {rng.choice(product_names)} {i + 1}",
                    description="Portfolio demo product",
                    price=money(Decimal(str(rng.uniform(9.99, 999.99)))),
                    stock_level=rng.randint(500, 1000),
                )
                for i in range(NUM_PRODUCTS)
            ]
            db.add_all(products)
            await db.flush()

            stuck_reasons = [
                "Payment verification required",
                "Inventory shortage detected",
                "Shipping address incomplete",
                "Customer requested hold",
                "Fraud detection review",
            ]
            orders: list[Order] = []
            for index in range(NUM_ORDERS):
                is_demo_order = index == DEMO_ORDER_INDEX
                is_stuck = is_demo_order or rng.random() < STUCK_ORDER_PERCENTAGE
                if is_stuck:
                    status = OrderStatus.STUCK if is_demo_order else rng.choice([OrderStatus.PENDING, OrderStatus.PROCESSING, OrderStatus.STUCK])
                    stuck_reason = "Address verification required" if is_demo_order else rng.choice(stuck_reasons)
                else:
                    status = rng.choice(list(OrderStatus))
                    stuck_reason = None

                discount = money(Decimal(rng.choice([0, 5, 10, 15, 20])))
                order = Order(
                    customer=rng.choice(customers),
                    status=status,
                    discount_percent=discount,
                    inventory_reserved=status in {OrderStatus.PENDING, OrderStatus.PROCESSING, OrderStatus.STUCK},
                    idempotency_key=f"seed-order-{index + 1:04d}",
                    shipping_address={
                        "street": f"{rng.randint(100, 9999)} Main St",
                        "city": rng.choice(["New York", "Los Angeles", "Chicago", "Houston", "Phoenix"]),
                        "state": rng.choice(["NY", "CA", "IL", "TX", "AZ"]),
                        "zip": str(rng.randint(10000, 99999)),
                    },
                    notes=f"Demo order #{index + 1}",
                    is_stuck=is_stuck,
                    stuck_reason=stuck_reason,
                    created_at=datetime.now(timezone.utc) - timedelta(days=rng.randint(0, 30)),
                    items=[],
                )
                for _ in range(rng.randint(1, 5)):
                    product = rng.choice(products)
                    quantity = rng.randint(1, 10)
                    unit_price = money(product.price)
                    order.items.append(
                        OrderItem(
                            product_id=product.id,
                            product_name=product.name,
                            sku=product.sku,
                            quantity=quantity,
                            unit_price=unit_price,
                            line_total=money(unit_price * quantity),
                        )
                    )
                    if status not in {OrderStatus.CANCELLED, OrderStatus.REFUNDED}:
                        product.stock_level -= quantity
                order.total_amount = calculate_total(order.items, discount)
                orders.append(order)
                db.add(order)

            await db.commit()
            stuck_count = sum(order.is_stuck for order in orders)
            print(f"Seeded {len(customers)} customers, {len(products)} products, and {len(orders)} orders.")
            print(f"Stuck orders: {stuck_count}")
            print(f"Demo workflow: order #{orders[DEMO_ORDER_INDEX].id} is stuck and ready for investigation.")
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(seed_database())
