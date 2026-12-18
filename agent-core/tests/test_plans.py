"""Regression tests for the deterministic planner's approval-aware integrations."""

from app.main import create_plan


def test_refund_plan_retrieves_policy_before_the_approval_gated_write():
    plan = create_plan("Please review a refund for order #42", {})

    assert [item["tool"] for item in plan] == [
        "get_order",
        "search_operational_knowledge",
        "issue_refund",
    ]
    assert plan[1]["permission_level"] == "read"
    assert plan[1]["parameters"]["top_k"] == 3
    assert plan[2]["permission_level"] == "high_risk_write"


def test_cancellation_plan_retrieves_policy_before_the_approval_gated_write():
    plan = create_plan("Please cancel order #73", {})

    assert [item["tool"] for item in plan] == [
        "get_order",
        "search_operational_knowledge",
        "cancel_order",
    ]
    assert plan[1]["permission_level"] == "read"
    assert plan[2]["permission_level"] == "high_risk_write"


def test_read_only_order_lookup_does_not_add_an_unnecessary_knowledge_call():
    plan = create_plan("Inspect order #15", {})

    assert [item["tool"] for item in plan] == ["get_order"]
    assert plan[0]["permission_level"] == "read"
