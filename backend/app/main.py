"""Nexus OMS API entry point."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from sqlalchemy import func, select, text

from app.api.routes import agent, approvals, auth, catalog, flow, integrations, orders
from app.core.config import settings
from app.core.logging import configure_logging
from app.core.metrics import APPROVALS_PENDING
from app.core.middleware import ObservabilityMiddleware
from app.db.session import async_session_maker, engine
from app.models.approval_models import Approval, ApprovalStatus
from app.services.agent_client import agent_client
from app.services.order_service import DomainError

configure_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info("Starting Nexus OMS", extra={"version": settings.APP_VERSION})
    logger.info("Schema migrations are applied before the API process starts")
    if settings.ENVIRONMENT.strip().lower() == "demo":
        # Seed deterministic sample records only in the explicitly selected demo
        # environment. The seeder is idempotent and preserves existing accounts.
        from app.db.seed import seed_database

        await seed_database()
    async with async_session_maker() as session:
        pending = await session.scalar(
            select(func.count()).select_from(Approval).where(Approval.status == ApprovalStatus.PENDING)
        )
        APPROVALS_PENDING.set(pending or 0)
    try:
        yield
    finally:
        logger.info("Shutting down Nexus OMS")
        await engine.dispose()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="AI-assisted order management with policy-controlled tools and human approvals",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)


@app.exception_handler(DomainError)
async def domain_error_handler(_request: Request, exc: DomainError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:3002",
        "http://nexus-frontend:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(ObservabilityMiddleware)

app.include_router(auth.router)
app.include_router(catalog.router)
app.include_router(orders.router)
app.include_router(agent.router)
app.include_router(flow.router)
app.include_router(approvals.router)
app.include_router(integrations.router)


@app.get("/")
async def root():
    return {"name": settings.APP_NAME, "version": settings.APP_VERSION, "status": "running"}


@app.get("/health/live")
async def liveness():
    """Process is alive; no external dependency checks."""
    return {"status": "alive"}


@app.get("/health/ready")
async def readiness():
    """Database and planner are reachable."""
    checks: dict[str, str] = {}
    try:
        async with engine.connect() as connection:
            await connection.execute(text("SELECT 1"))
        checks["database"] = "up"
    except Exception:
        checks["database"] = "down"

    checks["agent_core"] = "up" if await agent_client.health_check() else "down"
    ready = all(value == "up" for value in checks.values())
    return JSONResponse(
        status_code=200 if ready else 503,
        content={"status": "ready" if ready else "not_ready", "checks": checks},
    )


@app.get("/health")
async def health_check():
    """Backwards-compatible service health signal."""
    return {"status": "healthy", "service": "nexus-backend", "version": settings.APP_VERSION}


@app.get("/metrics")
async def metrics():
    return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host=settings.BACKEND_HOST, port=settings.BACKEND_PORT, reload=settings.DEBUG)
