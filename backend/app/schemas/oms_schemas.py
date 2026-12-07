"""Validated API contracts for OMS resources."""
from datetime import datetime
from decimal import Decimal
from enum import Enum
from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field, PlainSerializer

Money = Annotated[Decimal, PlainSerializer(lambda value: float(value), return_type=float, when_used="json")]


class OrderStatusEnum(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    SHIPPED = "shipped"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"
    STUCK = "stuck"
    REFUNDED = "refunded"


class CustomerBase(BaseModel):
    email: EmailStr
    name: str = Field(..., min_length=1, max_length=255)
    tier: str = Field(default="standard", pattern="^(standard|premium|vip)$")


class CustomerCreate(CustomerBase):
    pass


class CustomerResponse(CustomerBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    updated_at: datetime | None = None


class ProductBase(BaseModel):
    sku: str = Field(..., min_length=1, max_length=100)
    name: str = Field(..., min_length=1, max_length=255)
    description: str | None = None
    price: Money = Field(..., gt=0)
    stock_level: int = Field(default=0, ge=0)


class ProductCreate(ProductBase):
    pass


class ProductResponse(ProductBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    updated_at: datetime | None = None


class OrderItemCreate(BaseModel):
    product_id: int = Field(..., gt=0)
    quantity: int = Field(..., gt=0, le=10_000)


class OrderItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    product_name: str
    sku: str
    quantity: int
    unit_price: Money
    line_total: Money


class OrderCreate(BaseModel):
    customer_id: int = Field(..., gt=0)
    discount_percent: Decimal = Field(default=Decimal("0.00"), ge=0, le=100)
    items: list[OrderItemCreate] = Field(..., min_length=1)
    shipping_address: dict[str, Any] | None = None
    notes: str | None = Field(None, max_length=4000)
    idempotency_key: str | None = Field(None, min_length=8, max_length=100)


class OrderUpdate(BaseModel):
    status: OrderStatusEnum | None = None
    discount_percent: Decimal | None = Field(None, ge=0, le=100)
    notes: str | None = Field(None, max_length=4000)
    is_stuck: bool | None = None
    stuck_reason: str | None = Field(None, max_length=255)


class OrderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    customer_id: int
    status: OrderStatusEnum
    total_amount: Money
    discount_percent: Money
    refunded_amount: Money
    inventory_reserved: bool
    idempotency_key: str | None
    items: list[OrderItemResponse]
    shipping_address: dict[str, Any] | None = None
    notes: str | None = None
    is_stuck: bool
    stuck_reason: str | None = None
    created_at: datetime
    updated_at: datetime | None = None
