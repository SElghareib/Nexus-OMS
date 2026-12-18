"""Versioned machine and human integration endpoints for the Nexus platform."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import require_roles
from app.core.service_auth import ServicePrincipal, issue_service_token, require_service_scope
from app.db.session import get_db
from app.models.oms_models import Order
from app.models.user_models import User, UserRole
from app.schemas.integration_schemas import ServiceOrderResponse
from app.services.knowledge_integrations import (
    provider_configs,
    provider_summaries,
    search_knowledge,
    search_provider,
)

router = APIRouter(prefix="/api/v1/integrations", tags=["integrations"])


class KnowledgeSearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=1000)
    top_k: int = Field(default=5, ge=1, le=10)


@router.post("/token", summary="Exchange a service credential for a short-lived token")
async def create_service_token(token: dict = Depends(issue_service_token)):
    return token


@router.get("/health", summary="Check Nexus machine API availability")
async def integration_health(
    _principal: ServicePrincipal = Depends(require_service_scope("integrations:health")),
):
    return {"status": "healthy", "service": "nexus-oms", "contract_version": "1"}


@router.get("/providers")
async def list_providers(
    _user: User = Depends(require_roles(UserRole.ADMIN)),
):
    """Return safe configuration metadata; credentials are never sent to the browser."""
    return {"providers": provider_summaries(), "api_docs_path": "/docs"}


@router.post("/providers/{provider_id}/test")
async def test_provider(
    provider_id: str,
    _user: User = Depends(require_roles(UserRole.ADMIN)),
):
    provider = next((item for item in provider_configs() if item.key == provider_id), None)
    if provider is None:
        raise HTTPException(status_code=404, detail="Unknown integration provider")
    result = await search_provider(provider, "integration connectivity check", top_k=1)
    return {
        "provider": provider_id,
        "status": result["status"],
        "message": result.get("error") or "Service credentials and knowledge endpoint are reachable.",
        "citation_count": len(result["citations"]),
    }


@router.post("/knowledge/search")
async def search_connected_knowledge(
    payload: KnowledgeSearchRequest,
    _user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
):
    return await search_knowledge(payload.query.strip(), payload.top_k)


@router.get("/orders/{order_id}", response_model=ServiceOrderResponse)
async def get_order_for_service(
    order_id: int,
    principal: ServicePrincipal = Depends(require_service_scope("orders:read")),
    db: AsyncSession = Depends(get_db),
):
    """Expose order data only to service identities with an explicit order grant."""
    if not principal.allow_all_orders and order_id not in principal.order_ids:
        raise HTTPException(status_code=403, detail="Service is not allowed to access this order")
    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return order
