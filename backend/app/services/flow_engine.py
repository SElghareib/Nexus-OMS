"""Policy-controlled execution of agent plans with durable human approvals."""
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.metrics import APPROVALS_PENDING
from app.models.approval_models import Approval
from app.models.audit_models import ActionType, AuditLog, ExecutionStatus, ExecutionTrace
from app.models.user_models import User
from app.schemas.agent_schemas import AgentPlanStep, FlowEdge, FlowNode
from app.services.oms_tools import TOOL_REGISTRY, ToolError

logger = logging.getLogger(__name__)


class FlowEngine:
    """Executes plan steps and stops at the first action requiring approval."""

    def __init__(self, db: AsyncSession, task_id: str):
        self.db = db
        self.task_id = task_id
        self.nodes: List[FlowNode] = []
        self.edges: List[FlowEdge] = []
        self.pending_approvals: list[dict[str, Any]] = []
        self.knowledge_evidence: dict[str, Any] | None = None

    async def execute_plan(
        self,
        user_request: str,
        plan: list[AgentPlanStep],
        reasoning: str,
        requested_by: int,
    ) -> dict[str, Any]:
        self._add_node(
            node_id="start",
            node_type="plan",
            label="Task Received",
            status="success",
            data={"request": user_request, "reasoning": reasoning, "total_steps": len(plan)},
            position={"x": 0, "y": 0},
        )
        trace = ExecutionTrace(
            task_id=self.task_id,
            user_request=user_request,
            requested_by=requested_by,
            agent_plan=[step.model_dump(mode="json") for step in plan],
            nodes=[],
            edges=[],
            status=ExecutionStatus.RUNNING,
        )
        self.db.add(trace)
        await self.db.flush()

        final_result, has_pending = await self._run_steps(
            plan=plan,
            trace=trace,
            start_index=0,
            previous_node_id="start",
        )
        await self._finalize(trace, final_result, has_pending)
        return self._response(trace, final_result, has_pending)

    async def resume_approved(self, trace: ExecutionTrace, approval: Approval, approver: User) -> None:
        """Execute the approved step and continue until completion or the next approval."""
        plan = [AgentPlanStep.model_validate(step) for step in trace.agent_plan]
        self.nodes = [FlowNode.model_validate(node) for node in (trace.nodes or [])]
        self.edges = [FlowEdge.model_validate(edge) for edge in (trace.edges or [])]
        # A resumed execution uses a fresh engine. Recover the earlier retrieval
        # result from the durable trace so later approval checkpoints keep context.
        evidence_node = next(
            (
                node
                for node in reversed(self.nodes)
                if node.data.get("tool") == "search_operational_knowledge"
                and isinstance(node.data.get("result"), dict)
            ),
            None,
        )
        self.knowledge_evidence = evidence_node.data["result"] if evidence_node else None
        start_index = int(approval.step_id.removeprefix("step_"))
        trace.status = ExecutionStatus.RUNNING
        trace.completed_at = None

        final_result, has_pending = await self._run_steps(
            plan=plan,
            trace=trace,
            start_index=start_index,
            previous_node_id=approval.step_id + "_approval",
            approved_action=approval,
            approver=approver,
        )
        await self._finalize(trace, final_result, has_pending)

    async def reject(self, trace: ExecutionTrace, approval: Approval, approver: User) -> None:
        self.nodes = [FlowNode.model_validate(node) for node in (trace.nodes or [])]
        self.edges = [FlowEdge.model_validate(edge) for edge in (trace.edges or [])]
        approval_node_id = approval.step_id + "_approval"
        node = self._find_node(approval_node_id)
        if node:
            node.label = "❌ Rejected"
            node.status = "rejected"
            node.data.update({"decision_reason": approval.decision_reason, "decided_by": approver.id})
        plan_node = self._find_node(approval.step_id)
        if plan_node:
            plan_node.status = "failed"

        trace.status = ExecutionStatus.REJECTED
        trace.completed_at = datetime.now(timezone.utc)
        await self._log_audit(
            action_type=ActionType.HIGH_RISK_WRITE,
            tool_name=approval.tool_name,
            description=approval.description or "High-risk action rejected",
            input_data=approval.parameters,
            status=ExecutionStatus.REJECTED,
            error_message=approval.decision_reason,
            requires_approval=True,
            approved_by=str(approver.id),
        )
        trace.nodes = [node.model_dump(mode="json") for node in self.nodes]
        trace.edges = [edge.model_dump(mode="json") for edge in self.edges]
        await self.db.commit()
        await self.db.refresh(trace)

    async def _run_steps(
        self,
        plan: list[AgentPlanStep],
        trace: ExecutionTrace,
        start_index: int,
        previous_node_id: str,
        approved_action: Approval | None = None,
        approver: User | None = None,
    ) -> tuple[Any, bool]:
        final_result = trace.final_result
        for index in range(start_index, len(plan)):
            step = plan[index]
            step_id = f"step_{index}"
            is_approved_step = approved_action is not None and index == start_index
            tool_info = TOOL_REGISTRY.get(step.tool_name)
            if not tool_info:
                await self._fail_step(
                    trace=trace,
                    step=step,
                    step_id=step_id,
                    previous_node_id=previous_node_id,
                    error=f"Unknown tool: {step.tool_name}",
                    action_type=ActionType.READ,
                )
                return final_result, False

            if not is_approved_step:
                self._add_node(
                    node_id=step_id,
                    node_type="plan",
                    label=f"Step {index + 1}: {step.tool_name}",
                    status="running",
                    data={
                        "description": step.description,
                        "parameters": step.parameters,
                        "permission_level": step.permission_level,
                    },
                    position={"x": 250, "y": index * 140},
                )
                self._add_edge(previous_node_id, step_id, label=f"Step {index + 1}")
            else:
                plan_node = self._find_node(step_id)
                if plan_node:
                    plan_node.status = "running"

            if tool_info["requires_approval"] and not is_approved_step:
                approval_node_id = f"{step_id}_approval"
                self._add_node(
                    node_id=approval_node_id,
                    node_type="result",
                    label="⚠️ Awaiting Approval",
                    status="waiting_approval",
                    data={
                        "tool": step.tool_name,
                        "action": step.description,
                        "parameters": step.parameters,
                        "knowledge_evidence": self.knowledge_evidence,
                    },
                    position={"x": 650, "y": index * 140},
                )
                self._add_edge(step_id, approval_node_id)
                approval = Approval(
                    task_id=self.task_id,
                    step_id=step_id,
                    tool_name=step.tool_name,
                    description=step.description,
                    parameters=step.parameters,
                    requested_by=trace.requested_by,
                )
                self.db.add(approval)
                await self.db.flush()
                APPROVALS_PENDING.inc()
                approval_node = self._find_node(approval_node_id)
                if approval_node:
                    approval_node.data["approval_id"] = approval.id
                self.pending_approvals.append(
                    {
                        "approval_id": approval.id,
                        "step_id": step_id,
                        "approval_node_id": approval_node_id,
                        "tool_name": step.tool_name,
                        "description": step.description,
                        "parameters": step.parameters,
                    }
                )
                await self._log_audit(
                    action_type=ActionType(tool_info["permission_level"]),
                    tool_name=step.tool_name,
                    description=step.description,
                    input_data=step.parameters,
                    status=ExecutionStatus.WAITING_APPROVAL,
                    requires_approval=True,
                )
                trace.status = ExecutionStatus.WAITING_APPROVAL
                trace.completed_at = None
                return final_result, True

            parameters = approved_action.parameters if is_approved_step and approved_action else step.parameters
            try:
                result = await tool_info["function"](self.db, **parameters)
            except (ToolError, TypeError, ValueError) as exc:
                await self._fail_step(
                    trace=trace,
                    step=step,
                    step_id=step_id,
                    previous_node_id=f"{step_id}_approval" if is_approved_step else step_id,
                    error=str(exc),
                    action_type=ActionType(tool_info["permission_level"]),
                )
                return final_result, False

            is_knowledge_lookup = step.tool_name == "search_operational_knowledge"
            if is_knowledge_lookup:
                self.knowledge_evidence = result

            # A retrieval call can succeed technically while returning no usable
            # evidence. Keep that distinction visible on the graph for reviewers.
            evidence_is_usable = (
                bool(result.get("citations"))
                and not bool(result.get("insufficient_evidence", True))
            ) if is_knowledge_lookup and isinstance(result, dict) else False
            result_status = (
                ("success" if evidence_is_usable else "degraded")
                if is_knowledge_lookup
                else "success"
            )
            result_label = (
                ("Evidence retrieved" if evidence_is_usable else "Evidence unavailable or limited")
                if is_knowledge_lookup
                else "✅ Success"
            )

            result_node_id = f"{step_id}_result"
            self._add_node(
                node_id=result_node_id,
                node_type="result",
                label=result_label,
                status=result_status,
                data={"tool": step.tool_name, "result": result},
                position={"x": 1000, "y": index * 140},
            )
            if is_approved_step:
                approval_node = self._find_node(f"{step_id}_approval")
                if approval_node:
                    approval_node.label = "✅ Approved"
                    approval_node.status = "success"
                    approval_node.data.update(
                        {"decision_reason": approved_action.decision_reason, "decided_by": approver.id if approver else None}
                    )
                self._add_edge(f"{step_id}_approval", result_node_id)
            else:
                self._add_edge(step_id, result_node_id)

            plan_node = self._find_node(step_id)
            if plan_node:
                plan_node.status = "success"
            await self._log_audit(
                action_type=ActionType(tool_info["permission_level"]),
                tool_name=step.tool_name,
                description=step.description,
                input_data=parameters,
                output_data=result,
                status=ExecutionStatus.SUCCESS,
                requires_approval=is_approved_step,
                approved_by=str(approver.id) if is_approved_step and approver else None,
            )
            final_result = result
            previous_node_id = result_node_id

        return final_result, False

    async def _fail_step(
        self,
        trace: ExecutionTrace,
        step: AgentPlanStep,
        step_id: str,
        previous_node_id: str,
        error: str,
        action_type: ActionType,
    ) -> None:
        fail_node_id = f"{step_id}_fail"
        self._add_node(
            node_id=fail_node_id,
            node_type="result",
            label="❌ Failed",
            status="failed",
            data={"tool": step.tool_name, "error": error},
            position={"x": 650, "y": int(step_id.removeprefix("step_")) * 140},
        )
        self._add_edge(previous_node_id, fail_node_id, style={"stroke": "#ef4444", "strokeWidth": 2})
        plan_node = self._find_node(step_id)
        if plan_node:
            plan_node.status = "failed"
        await self._log_audit(
            action_type=action_type,
            tool_name=step.tool_name,
            description=step.description,
            input_data=step.parameters,
            error_message=error,
            status=ExecutionStatus.FAILED,
        )
        trace.status = ExecutionStatus.FAILED
        trace.completed_at = datetime.now(timezone.utc)

    async def _finalize(self, trace: ExecutionTrace, final_result: Any, has_pending: bool) -> None:
        if not has_pending and trace.status not in {ExecutionStatus.FAILED, ExecutionStatus.REJECTED}:
            trace.status = ExecutionStatus.SUCCESS
            trace.completed_at = datetime.now(timezone.utc)
        trace.nodes = [node.model_dump(mode="json") for node in self.nodes]
        trace.edges = [edge.model_dump(mode="json") for edge in self.edges]
        trace.final_result = final_result
        await self.db.commit()
        await self.db.refresh(trace)

    def _response(self, trace: ExecutionTrace, final_result: Any, has_pending: bool) -> dict[str, Any]:
        return {
            "task_id": self.task_id,
            "success": trace.status == ExecutionStatus.SUCCESS,
            "status": trace.status.value,
            "result": final_result,
            "execution_trace": {
                "nodes": [node.model_dump(mode="json") for node in self.nodes],
                "edges": [edge.model_dump(mode="json") for edge in self.edges],
            },
            "requires_approval": has_pending,
            "pending_actions": self.pending_approvals,
            "message": (
                "Task completed successfully"
                if trace.status == ExecutionStatus.SUCCESS
                else "Task requires approval"
                if has_pending
                else "Task failed"
            ),
        }

    def _add_node(
        self,
        node_id: str,
        node_type: str,
        label: str,
        status: str,
        data: Dict[str, Any],
        position: Optional[Dict[str, float]] = None,
    ) -> None:
        self.nodes.append(
            FlowNode(
                id=node_id,
                type=node_type,
                label=label,
                status=status,
                data=data,
                position=position or {"x": 0, "y": 0},
            )
        )

    def _add_edge(
        self,
        source: str,
        target: str,
        label: Optional[str] = None,
        animated: bool = False,
        style: Optional[Dict[str, Any]] = None,
    ) -> None:
        self.edges.append(
            FlowEdge(id=f"{source}_{target}", source=source, target=target, label=label, animated=animated, style=style)
        )

    def _find_node(self, node_id: str) -> FlowNode | None:
        return next((node for node in self.nodes if node.id == node_id), None)

    async def _log_audit(
        self,
        action_type: ActionType,
        tool_name: str,
        description: str,
        input_data: Dict[str, Any],
        status: ExecutionStatus,
        output_data: Optional[Dict[str, Any]] = None,
        error_message: Optional[str] = None,
        requires_approval: bool = False,
        approved_by: str | None = None,
    ) -> None:
        self.db.add(
            AuditLog(
                task_id=self.task_id,
                action_type=action_type,
                tool_name=tool_name,
                action_description=description,
                input_data=input_data,
                output_data=output_data,
                status=status,
                error_message=error_message,
                requires_approval=requires_approval,
                approved_by=approved_by,
            )
        )


def create_flow_engine(db: AsyncSession, task_id: Optional[str] = None) -> FlowEngine:
    return FlowEngine(db=db, task_id=task_id or str(uuid.uuid4()))
