# Deployment guide

Nexus OMS is delivered as a containerized static frontend, FastAPI backend, deterministic planner, and PostgreSQL database. Caddy is included as an optional HTTPS edge.

## Recommended target

- One Linux VM with Docker Engine and the Compose plugin.
- Managed PostgreSQL is optional; the bundled PostgreSQL 15 service is suitable for a portfolio demo.
- A DNS name pointing to the VM for automatic HTTPS.
- At least 2 GB RAM and 20 GB disk for the demo stack.

## 1. Provision and configure

Copy `.env.example` to `.env`, then replace every default:

```bash
cp .env.example .env
chmod 600 .env
```

Required production values:

```dotenv
POSTGRES_USER=nexus_user
POSTGRES_PASSWORD=<long-random-password>
POSTGRES_DB=nexus_oms
SECRET_KEY=<long-random-secret>
COOKIE_SECURE=true
DEBUG=false
LOG_LEVEL=INFO
BIND_ADDRESS=127.0.0.1
DEMO_ADMIN_PASSWORD=<strong-demo-password>
DEMO_OPERATOR_PASSWORD=<strong-demo-password>
DEMO_VIEWER_PASSWORD=<strong-demo-password>
```

`BIND_ADDRESS=127.0.0.1` keeps database, planner, backend, and frontend ports private to the host. The edge container reaches them over the Compose network.

Replace `nexus.example.com` and `admin@example.com` in `deploy/Caddyfile`.

## 2. Start the stack

```bash
docker compose pull
docker compose up -d --build
docker compose --profile edge up -d
docker compose ps
```

The backend runs `alembic upgrade head` before Uvicorn. Apply the demo seed once:

```bash
docker compose exec nexus-backend python -m app.db.seed
```

The seed prints the deterministic stuck order used by the walkthrough.

## 3. Verify

```bash
curl --fail https://nexus.example.com/health/live
curl --fail https://nexus.example.com/health/ready
```

Expected:

- `/health/live` → `200` and process status.
- `/health/ready` → `200` only when database and Agent Core are reachable.
- `/login` loads over HTTPS.
- Login works with the configured seeded users.
- A high-risk agent action pauses for approval and appears in the inbox.

Metrics are intentionally not exposed by Caddy. Access them through an SSH tunnel when needed:

```bash
ssh -L 8001:127.0.0.1:8001 user@server
curl http://127.0.0.1:8001/metrics
```

## 4. Database migration and backup

Migrations are versioned in `backend/alembic/versions`.

```bash
docker compose exec nexus-backend alembic upgrade head
docker compose exec nexus-backend alembic current
```

Create a backup:

```bash
docker compose exec -T nexus-db pg_dump -U nexus_user nexus_oms > nexus-backup.sql
```

Restore into a clean database volume only after verifying the target environment.

## 5. CI secrets

Configure repository secrets used by `.github/workflows/ci.yml`:

- `CODECOV_TOKEN` only if Codecov upload is enabled.
- No cloud credentials are required for the default PostgreSQL service job.

If adding deployment automation, use short-lived OIDC credentials from the hosting provider. Do not store production passwords or signing secrets in the repository.

## 6. Go-live checklist

- [ ] Replace all default passwords and `SECRET_KEY`.
- [ ] Set `COOKIE_SECURE=true` and `DEBUG=false`.
- [ ] Point DNS to the VM and verify automatic HTTPS.
- [ ] Confirm `/health/ready` returns 200.
- [ ] Run the demo walkthrough against the deployed URL.
- [ ] Verify viewer, operator, and admin authorization.
- [ ] Verify approval rejection performs no write.
- [ ] Confirm logs contain request IDs and no secrets.
- [ ] Configure off-host encrypted backups and a restore drill.
- [ ] Restrict SSH, configure a firewall, and enable unattended security updates.
- [ ] Remove seeded demo data if the environment is no longer a demo.

## Current delivery status

The repository is deployment-ready, but this delivery does not claim a public URL. A domain and hosting target must be provisioned before publishing. The interactive case study is available at `/case-study` when the application is running.
