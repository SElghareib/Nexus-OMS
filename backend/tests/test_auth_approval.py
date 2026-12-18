import httpx
import pytest
import pytest_asyncio
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBasicCredentials
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.config import settings
from app.core import service_auth
from app.core.security import ACCESS_TOKEN_COOKIE, hash_password
from app.db.session import Base, get_db
from app.main import app
from app.models.approval_models import Approval, ApprovalStatus
from app.models.audit_models import AuditLog, ExecutionTrace
from app.models.oms_models import Customer, Order, OrderStatus, Product
from app.models.user_models import User, UserRole
from app.schemas.agent_schemas import AgentPlanResponse, AgentPlanStep
from app.services.flow_engine import create_flow_engine


@pytest_asyncio.fixture
async def context():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async def override_db():
        async with session_factory() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise

    app.dependency_overrides[get_db] = override_db
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    async with session_factory() as session:
        admin = User(
            email="admin@nexus.dev",
            full_name="Administrator",
            role=UserRole.ADMIN,
            hashed_password=hash_password("NexusAdmin123!"),
        )
        operator = User(
            email="operator@nexus.dev",
            full_name="Operator",
            role=UserRole.OPERATOR,
            hashed_password=hash_password("NexusOperator123!"),
        )
        viewer = User(
            email="viewer@nexus.dev",
            full_name="Viewer",
            role=UserRole.VIEWER,
            hashed_password=hash_password("NexusViewer123!"),
        )
        customer = Customer(email="customer@example.com", name="Customer")
        product = Product(sku="API-001", name="API Product", price=25, stock_level=10)
        session.add_all([admin, operator, viewer, customer, product])
        await session.flush()
        order = Order(customer_id=customer.id, status=OrderStatus.PENDING, total_amount=100, items=[])
        session.add(order)
        await session.commit()
        ids = {"order_id": order.id, "admin_id": admin.id, "operator_id": operator.id, "customer_id": customer.id, "product_id": product.id}

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        yield client, session_factory, ids

    app.dependency_overrides.clear()
    await engine.dispose()


async def login(client: httpx.AsyncClient, email: str, password: str) -> dict[str, str]:
    response = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200
    token = response.cookies[ACCESS_TOKEN_COOKIE]
    return {"Cookie": f"{ACCESS_TOKEN_COOKIE}={token}"}


async def create_pending_approval(session_factory, order_id: int, admin_id: int) -> str:
    async with session_factory() as session:
        engine = create_flow_engine(session)
        plan = [
            AgentPlanStep(
                step_number=1,
                tool_name="get_order",
                description="Inspect order",
                parameters={"order_id": order_id},
                permission_level="read",
            ),
            AgentPlanStep(
                step_number=2,
                tool_name="cancel_order",
                description="Cancel order",
                parameters={"order_id": order_id},
                permission_level="high_risk_write",
            ),
        ]
        result = await engine.execute_plan("Cancel order", plan, "Test plan", admin_id)
        assert result["requires_approval"] is True
        return result["pending_actions"][0]["approval_id"]


@pytest.mark.asyncio
async def test_authentication_and_role_enforcement(context):
    client, _, _ = context
    assert (await client.get("/api/v1/orders")).status_code == 401

    viewer_headers = await login(client, "viewer@nexus.dev", "NexusViewer123!")
    forbidden = await client.post(
        "/api/v1/orders",
        headers=viewer_headers,
        json={"customer_id": 1, "items": [{"product_id": 1, "quantity": 1, "price": 10}]},
    )
    assert forbidden.status_code == 403


