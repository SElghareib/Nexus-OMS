# API Overview

Base path: `/api/v1`

Interactive OpenAPI documentation is available at `/docs` when the backend is running.

## Authentication

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/login` | Authenticate with email/password and receive an HttpOnly JWT cookie |
| POST | `/auth/logout` | Clear the session cookie |
| GET | `/auth/me` | Return the current user |

All other business endpoints require the session cookie or a Bearer token.

## Orders

| Method | Path | Required role |
|---|---|---|
| GET | `/orders` | viewer, operator, admin |
| GET | `/orders/stats` | viewer, operator, admin |
| GET | `/orders/{id}` | viewer, operator, admin |
| POST | `/orders` | operator, admin |
| PATCH | `/orders/{id}` | operator, admin |
| DELETE | `/orders/{id}` | admin |

Order creation accepts `idempotency_key`. Repeating the same key and payload returns the original order; changing the payload while reusing the key returns `409`.

`GET /orders/stats` returns server-calculated `total_orders`, `stuck_orders`, `active_orders`, and `order_value`. Active fulfillment includes pending, processing, and stuck orders.

## Agent

| Method | Path | Required role |
|---|---|---|
| POST | `/agent/run` | operator, admin |
| GET | `/agent/flow/{task_id}` | viewer, operator, admin |
| GET | `/agent/health` | public health signal |

A high-risk plan returns `requires_approval: true` and includes pending actions with a persisted `approval_id`.

## Approvals

| Method | Path | Required role |
|---|---|---|
| GET | `/approvals` | operator, admin |
| POST | `/approvals/{id}/approve` | admin |
| POST | `/approvals/{id}/reject` | admin |

Approving resumes execution from the approved step. Rejecting terminates the trace without executing the write.

See `docs/DOMAIN.md` for pricing, inventory, state-transition, and refund invariants.

## Errors

Errors use standard HTTP status codes and a JSON body:

```json
{ "detail": "You do not have permission to perform this action" }
```

Common statuses: `401` unauthenticated, `403` forbidden, `404` not found, `409` already decided or conflicting state.
