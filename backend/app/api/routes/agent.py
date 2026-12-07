"""
API routes for Agent integration.
Handles task execution and flow visualization.
"""
import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import TASK_ID
from app.core.metrics import AGENT_TASKS
from app.core.security import require_roles
from app.db.session import get_db
from app.models.audit_models import ExecutionTrace
from app.models.user_models import User, UserRole
from app.schemas.agent_schemas import (
    AgentTaskRequest,
    AgentTaskResponse,
    FlowData,
)
from app.services.agent_client import AgentClientError, agent_client
from app.services.flow_engine import create_flow_engine

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/agent", tags=["agent"])


@router.post("/run", response_model=AgentTaskResponse)
async def run_agent_task(
    request: AgentTaskRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR)),
):
    """
    Run an agent task.
    
    1. Sends the task to Agent Core (Project 1) to get an execution plan
    2. Executes the plan using local OMS tools
    3. Returns the result with execution trace for visualization
    """
    task_id = str(uuid.uuid4())
    task_token = TASK_ID.set(task_id)
    try:
        logger.info("Sending task to Agent Core", extra={"task_length": len(request.task_description)})
        plan_response = await agent_client.send_task(request)
        
        if not plan_response.success:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Agent Core failed to generate plan: {plan_response.reasoning}"
            )
        
        logger.info(f"Received plan with {len(plan_response.plan)} steps")
        
        # Execute the plan
        engine = create_flow_engine(db, task_id=task_id)
        result = await engine.execute_plan(
            user_request=request.task_description,
            plan=plan_response.plan,
            reasoning=plan_response.reasoning,
            requested_by=user.id,
        )
        
        outcome = "success" if result["success"] else "awaiting_approval" if result["requires_approval"] else "failed"
        AGENT_TASKS.labels(outcome=outcome).inc()
        return AgentTaskResponse(**result)

    except AgentClientError as e:
        AGENT_TASKS.labels(outcome="planner_unavailable").inc()
        logger.error(f"Agent Core communication error: {e}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(e),
        ) from e
    except HTTPException:
        AGENT_TASKS.labels(outcome="rejected").inc()
        raise
    except Exception as e:
        AGENT_TASKS.labels(outcome="error").inc()
        logger.error(f"Unexpected error executing agent task: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to execute task: {str(e)}",
        ) from e
    finally:
        TASK_ID.reset(task_token)


@router.get("/flow/{task_id}", response_model=FlowData)
async def get_flow_data(
    task_id: str,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OPERATOR, UserRole.VIEWER)),
):
    """
    Get React Flow visualization data for a completed or running task.
    """
    result = await db.execute(
        select(ExecutionTrace).where(ExecutionTrace.task_id == task_id)
    )
    trace = result.scalar_one_or_none()
    
    if not trace:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Task {task_id} not found"
        )
    
    return FlowData(
        nodes=trace.nodes,
        edges=trace.edges,
        task_id=task_id,
        status=trace.status.value,
    )


@router.get("/health")
async def agent_health():
    """Check if Agent Core is available."""
    is_healthy = await agent_client.health_check()
    
    if is_healthy:
        return {"status": "healthy", "agent_core": "connected"}
    else:
        return {"status": "degraded", "agent_core": "disconnected"}
