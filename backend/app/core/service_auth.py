"""Machine identities for API consumers; human sessions remain separate."""

import json
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import Depends, Form, HTTPException, status
from fastapi.security import (
    HTTPAuthorizationCredentials,
    HTTPBasic,
    HTTPBasicCredentials,
    HTTPBearer,
)
from jose import JWTError, jwt

from app.core.config import settings

SERVICE_ISSUER = "nexus-oms"
SERVICE_AUDIENCE = "nexus-oms-api"
basic_auth = HTTPBasic(auto_error=False)
bearer_auth = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class ServicePrincipal:
    client_id: str
    scopes: frozenset[str]
    order_ids: frozenset[int]
    allow_all_orders: bool


def _signing_key() -> str:
    key = settings.SERVICE_TOKEN_SIGNING_KEY
    if len(key) < 32 or key.lower().startswith(("replace-with-", "change-me", "your-")):
        raise HTTPException(status_code=503, detail="Service token signing key is not configured")
    return key


def _load_service_clients() -> dict[str, dict[str, Any]]:
    try:
        clients = json.loads(settings.SERVICE_CLIENTS_JSON.strip() or "{}")
    except (TypeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=503, detail="Service authentication is misconfigured") from exc
    if not isinstance(clients, dict):
        raise HTTPException(status_code=503, detail="Service authentication is misconfigured")
    return clients


def issue_service_token(
    credentials: HTTPBasicCredentials | None = Depends(basic_auth),
    grant_type: str = Form(...),
    scope: str = Form(default=""),
):
    if grant_type != "client_credentials":
        raise HTTPException(status_code=400, detail="grant_type must be client_credentials")
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Client authentication required",
            headers={"WWW-Authenticate": "Basic"},
        )

    client = _load_service_clients().get(credentials.username)
    configured_secret = client.get("secret", "") if isinstance(client, dict) else ""
    if (
        not isinstance(configured_secret, str)
        or len(configured_secret) < 32
        or configured_secret.lower().startswith(("replace-with-", "change-me", "your-"))
        or not secrets.compare_digest(credentials.password, configured_secret)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid client credentials",
            headers={"WWW-Authenticate": "Basic"},
        )

    configured_scopes = set(client.get("scopes", []))
    requested_scopes = set(scope.split()) if scope.strip() else configured_scopes
    if not requested_scopes or not requested_scopes.issubset(configured_scopes):
        raise HTTPException(status_code=400, detail="Requested scope is not allowed")

    try:
        order_ids = {int(value) for value in client.get("order_ids", [])}
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=503, detail="Service order allowlist is invalid") from exc
    if any(order_id <= 0 for order_id in order_ids):
        raise HTTPException(status_code=503, detail="Service order allowlist is invalid")

    now = datetime.now(timezone.utc)
    expires_in = settings.SERVICE_TOKEN_TTL_SECONDS
    payload = {
        "iss": SERVICE_ISSUER,
        "aud": SERVICE_AUDIENCE,
        "sub": credentials.username,
        "token_use": "service",
        "scope": sorted(requested_scopes),
        "order_ids": sorted(order_ids),
        "allow_all_orders": bool(client.get("allow_all_orders", False)),
        "iat": now,
        "exp": now + timedelta(seconds=expires_in),
    }
    token = jwt.encode(payload, _signing_key(), algorithm=settings.ALGORITHM)
    return {
        "access_token": token,
        "token_type": "Bearer",
        "expires_in": expires_in,
        "scope": " ".join(sorted(requested_scopes)),
    }


async def get_service_principal(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_auth),
) -> ServicePrincipal:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Service bearer token required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        payload = jwt.decode(
            credentials.credentials,
            _signing_key(),
            algorithms=[settings.ALGORITHM],
            issuer=SERVICE_ISSUER,
            audience=SERVICE_AUDIENCE,
        )
        order_ids = frozenset(int(value) for value in payload.get("order_ids", []))
    except (JWTError, TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired service token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    if payload.get("token_use") != "service" or not isinstance(payload.get("sub"), str):
        raise HTTPException(status_code=401, detail="Invalid service token")
    return ServicePrincipal(
        client_id=payload["sub"],
        scopes=frozenset(payload.get("scope", [])),
        order_ids=order_ids,
        allow_all_orders=bool(payload.get("allow_all_orders", False)),
    )


def require_service_scope(required_scope: str):
    async def dependency(
        principal: ServicePrincipal = Depends(get_service_principal),
    ) -> ServicePrincipal:
        if required_scope not in principal.scopes:
            raise HTTPException(status_code=403, detail="Service token lacks the required scope")
        return principal

    return dependency
