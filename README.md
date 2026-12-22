# Nexus OMS

**AI-assisted order operations with human-controlled risk.**

Nexus OMS is a full-stack order management platform that combines transactional order workflows with an explainable agent planner. The agent proposes tool calls; the application—not the model—enforces authentication, tool policy, domain rules, and human approval for high-risk actions.

> Status: Sprint 5 complete. The project now includes a polished responsive product surface, deterministic demo data, Playwright workflow evidence, screenshots, an interactive case study, and production deployment guidance. A public URL is intentionally not claimed until a domain and hosting target are provisioned.

## Product screenshots

### Command center
![Nexus OMS command center](screenshots/Nexsus_Dashboard.png)

### Order management
![Nexus OMS orders](screenshots/Nexsus_Orders.png)

### Executive overview
![Nexus OMS executive overview](screenshots/Nexsus_Exec.png)

### Approval workflow
![Nexus OMS approvals](screenshots/Nexsus_Approvals.png)

### Integrations
![Nexus OMS integrations](screenshots/Nexsus_integrations.png)

## Why this project is interesting

Most agent demos stop at calling an LLM. Nexus OMS focuses on the harder production concerns:

- separating planning from authorization and execution;
- risk-tiered tools with human approval for refunds and cancellations;
- durable execution traces and audit logs;
- transactional order state and inventory rules;
- a visual explanation of every agent step;
- deterministic local planning so the complete system runs without external AI credentials.

## Architecture

Nexus OMS is intentionally a **modular monolith plus a replaceable planner service**.

```text
Next.js UI
    |
    | REST / same-origin proxy
    v
FastAPI application
    |-- Orders / Customers / Products
    |-- Policy-controlled tool registry
    |-- Flow engine and approval state
    |-- Audit logs and execution traces
    |
    +---- Agent Core planner (deterministic local service)
    |
    +---- PostgreSQL
```

The planner returns a proposed plan. It has no database credentials and cannot execute business writes. This keeps the trust boundary explicit and makes the planner replaceable.

## Technology

- **Frontend:** Next.js 14, React 18, TypeScript, Tailwind CSS, XY Flow
- **Backend:** FastAPI, SQLAlchemy 2 async, Pydantic 2
- **Database:** PostgreSQL 15
- **Planner:** isolated FastAPI service with deterministic demo plans
- **Runtime:** Docker Compose

## Quickstart

Requirements: Docker with Compose.

```bash
make demo
```

For a one-command clean start, run `make clean` once, then `make demo`.

Open:

- Frontend: http://localhost:3000
- API docs: http://localhost:8001/docs
- Readiness: http://localhost:8001/health/ready
- Metrics: http://localhost:8001/metrics
- Agent health: http://localhost:8000/health

The backend container runs `alembic upgrade head` before starting the API. The frontend uses a same-origin proxy, so no frontend environment variable is required for the standard Docker setup.

If you created a local database volume during Sprints 1–2, run `make clean` once before `make up`. Sprint 3 introduces the first versioned schema baseline; `make clean` removes only local demo data.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@nexus.dev` | `NexusAdmin123!` |
| Operator | `operator@nexus.dev` | `NexusOperator123!` |
| Viewer | `viewer@nexus.dev` | `NexusViewer123!` |

Passwords are configurable through `DEMO_*_PASSWORD` environment variables. Aegis and Agentic-RAG use these same demo identities and passwords. Never use the demo credentials in production.

## Demo flow

1. Open the dashboard and find seeded stuck order **#12**.
2. Select **Investigate** to open the contextual order workbench.
3. Run the pre-filled investigation task and inspect the execution graph.
4. Choose **Try a cancellation**.
5. The planner proposes `cancel_order`; Nexus OMS executes the read step, stops before the write, and persists an approval.
6. Open **Review pending approval**, sign in as an administrator, and add a decision reason.
7. Approve to resume the exact stored action, or reject to leave the order unchanged.
8. Reopen the trace to inspect the final state and audit attribution.

The full 90-second script is in [`docs/DEMO.md`](docs/DEMO.md).

## Repository layout

```text
agent-core/                 Replaceable planning service (deterministic demo mode)
backend/
  app/
    api/routes/             HTTP endpoints
    core/                   Configuration and security
    db/                     Database setup and seed data
    models/                 SQLAlchemy models
    schemas/                Request/response contracts
    services/               Agent client, flow engine, OMS tools
frontend/
  src/app/                  Next.js routes
  src/lib/                  API client and formatting utilities
  src/types/                Shared frontend contracts
  e2e/                      Playwright browser workflow tests
docs/                       Architecture, case study, demo, and deployment documentation
deploy/                    Prometheus and Caddy configuration
```

## Development

```bash
# Frontend
cd frontend
npm ci
npm run typecheck
npm run lint
npm run build

# Browser workflow tests (mocked API, no backend required)
npx playwright install chromium
npm run test:e2e

# Backend
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8001
```

Copy `.env.example` to `.env` before running services manually.

## Delivery roadmap

- **Sprint 1:** reproducible build, local planner, corrected runtime, CI skeleton.
- **Sprint 2:** JWT authentication, roles, persistent approvals, resume/reject. **Complete.**
- **Sprint 3:** state machine, money correctness, inventory, idempotency, Alembic migrations. **Complete.**
- **Sprint 4:** PostgreSQL CI, observability, security scanning, architecture and operations docs. **Complete.**
- **Sprint 5:** responsive portfolio UI, deterministic demo, browser evidence, case study, and deployment guide. **Complete.** Public hosting requires a provisioned domain and target.

## Operations

Start optional local Prometheus monitoring:

```bash
docker compose -f docker-compose.yml -f docker-compose.observability.yml up -d
```

See `docs/OBSERVABILITY.md`, `docs/RUNBOOK.md`, and `docs/TESTING.md` for metrics, probes, recovery steps, and validation commands.

## Portfolio and deployment

- Interactive product case study: `/case-study`
- Written engineering narrative: [`docs/CASE_STUDY.md`](docs/CASE_STUDY.md)
- Platform service integrations: [`docs/INTEGRATIONS.md`](docs/INTEGRATIONS.md)
- Repeatable demo: [`docs/DEMO.md`](docs/DEMO.md)
- HTTPS, secrets, backups, and go-live checklist: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)

Start the optional Caddy HTTPS edge after replacing the domain in `deploy/Caddyfile`:

```bash
docker compose --profile edge up -d
```

The bundled edge configuration exposes the frontend, API, and health routes while keeping database and metrics ports private. No live URL is included in this source delivery.

## Design principles

1. The model proposes; policy decides; tools execute.
2. High-risk writes require explicit human authorization.
3. Money and inventory changes are transactional and idempotent.
4. Every agent action is explainable and auditable.
5. Prefer justified simplicity over architectural theatre.

## License

MIT
