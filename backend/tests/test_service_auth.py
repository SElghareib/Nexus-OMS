"""Machine-token issuance must preserve tenant and scope boundaries."""

import json

import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBasicCredentials
from jose import jwt

from app.core import service_auth
from app.core.config import settings


def configure_test_client(monkeypatch):
    signing_key = "nexus-test-service-signing-key-with-more-than-32-chars"
    client_secret = "nexus-client-secret-that-is-at-least-32-characters"
    monkeypatch.setattr(settings, "SERVICE_TOKEN_SIGNING_KEY", signing_key)
    monkeypatch.setattr(
        settings,
        "SERVICE_CLIENTS_JSON",
        json.dumps(
            {
                "aegis-auditor": {
                    "secret": client_secret,
                    "scopes": ["orders:read"],
                    "order_ids": [12, 13],
                }
            }
        ),
    )
    return signing_key, client_secret


def test_client_credentials_issue_audience_bound_order_token(monkeypatch):
    signing_key, client_secret = configure_test_client(monkeypatch)
    issued = service_auth.issue_service_token(
        credentials=HTTPBasicCredentials(username="aegis-auditor", password=client_secret),
        grant_type="client_credentials",
        scope="orders:read",
    )
    payload = jwt.decode(
        issued["access_token"],
        signing_key,
        algorithms=["HS256"],
        audience=service_auth.SERVICE_AUDIENCE,
        issuer=service_auth.SERVICE_ISSUER,
    )

    assert issued["token_type"] == "Bearer"
    assert issued["expires_in"] == 900
    assert payload["sub"] == "aegis-auditor"
    assert payload["scope"] == ["orders:read"]
    assert payload["order_ids"] == [12, 13]


@pytest.mark.asyncio
async def test_service_identity_is_limited_to_granted_scope_and_orders(monkeypatch):
    _, client_secret = configure_test_client(monkeypatch)
    issued = service_auth.issue_service_token(
        credentials=HTTPBasicCredentials(username="aegis-auditor", password=client_secret),
        grant_type="client_credentials",
        scope="orders:read",
    )
    principal = await service_auth.get_service_principal(
        HTTPAuthorizationCredentials(scheme="Bearer", credentials=issued["access_token"])
    )

    assert principal.client_id == "aegis-auditor"
    assert 12 in principal.order_ids
    assert 999 not in principal.order_ids
    with pytest.raises(HTTPException) as error:
        await service_auth.require_service_scope("orders:write")(principal)
    assert error.value.status_code == 403


def test_service_client_cannot_escalate_scopes(monkeypatch):
    _, client_secret = configure_test_client(monkeypatch)
    with pytest.raises(HTTPException) as error:
        service_auth.issue_service_token(
            credentials=HTTPBasicCredentials(username="aegis-auditor", password=client_secret),
            grant_type="client_credentials",
            scope="orders:read approvals:decide",
        )
    assert error.value.status_code == 400