@pytest.mark.asyncio
async def test_approval_resumes_and_records_audit_identity(context):
    client, session_factory, ids = context
    admin_headers = await login(client, "admin@nexus.dev", "NexusAdmin123!")
    approval_id = await create_pending_approval(session_factory, ids["order_id"], ids["admin_id"])

    pending = await client.get("/api/v1/approvals?status_filter=pending", headers=admin_headers)
    assert pending.status_code == 200
    assert len(pending.json()) == 1

    decision = await client.post(
        f"/api/v1/approvals/{approval_id}/approve",
        headers=admin_headers,
        json={"reason": "Verified with customer"},
    )
    assert decision.status_code == 200
    assert decision.json()["status"] == "approved"

    async with session_factory() as session:
        order = await session.get(Order, ids["order_id"])
        approval = await session.get(Approval, approval_id)
        trace = (
            await session.execute(select(ExecutionTrace).where(ExecutionTrace.task_id == approval.task_id))
        ).scalar_one()
        audits = (
            await session.execute(select(AuditLog).where(AuditLog.task_id == approval.task_id))
        ).scalars().all()
        approved = [entry for entry in audits if entry.approved_by]
        assert order.status == OrderStatus.CANCELLED
        assert approval.status == ApprovalStatus.APPROVED
        assert trace.status.value == "success"
        assert approved[-1].approved_by == str(ids["admin_id"])


@pytest.mark.asyncio
async def test_rejection_does_not_execute_the_write(context):
    client, session_factory, ids = context
    admin_headers = await login(client, "admin@nexus.dev", "NexusAdmin123!")
    approval_id = await create_pending_approval(session_factory, ids["order_id"], ids["admin_id"])

    decision = await client.post(
        f"/api/v1/approvals/{approval_id}/reject",
        headers=admin_headers,
        json={"reason": "Customer changed their mind"},
    )
    assert decision.status_code == 200
    assert decision.json()["status"] == "rejected"

    async with session_factory() as session:
        order = await session.get(Order, ids["order_id"])
        approval = await session.get(Approval, approval_id)
        trace = (
            await session.execute(select(ExecutionTrace).where(ExecutionTrace.task_id == approval.task_id))
        ).scalar_one()
        assert order.status == OrderStatus.PENDING
        assert approval.status == ApprovalStatus.REJECTED
        assert trace.status.value == "rejected"


@pytest.mark.asyncio
async def test_order_api_uses_catalog_price_and_idempotency(context):
    client, session_factory, ids = context
    headers = await login(client, "admin@nexus.dev", "NexusAdmin123!")
    payload = {
        "customer_id": ids["customer_id"],
        "items": [{"product_id": ids["product_id"], "quantity": 2}],
        "discount_percent": 10,
        "idempotency_key": "api-idempotency-0001",
    }
    first = await client.post("/api/v1/orders", headers=headers, json=payload)
    assert first.status_code == 201, first.text
    assert first.json()["total_amount"] == 45.0
    assert first.json()["items"][0]["unit_price"] == 25.0

    replay = await client.post("/api/v1/orders", headers=headers, json=payload)
    assert replay.status_code == 201
    assert replay.json()["id"] == first.json()["id"]

    payload["items"][0]["quantity"] = 1
    conflict = await client.post("/api/v1/orders", headers=headers, json=payload)
    assert conflict.status_code == 409

    async with session_factory() as session:
        product = await session.get(Product, ids["product_id"])
        assert product.stock_level == 8


@pytest.mark.asyncio
async def test_query_validation_liveness_and_metrics(context):
    client, _, _ = context
    headers = await login(client, "admin@nexus.dev", "NexusAdmin123!")
    assert (await client.get("/api/v1/orders?limit=101", headers=headers)).status_code == 422

    viewer_headers = await login(client, "viewer@nexus.dev", "NexusViewer123!")
    stats = await client.get("/api/v1/orders/stats", headers=viewer_headers)
    assert stats.status_code == 200
    assert stats.json() == {
        "total_orders": 1,
        "stuck_orders": 0,
        "active_orders": 1,
        "order_value": 100.0,
    }

    live = await client.get("/health/live")
    assert live.status_code == 200
    assert live.headers.get("X-Request-ID")

    metrics = await client.get("/metrics")
    assert metrics.status_code == 200
    assert "nexus_http_requests_total" in metrics.text


