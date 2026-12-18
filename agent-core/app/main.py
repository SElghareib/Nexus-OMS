"""Deterministic local Agent Core used for demos and integration tests.

The production interface is intentionally small: accept a natural-language task and
return a plan. Nexus OMS remains responsible for authorization, validation,
approval, and execution.
"""
from __future__ import annotations

import re
from typing import Any

from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(title="Nexus Agent Core Mock", version="0.2.0")


class PlanRequest(BaseModel):
    task: str = Field(..., min_length=1, max_length=4000)
    context: dict[str, Any] = Field(default_factory=dict)


def step(number: int, tool: str, description: str, parameters: dict[str, Any], permission: str) -> dict[str, Any]:
    return {
        "step": number,
        "tool": tool,
        "description": description,
        "parameters": parameters,
        "permission_level": permission,
    }


def create_plan(task: str, context: dict[str, Any]) -> list[dict[str, Any]]:
    normalized = task.lower()
    order_id = context.get("order_id")
    customer_id = context.get("customer_id")

    if order_id is None:
        match = re.search(r"order\s*#?(\d+)", normalized)
        if match:
            order_id = int(match.group(1))

    if "refund" in normalized and order_id is not None:
        return [
            step(
                1,
                "get_order",
                "Verify the order before proposing a refund",
                {"order_id": order_id},
                "read",
            ),
            step(
                2,
                "search_operational_knowledge",
                "Find the applicable refund policy and required evidence",
                {
                    "query": "refund eligibility, refund calculation, and approval policy",
                    "top_k": 3,
                },
                "read",
            ),
            step(
                3,
                "issue_refund",
                "Propose the refund for administrator approval",
                {"order_id": order_id},
                "high_risk_write",
            ),
        ]

    if "cancel" in normalized and order_id is not None:
        return [
            step(
                1,
                "get_order",
                "Verify the order can be cancelled",
                {"order_id": order_id},
                "read",
            ),
            step(
                2,
                "search_operational_knowledge",
                "Find the applicable cancellation policy and timing restrictions",
                {
                    "query": "order cancellation eligibility, delivery status, and cancellation policy",
                    "top_k": 3,
                },
                "read",
            ),
            step(
                3,
                "cancel_order",
                "Propose cancellation for administrator approval",
                {"order_id": order_id},
                "high_risk_write",
            ),
        ]

    if "discount" in normalized and order_id is not None:
        percent = 10
        match = re.search(r"(\d+(?:\.\d+)?)\s*%", normalized)
        if match:
            percent = min(100, max(0, int(float(match.group(1)))))
        return [
            step(1, "get_order", "Inspect the current order total", {"order_id": order_id}, "read"),
            step(2, "apply_discount", "Apply the requested discount", {"order_id": order_id, "discount_percent": percent}, "low_risk_write"),
        ]

    if "stuck" in normalized and order_id is not None:
        return [
            step(1, "get_order", "Inspect the stuck order", {"order_id": order_id}, "read"),
            step(2, "mark_order_stuck", "Record the intervention reason", {"order_id": order_id, "reason": "Agent investigation requested"}, "high_risk_write"),
        ]

    if order_id is not None:
        return [step(1, "get_order", "Retrieve and summarize the order", {"order_id": order_id}, "read")]

    if customer_id is not None:
        return [step(1, "get_customer", "Retrieve customer context", {"customer_id": customer_id}, "read")]

    if "inventory" in normalized or "stock" in normalized:
        sku_match = re.search(r"\b[A-Z]{2,}-\d{3,}\b", task.upper())
        if sku_match:
            return [step(1, "check_inventory", "Check inventory for the requested SKU", {"sku": sku_match.group(0)}, "read")]

    return [
        step(1, "search_orders", "Find orders that currently need attention", {"status": "stuck", "limit": 10}, "read")
    ]


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "healthy", "service": "nexus-agent-core"}


@app.post("/api/v1/agent/plan")
async def plan(request: PlanRequest) -> dict[str, Any]:
    plan_steps = create_plan(request.task, request.context)
    return {
        "success": True,
        "plan": plan_steps,
        "reasoning": "Deterministic demo plan generated from the requested intent. Nexus OMS enforces all tool policy and approval checks.",
        "estimated_steps": len(plan_steps),
    }
