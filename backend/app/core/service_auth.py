"""Machine identities for API consumers; human sessions remain separate.

Service credentials are provisioned by an operator, exchanged server-side, and
restricted by short-lived tokens. They are deliberately not compatible with the
human login token configuration.
"""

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
SERVICE_TOKEN_ALGORITHM = "HS256"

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
    is_placeholder = key.lower().startswith(("replace-with-", "change-me", "your-"))
    if len(key) < 32 or is_placeholder:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Service token signing key is not configured",
        )
    return key


def _load_service_clients() -> dict[str, dict[str, Any]]:
    """Load machine identities from trusted deployment configuration."""
    try:
        clients = json.loads(settings.SERVICE_CLIENTS_JSON.strip() or "{}")
    except (TypeError, json.JSONDecodeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Service authentication is misconfigured",
        ) from exc

    if not isinstance(clients, dict):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Service authentication is misconfigured",
        )
    return clients


def _configured_order_ids(client: dict[str, Any]) -> frozenset[int]:
    raw_order_ids = client.get("order_ids", [])
    if not isinstance(raw_order_ids, list):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Service order allowlist is invalid",
        )

    order_ids: set[int] = set()
    for value in raw_order_ids:
        # Reject bools and fractional numbers; silently coercing either would
        # make a deployment typo broaden or change the resource allowlist.
        if isinstance(value, bool):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Service order allowlist is invalid",
            )
        if isinstance(value, int):
            order_id = value
        elif isinstance(value, str) and value.isdigit():
            order_id = int(value)
        else:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Service order allowlist is invalid",
            )
        if order_id <= 0:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Service order allowlist is invalid",
            )
        order_ids.add(order_id)

    return frozenset(order_ids)


def issue_service_token(
    credentials: HTTPBasicCredentials | None = Depends(basic_auth),
    grant_type: str = Form(...),
    scope: str = Form(default=""),
) -> dict[str, Any]:
    """Exchange a configured client credential for a scoped service token."""
    if grant_type != "client_credentials":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="grant_type must be client_credentials",
        )
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Client authentication required",
            headers={"WWW-Authenticate": "Basic"},
        )

    client = _load_service_clients().get(credentials.username)
    if not isinstance(client, dict):
        client = {}
    configured_secret = client.get("secret", "")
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

    raw_scopes = client.get("scopes", [])
    if not isinstance(raw_scopes, list) or not all(
        isinstance(value, str) and value.strip() for value in raw_scopes
    ):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Service scope configuration is invalid",
        )

    configured_scopes = set(raw_scopes)
    requested_scopes = set(scope.split()) if scope.strip() else configured_scopes
    if not requested_scopes or not requested_scopes.issubset(configured_scopes):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Requested scope is not allowed",
        )

    allow_all_orders = client.get("allow_all_orders", False)
    if not isinstance(allow_all_orders, bool):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Service order access configuration is invalid",
        )
    order_ids = _configured_order_ids(client)
    if "orders:read" in requested_scopes and not (order_ids or allow_all_orders):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Order access is configured without an order allowlist",
        )

    now = datetime.now(timezone.utc)
    expires_in = settings.SERVICE_TOKEN_TTL_SECONDS
    payload = {
        "iss": SERVICE_ISSUER,
        "aud": SERVICE_AUDIENCE,
        "sub": credentials.username,
        "token_use": "service",
        "scope": sorted(requested_scopes),
        "order_ids": sorted(order_ids),
        "allow_all_orders": allow_all_orders,
        "iat": now,
        "exp": now + timedelta(seconds=expires_in),
    }
    token = jwt.encode(
        payload,
        _signing_key(),
        algorithm=SERVICE_TOKEN_ALGORITHM,
    )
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
            algorithms=[SERVICE_TOKEN_ALGORITHM],
            issuer=SERVICE_ISSUER,
            audience=SERVICE_AUDIENCE,
        )
        raw_scopes = payload.get("scope", [])
        raw_order_ids = payload.get("order_ids", [])
        allow_all_orders = payload.get("allow_all_orders", False)
        if (
            not isinstance(raw_scopes, list)
            or not all(isinstance(value, str) and value.strip() for value in raw_scopes)
            or not isinstance(raw_order_ids, list)
            or not isinstance(allow_all_orders, bool)
        ):
            raise ValueError("Invalid service token claims")

        order_ids = frozenset(
            value for value in raw_order_ids if isinstance(value, int) and not isinstance(value, bool)
        )
        if len(order_ids) != len(raw_order_ids) or any(value <= 0 for value in order_ids):
            raise ValueError("Invalid order allowlist claims")
    except (JWTError, TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired service token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    if payload.get("token_use") != "service" or not isinstance(payload.get("sub"), str):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid service token",
        )

    scopes = frozenset(raw_scopes)
    if "orders:read" in scopes and not (order_ids or allow_all_orders):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Service token has no order access grant",
        )

    return ServicePrincipal(
        client_id=payload["sub"],
        scopes=scopes,
        order_ids=order_ids,
        allow_all_orders=allow_all_orders,
    )


def require_service_scope(required_scope: str):
    async def dependency(
        principal: ServicePrincipal = Depends(get_service_principal),
    ) -> ServicePrincipal:
        if required_scope not in principal.scopes:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Service token lacks the required scope",
            )
        return principal

    return dependency
