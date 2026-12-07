# Operations Runbook

## Start the demo

```bash
make up
make seed
```

- Frontend: http://localhost:3000
- API docs: http://localhost:8001/docs
- Liveness: http://localhost:8001/health/live
- Readiness: http://localhost:8001/health/ready
- Metrics: http://localhost:8001/metrics

## Logs

```bash
make logs
```

Logs are JSON. Correlate failures using `request_id` and `task_id`.

## Database migrations

Migrations run automatically before the API starts in Docker. To run manually:

```bash
make migrate
```

Never use `Base.metadata.create_all` as a production migration strategy.

## Seeding

```bash
make seed
```

Seeding is idempotent. It creates demo users if missing and skips order data when customers already exist.

## Reset local demo data

```bash
make clean
make up
make seed
```

`make clean` deletes local Docker volumes and all demo data.

## Readiness is failing

1. Check `docker compose ps`.
2. Confirm PostgreSQL is healthy.
3. Confirm Agent Core is healthy at `http://localhost:8000/health`.
4. Inspect backend logs for connection errors.
5. Run `make migrate` if the API reports missing tables.

## Agent returns 503

The planner is unavailable or timed out.

1. Check Agent Core logs.
2. Confirm `AGENT_CORE_URL` points to the reachable planner.
3. Retry the task; order APIs remain available.

## Approval is stuck

1. Sign in as admin.
2. Open `/approvals`.
3. Inspect the exact tool parameters and execution trace.
4. Approve to resume or reject to terminate.
5. If the process crashed after approval, inspect the trace and audit log before retrying; approval decisions are single-use.

## Rollback

1. Stop new traffic.
2. Revert to the previous application image.
3. Run the matching migration version only if the schema is compatible.
4. Restore from a verified PostgreSQL backup if data recovery is required.
5. Re-run readiness and smoke checks.

## Backup

For managed PostgreSQL, enable automated backups and point-in-time recovery. For local demo data, no backup is required. Production retention and restore testing must be defined before handling real customer information.
