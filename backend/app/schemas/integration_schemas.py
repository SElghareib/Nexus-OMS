"""Public response shapes for machine-facing integration routes.

These models are intentionally narrower than the full internal OMS schemas.
A service that only needs to inspect an order should not receive free-text notes
or delivery addresses by default.
"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.schemas.oms_schemas import Money, OrderItemResponse, OrderStatusEnum


class ServiceOrderResponse(BaseModel):
    """Minimal order snapshot available to explicitly allowlisted services."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    customer_id: int
    status: OrderStatusEnum
    total_amount: Money
    discount_percent: Money
    refunded_amount: Money
    inventory_reserved: bool
    items: list[OrderItemResponse]
    is_stuck: bool
    created_at: datetime
    updated_at: datetime | None = None
