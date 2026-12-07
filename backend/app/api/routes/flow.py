"""API routes for execution-flow visualization."""
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import require_roles
from app.db.session import get_db
from app.models.audit_models import ExecutionTrace
from app.models.user_models import User, UserRole
from app.schemas.agent_schemas import FlowData

router = APIRouter(prefix="/api/v1/flow", tags=["flow"])


@router.get("/recent", response_model=List[FlowData])
async def get_recent_flows(
    limit: int = 10,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR, UserRole.VIEWER)),
):
    result = await db.execute(
        select(ExecutionTrace).order_by(ExecutionTrace.started_at.desc()).limit(limit)
    )
    return [
        FlowData(nodes=trace.nodes, edges=trace.edges, task_id=trace.task_id, status=trace.status.value)
        for trace in result.scalars().all()
    ]


@router.get("/{task_id}", response_model=FlowData)
async def get_task_flow(
    task_id: str,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR, UserRole.VIEWER)),
):
    result = await db.execute(select(ExecutionTrace).where(ExecutionTrace.task_id == task_id))
    trace = result.scalar_one_or_none()
    if not trace:
        raise HTTPException(status_code=404, detail="Task not found")
    return FlowData(nodes=trace.nodes, edges=trace.edges, task_id=task_id, status=trace.status.value)
