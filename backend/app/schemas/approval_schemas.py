"""Approval API contracts."""
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.models.approval_models import ApprovalStatus


class ApprovalResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    task_id: str
    step_id: str
    tool_name: str
    description: str | None
    parameters: dict[str, Any]
    status: ApprovalStatus
    requested_by: int
    decided_by: int | None
    decision_reason: str | None
    created_at: datetime
    decided_at: datetime | None


class ApprovalDecisionRequest(BaseModel):
    reason: str | None = Field(None, max_length=1000)
