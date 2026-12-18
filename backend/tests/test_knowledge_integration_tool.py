"""The agent's knowledge connector is read-only and fails open to an explicit empty result."""

import pytest

from app.models.audit_models import ActionType
from app.services import oms_tools


@pytest.mark.asyncio
async def test_knowledge_tool_bounds_results_and_returns_citations(monkeypatch):
    calls = {}

    async def fake_search(query, top_k):
        calls["query"] = query
        calls["top_k"] = top_k
        return {
            "status": "connected",
            "insufficient_evidence": False,
            "providers": [{"provider": "agentic-rag", "status": "connected"}],
            "citations": [
                {
                    "provider": "agentic-rag",
                    "document_name": f"policy-{index}.md",
                    "excerpt": "A cited operational rule.",
                }
                for index in range(8)
            ],
        }

    monkeypatch.setattr(oms_tools, "search_knowledge", fake_search)

    result = await oms_tools.search_operational_knowledge(
        None,
        query="  refund eligibility  ",
        top_k=99,
    )

    assert calls == {"query": "refund eligibility", "top_k": 5}
    assert result["status"] == "connected"
    assert result["insufficient_evidence"] is False
    assert len(result["citations"]) == 5
    assert result["providers"][0]["provider"] == "agentic-rag"


@pytest.mark.asyncio
async def test_provider_outage_is_reported_without_blocking_the_oms_plan(monkeypatch):
    async def unavailable_search(*_args, **_kwargs):
        raise TimeoutError("the remote provider is unavailable")

    monkeypatch.setattr(oms_tools, "search_knowledge", unavailable_search)

    result = await oms_tools.search_operational_knowledge(
        None,
        query="cancellation policy",
    )

    assert result["status"] == "unavailable"
    assert result["insufficient_evidence"] is True
    assert result["citations"] == []
    assert {provider["status"] for provider in result["providers"]} == {"unreachable"}


def test_knowledge_tool_is_registered_as_read_only():
    tool = oms_tools.TOOL_REGISTRY["search_operational_knowledge"]

    assert tool["permission_level"] is ActionType.READ
    assert tool["requires_approval"] is False
