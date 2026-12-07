# Testing Strategy

## Test layers

### Domain tests

`backend/tests/test_order_domain.py` verifies:

- catalog-authoritative pricing;
- inventory reservation and release;
- idempotency replay and conflict detection;
- legal and illegal state transitions;
- bounded cumulative refunds;
- discount recalculation;
- prevention of agent approval bypass.

### API and security tests

`backend/tests/test_auth_approval.py` verifies:

- unauthenticated requests are rejected;
- role restrictions are enforced;
- HttpOnly login sessions work;
- order API pricing and idempotency;
- query validation;
- dashboard statistics aggregation and viewer access;
- liveness and metrics;
- agent requests persist approvals;
- approval resumes and attributes the audit entry;
- rejection performs no write.

### Migration and PostgreSQL smoke tests

CI runs Alembic against PostgreSQL 15, executes the test suite, seeds demo data, and verifies expected table counts and non-negative inventory.

### Frontend checks

CI runs TypeScript, ESLint, a production Next.js build, and Playwright Chromium tests. Browser tests intercept API responses so the workflow can be validated without a running backend stack.

`frontend/e2e/portfolio.spec.ts` verifies:

- login and command-center metrics;
- order investigation and execution-trace navigation;
- administrator approval and decision history;
- viewer read-only controls;
- mobile dashboard layout;
- case-study architecture evidence.

## Commands

```bash
cd backend
pip install -r requirements-dev.txt
pytest -q
ruff check app tests alembic scripts
alembic upgrade head
python -m app.db.seed
python scripts/smoke_postgres.py

cd ../frontend
npm ci
npm run typecheck
npm run lint
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

## Fixtures

Async integration tests use an isolated in-memory SQLite database and override the FastAPI database dependency. PostgreSQL compatibility is proven separately through migration, seed, and smoke execution in CI.

## Coverage priorities

Future coverage should focus on concurrent approval decisions, inventory contention, partial failures, planner timeouts, and real model evaluation rather than increasing line coverage for its own sake.
