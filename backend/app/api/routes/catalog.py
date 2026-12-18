"""Read-only customer and product lookups used by order workflows."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import require_roles
from app.db.session import get_db
from app.models.oms_models import Customer, Product
from app.models.user_models import User, UserRole
from app.schemas.oms_schemas import CustomerResponse, ProductResponse

router = APIRouter(prefix="/api/v1", tags=["catalog"])


@router.get("/customers", response_model=list[CustomerResponse])
async def list_customers(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR, UserRole.VIEWER)),
):
    result = await db.execute(
        select(Customer).order_by(Customer.name.asc(), Customer.id.asc()).offset(skip).limit(limit)
    )
    return list(result.scalars().all())


@router.get("/products", response_model=list[ProductResponse])
async def list_products(
    skip: int = Query(0, ge=0),
    limit: int = Query(200, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR, UserRole.VIEWER)),
):
    result = await db.execute(
        select(Product).order_by(Product.name.asc(), Product.id.asc()).offset(skip).limit(limit)
    )
    return list(result.scalars().all())
