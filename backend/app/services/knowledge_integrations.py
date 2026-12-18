"""Outbound clients for approved knowledge providers.

Provider addresses and client secrets come only from server configuration. A
caller cannot supply arbitrary URLs, which keeps this endpoint from becoming an
SSRF proxy.
"""

import asyncio
from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import settings


@dataclass(frozen=True)
class ProviderConfig:
    key: str
    name: str
    base_url: str
    client_id: str
    client_secret: str
    resource_id: str
    resource_label: str


def provider_configs() -> list[ProviderConfig]:
    return [
        ProviderConfig(
            key="aegis",
            name="Aegis",
            base_url=settings.AEGIS_BASE_URL.rstrip("/"),
            client_id=settings.AEGIS_CLIENT_ID,
            client_secret=settings.AEGIS_CLIENT_SECRET,
            resource_id=str(settings.AEGIS_WORKSPACE_ID or ""),
            resource_label="workspace",
        ),
        ProviderConfig(
            key="agentic-rag",
            name="Agentic-RAG",
            base_url=settings.AGENTIC_RAG_BASE_URL.rstrip("/"),
            client_id=settings.AGENTIC_RAG_CLIENT_ID,
            client_secret=settings.AGENTIC_RAG_CLIENT_SECRET,
            resource_id=settings.AGENTIC_RAG_ORGANIZATION_ID.strip(),
            resource_label="organization",
        ),
    ]


def provider_summaries() -> list[dict[str, Any]]:
    summaries = []
    for provider in provider_configs():
        configured = bool(
            provider.base_url and provider.client_id and provider.client_secret and provider.resource_id
        )
        summaries.append(
            {
                "id": provider.key,
                "name": provider.name,
                "status": "configured" if configured else "needs_configuration",
                "base_url": provider.base_url or None,
                "resource_label": provider.resource_label,
                "api_docs_path": "/docs",
                "scope": "knowledge:search",
            }
        )
    return summaries


def _normalize_citations(provider_key: str, payload: dict[str, Any]) -> list[dict[str, Any]]:
    normalized: list[dict[str, Any]] = []
    for citation in payload.get("citations", []):
        normalized.append(
            {
                "provider": provider_key,
                "score_type": "tfidf_cosine" if provider_key == "aegis" else "weighted_rrf",
                "document_id": str(citation.get("document_id") or ""),
                "document_name": citation.get("document_name") or citation.get("filename") or "Source document",
                "chunk_index": citation.get("chunk_index"),
                "excerpt": citation.get("excerpt") or citation.get("text") or "",
                "score": float(citation.get("score") or 0.0),
            }
        )
    return normalized


async def search_provider(provider: ProviderConfig, query: str, top_k: int = 5) -> dict[str, Any]:
    if not (provider.base_url and provider.client_id and provider.client_secret and provider.resource_id):
        return {
            "provider": provider.key,
            "status": "not_configured",
            "error": f"Configure the {provider.name} URL, service credential, and {provider.resource_label} ID.",
            "citations": [],
        }

    timeout = httpx.Timeout(12.0, connect=3.0)
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            token_response = await client.post(
                f"{provider.base_url}/api/v1/integrations/token",
                auth=httpx.BasicAuth(provider.client_id, provider.client_secret),
                data={"grant_type": "client_credentials", "scope": "knowledge:search"},
            )
            token_response.raise_for_status()
            token = token_response.json()["access_token"]

            if provider.key == "aegis":
                request_body = {
                    "workspace_id": int(provider.resource_id),
                    "query": query,
                    "top_k": top_k,
                }
            else:
                request_body = {
                    "organization_id": provider.resource_id,
                    "query": query,
                    "top_k": top_k,
                }

            response = await client.post(
                f"{provider.base_url}/api/v1/integrations/knowledge/search",
                headers={"Authorization": f"Bearer {token}"},
                json=request_body,
            )
            response.raise_for_status()
            payload = response.json()
            return {
                "provider": provider.key,
                "status": "connected",
                "insufficient_evidence": bool(payload.get("insufficient_evidence", False)),
                "citations": _normalize_citations(provider.key, payload),
            }
    except httpx.HTTPStatusError as exc:
        status_code = exc.response.status_code
        message = (
            "Service credentials were rejected."
            if status_code == 401
            else "The service denied the configured scope or resource."
            if status_code == 403
            else f"The service returned HTTP {status_code}."
        )
        return {"provider": provider.key, "status": "error", "error": message, "citations": []}
    except httpx.RequestError:
        return {
            "provider": provider.key,
            "status": "unreachable",
            "error": "The service could not be reached before the connection timeout.",
            "citations": [],
        }
    except (KeyError, ValueError, TypeError):
        return {
            "provider": provider.key,
            "status": "error",
            "error": "The service returned an unexpected response.",
            "citations": [],
        }


async def search_knowledge(query: str, top_k: int = 5) -> dict[str, Any]:
    providers = provider_configs()
    results = await asyncio.gather(
        *(search_provider(provider, query, top_k) for provider in providers)
    )
    citations = [citation for result in results for citation in result["citations"]]
    connected = any(result["status"] == "connected" for result in results)
    return {
        "query": query,
        "providers": results,
        "citations": citations,
        "insufficient_evidence": not bool(citations),
        "status": "connected" if connected else "degraded",
    }