@pytest.mark.asyncio
async def test_agent_api_persists_approval(context, monkeypatch):
    client, session_factory, ids = context
    headers = await login(client, "admin@nexus.dev", "NexusAdmin123!")

    async def fake_send_task(_request):
        return AgentPlanResponse(
            success=True,
            plan=[
                AgentPlanStep(
                    step_number=1,
                    tool_name="get_order",
                    description="Inspect order",
                    parameters={"order_id": ids["order_id"]},
                    permission_level="read",
                ),
                AgentPlanStep(
                    step_number=2,
                    tool_name="cancel_order",
                    description="Cancel order",
                    parameters={"order_id": ids["order_id"]},
                    permission_level="high_risk_write",
                ),
            ],
            reasoning="API integration test",
            estimated_steps=2,
        )

    monkeypatch.setattr("app.api.routes.agent.agent_client.send_task", fake_send_task)
    response = await client.post(
        "/api/v1/agent/run",
        headers=headers,
        json={"task_description": "Cancel the order", "order_id": ids["order_id"]},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["requires_approval"] is True
    assert body["pending_actions"][0]["approval_id"]

    async with session_factory() as session:
        approval = await session.get(Approval, body["pending_actions"][0]["approval_id"])
        assert approval.status == ApprovalStatus.PENDING



@pytest.mark.asyncio
async def test_catalog_lookups_are_authenticated_and_expose_order_form_fields(context):
    client, _, ids = context

    assert (await client.get("/api/v1/customers")).status_code == 401
    assert (await client.get("/api/v1/products")).status_code == 401

    admin_headers = await login(client, "admin@nexus.dev", "NexusAdmin123!")
    customers = await client.get("/api/v1/customers", headers=admin_headers)
    products = await client.get("/api/v1/products", headers=admin_headers)

    assert customers.status_code == 200
    assert products.status_code == 200
    assert any(item["id"] == ids["customer_id"] and item["name"] == "Customer" for item in customers.json())
    assert any(
        item["id"] == ids["product_id"]
        and item["sku"] == "API-001"
        and item["stock_level"] == 10
        and item["price"] == 25.0
        for item in products.json()
    )

    viewer_headers = await login(client, "viewer@nexus.dev", "NexusViewer123!")
    assert (await client.get("/api/v1/products", headers=viewer_headers)).status_code == 200


@pytest.mark.asyncio
async def test_operator_cannot_read_administrator_approval_inbox(context):
    client, _, _ = context
    operator_headers = await login(client, "operator@nexus.dev", "NexusOperator123!")
    response = await client.get("/api/v1/approvals", headers=operator_headers)
    assert response.status_code == 403



@pytest.mark.asyncio
async def test_machine_client_can_read_only_allowlisted_orders(context, monkeypatch):
    client, _, ids = context
    signing_key = "nexus-test-service-signing-key-with-more-than-32-characters"
    client_secret = "nexus-service-client-secret-with-more-than-32-chars"
    monkeypatch.setattr(settings, "SERVICE_TOKEN_SIGNING_KEY", signing_key)
    monkeypatch.setattr(
        settings,
        "SERVICE_CLIENTS_JSON",
        __import__("json").dumps(
            {
                "aegis-auditor": {
                    "secret": client_secret,
                    "scopes": ["orders:read"],
                    "order_ids": [ids["order_id"]],
                }
            }
        ),
    )

    issued = service_auth.issue_service_token(
        credentials=HTTPBasicCredentials(username="aegis-auditor", password=client_secret),
        grant_type="client_credentials",
        scope="orders:read",
    )
    machine_headers = {"Authorization": f"Bearer {issued['access_token']}"}

    permitted = await client.get(
        f"/api/v1/integrations/orders/{ids['order_id']}",
        headers=machine_headers,
    )
    assert permitted.status_code == 200
    assert permitted.json()["id"] == ids["order_id"]

    denied = await client.get("/api/v1/integrations/orders/999999", headers=machine_headers)
    assert denied.status_code == 403

    # Service credentials cannot be reused on endpoints intended for human users.
    human_endpoint = await client.get("/api/v1/orders", headers=machine_headers)
    assert human_endpoint.status_code == 401
