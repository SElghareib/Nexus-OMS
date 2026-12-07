"""Human approval endpoints for high-risk agent actions."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.metrics import APPROVALS_PENDING
from app.core.security import require_roles
from app.db.session import get_db
from app.models.approval_models import Approval, ApprovalStatus
from app.models.audit_models import ExecutionTrace
from app.models.user_models import User, UserRole
from app.schemas.approval_schemas import ApprovalDecisionRequest, ApprovalResponse
from app.services.flow_engine import create_flow_engine

router = APIRouter(prefix="/api/v1/approvals", tags=["approvals"])


@router.get("", response_model=list[ApprovalResponse])
async def list_approvals(
    status_filter: ApprovalStatus | None = None,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
):
    query = select(Approval).order_by(Approval.created_at.desc())
    if status_filter:
        query = query.where(Approval.status == status_filter)
    result = await db.execute(query.limit(100))
    return list(result.scalars().all())


@router.post("/{approval_id}/approve", response_model=ApprovalResponse)
async def approve(
    approval_id: str,
    payload: ApprovalDecisionRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles(UserRole.ADMIN)),
):
    result = await db.execute(select(Approval).where(Approval.id == approval_id).with_for_update())
    approval = result.scalar_one_or_none()
    if not approval:
        raise HTTPException(status_code=404, detail="Approval not found")
    if approval.status != ApprovalStatus.PENDING:
        raise HTTPException(status_code=409, detail="Approval has already been decided")

    trace_result = await db.execute(
        select(ExecutionTrace).where(ExecutionTrace.task_id == approval.task_id).with_for_update()
    )
    trace = trace_result.scalar_one_or_none()
    if not trace:
        raise HTTPException(status_code=404, detail="Execution trace not found")

    approval.status = ApprovalStatus.APPROVED
    approval.decided_by = user.id
    approval.decision_reason = payload.reason
    approval.decided_at = datetime.now(timezone.utc)

    engine = create_flow_engine(db, task_id=approval.task_id)
    await engine.resume_approved(trace=trace, approval=approval, approver=user)
    APPROVALS_PENDING.dec()
    await db.refresh(approval)
    return ApprovalResponse.model_validate(approval)


@router.post("/{approval_id}/reject", response_model=ApprovalResponse)
async def reject(
    approval_id: str,
    payload: ApprovalDecisionRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles(UserRole.ADMIN)),
):
    result = await db.execute(select(Approval).where(Approval.id == approval_id).with_for_update())
    approval = result.scalar_one_or_none()
    if not approval:
        raise HTTPException(status_code=404, detail="Approval not found")
    if approval.status != ApprovalStatus.PENDING:
        raise HTTPException(status_code=409, detail="Approval has already been decided")

    trace_result = await db.execute(
        select(ExecutionTrace).where(ExecutionTrace.task_id == approval.task_id).with_for_update()
    )
    trace = trace_result.scalar_one_or_none()
    if not trace:
        raise HTTPException(status_code=404, detail="Execution trace not found")

    approval.status = ApprovalStatus.REJECTED
    approval.decided_by = user.id
    approval.decision_reason = payload.reason
    approval.decided_at = datetime.now(timezone.utc)

    engine = create_flow_engine(db, task_id=approval.task_id)
    await engine.reject(trace=trace, approval=approval, approver=user)
    APPROVALS_PENDING.dec()
    await db.refresh(approval)
    return ApprovalResponse.model_validate(approval)
