# Observability

## Logs

The backend emits structured JSON logs. Each request receives an `X-Request-ID`; callers may supply their own value up to 100 characters. Agent execution also propagates a task ID.

Example fields:

```json
{
  "timestamp": "2026-12-02T12:00:00Z",
  "levelname": "INFO",
  "name": "app.api.routes.agent",
  "message": "HTTP request completed",
  "request_id": "b7c...",
  "task_id": "e12...",
  "http_method": "POST",
  "route": "/api/v1/agent/run",
  "status_code": 200,
  "duration_ms": 84.2
}
```

Task text and request bodies are intentionally not logged.

## Health probes

- `GET /health/live` — process liveness; no dependency calls.
- `GET /health/ready` — PostgreSQL and Agent Core reachability; returns `503` when degraded.
- `GET /health` — backwards-compatible service signal.

## Metrics

`GET /metrics` exposes Prometheus metrics:

- `nexus_http_requests_total`
- `nexus_http_request_duration_seconds`
- `nexus_agent_tasks_total`
- `nexus_approvals_pending`
- `nexus_order_operations_total`

Start local Prometheus with:

```bash
docker compose -f docker-compose.yml -f docker-compose.observability.yml up -d
```

Prometheus is available at http://localhost:9090.

## Suggested alerts

- Readiness failing for more than 5 minutes.
- Agent planner error rate above 10% over 15 minutes.
- Pending approvals older than 30 minutes.
- Increase in `5xx` responses above 1% over 10 minutes.
- Approval rejection spike, which may indicate planner or policy quality issues.
