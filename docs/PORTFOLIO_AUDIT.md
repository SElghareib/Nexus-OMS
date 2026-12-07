# Nexus OMS — Senior Portfolio Readiness Audit

Repository reviewed: `SElghareib/Nexus-OMS` (`main`, commit `0bbff1f`)

## Executive assessment

Nexus OMS has a compelling product thesis: an order-management platform with an explainable AI agent, risk-tiered tools, approval gates, and execution-flow visualization. That is a strong portfolio differentiator.

However, in its current state it is **not ready to present as a senior-built production project**. The repository does not build as checked in, cannot run as a self-contained demo, has no automated tests or CI, and the safety/approval story is incomplete. The documentation also claims architecture that does not exist in the code.

The right goal is not to add Kubernetes, gRPC, and more microservices for appearance. The right goal is to make the existing product **correct, runnable, observable, safe, testable, and easy to explain**.

### Readiness score

| Area | Score | Assessment |
|---|---:|---|
| Product idea | 8/10 | Clear, differentiated, demo-friendly |
| Backend fundamentals | 4/10 | Useful structure, but major correctness and security gaps |
| Frontend | 3/10 | Good page skeleton, but build-breaking missing modules |
| Testing | 0/10 | No tests found |
| DevOps/reproducibility | 2/10 | Compose exists, but setup is not reliable |
| Security | 1/10 | Auth utilities exist but are not applied |
| Documentation | 2/10 | README is aspirational and inaccurate |
| Portfolio presentation | 3/10 | No live demo, screenshots, walkthrough, or evidence |
| **Overall** | **3/10** | Promising prototype, not yet a senior portfolio project |

---

## P0 — Must fix before anyone clones or reviews it

### 1. Make the repository build reproducibly

**Observed problems**

- Frontend imports `@/lib/api` and `@/lib/utils`, but those files do not exist. A production build fails on unresolved modules.
- `@xyflow/react` is declared as `^11.10.1`; that version could not be resolved during the audit. Pin a valid, tested version.
- No `package-lock.json` exists, so frontend installs are not deterministic.
- `Makefile init` copies `.env.example`, but `.env.example` does not exist.
- The README describes `services/`, `shared/`, `deployments/`, and `docs/` directories that are not in the repository.

**Required work**

- Add `frontend/src/lib/api.ts`, `frontend/src/lib/utils.ts`, and any additional shared UI modules.
- Choose and pin compatible dependency versions; commit the lockfile.
- Add `.env.example` with safe placeholders and document every variable.
- Ensure `npm ci && npm run build` succeeds from a clean checkout.
- Ensure backend lint/typecheck/test commands succeed from a clean checkout.
- Replace README claims with the actual architecture, or implement the claimed architecture. Do not claim services that are absent.

**Done when:** a new machine can follow the README and reach a working dashboard in under ten minutes.

### 2. Fix local runtime configuration

**Observed problems**

- `docker-compose.yml` sets `DATABASE_URL` to `postgresql://...`.
- The app uses SQLAlchemy `create_async_engine`, which requires an async driver URL such as `postgresql+asyncpg://...`.
- Agent Core is referenced throughout the project but is neither included nor mocked. The system cannot demonstrate its core feature by itself.
- Frontend configuration expects `NEXT_PUBLIC_API_URL`, but the missing API client means the intended behavior is unknown.
- Frontend Docker image runs `npm run dev`, not a production server.

**Required work**

- Correct the Compose database URL to `postgresql+asyncpg://...`.
- Include either the real Agent Core service or a deterministic local mock that returns valid plans.
- Make the mock a first-class demo mode, not a hidden fallback.
- Use a production frontend command/image if deployment is part of the portfolio.
- Add a single `make demo` or `make up` path that starts everything and seeds useful data.

**Done when:** `make demo` starts the complete system without a separately running, undocumented service.

### 3. Add a minimal automated test suite

No backend or frontend tests were found.

**Minimum credible coverage**

- API: create/list/get/update order; validation; not-found behavior.
- Domain: allowed and forbidden order transitions; discount calculations; refund bounds.
- Agent: unknown tool; failed step; approval-required pause; successful execution.
- Security: unauthenticated request rejected; invalid JWT rejected; tenant/role boundary enforced.
- Frontend: API client; dashboard rendering; agent flow rendering; error/empty states.

**Done when:** CI runs backend tests, frontend tests, linting, typechecking, and a production build on every pull request.

---

## P1 — Make the backend credible to senior reviewers

### 4. Enforce authentication and authorization

`security.py` defines JWT helpers, but no route depends on them. Orders, agent execution, audit traces, and flows are effectively public.

**Required work**

- Add login/token issuance or a clearly documented demo authentication mode.
- Protect every API route.
- Define roles such as `viewer`, `operator`, and `approver`.
- Enforce tenant/organization scoping if multi-tenancy is part of the product.
- Ensure only authorized users can approve high-risk actions.
- Remove default secrets and fail startup when production secrets are missing.
- Return generic authentication errors; do not expose internal exception strings.

**Interview question this answers:** “How did you prevent an agent or user from performing unauthorized writes?”

### 5. Complete the approval workflow

The flow engine pauses on high-risk tools and returns pending actions, but there is no approve/reject endpoint and no resume mechanism. `require_approval` from the request is not used.

**Required work**

- Persist pending actions as first-class records with task, step, tool, parameters, requester, status, and expiry.
- Add approve/reject endpoints.
- Add a resume operation that executes only the approved action and continues the plan safely.
- Make approval idempotent and concurrency-safe.
- Record approver identity, timestamp, reason, and before/after state.
- Define behavior when a plan contains multiple pending approvals or later steps depend on them.

**Done when:** a reviewer can run a refund task, reject it, then run it again, approve it, and inspect a complete immutable audit trail.

### 6. Implement a real order state machine

The enum exists, but transitions are not enforced. The API can move an order directly from any state to almost any other state.

**Required work**

- Define an explicit transition table.
- Reject illegal transitions with domain-specific errors.
- Centralize transition logic instead of duplicating it in routes and tools.
- Define terminal states and rules for cancellation/refund.
- Keep `status` and `is_stuck` consistent.
- Add transition tests and record state-change events.

**Example policy to decide and document**

- `pending → processing | cancelled`
- `processing → shipped | stuck | cancelled`
- `stuck → processing | cancelled`
- `shipped → delivered`
- `delivered → refunded`
- `cancelled → refunded` only if payment was captured
- `refunded` and `delivered` restrictions must be explicit

### 7. Correct money, inventory, and order-item handling

**Observed problems**

- Monetary values use `Float`, which is inappropriate for currency.
- Clients can submit item prices; the server does not verify that products exist or that prices match the catalog.
- Order creation does not reserve or decrement inventory.
- Updating `discount_percent` through the REST API does not recalculate `total_amount`.
- Refund amounts are not validated against the order total and can be negative or excessive.
- Order items are stored as JSON, making reporting and inventory integrity harder.

**Required work**

- Use `NUMERIC(12, 2)` and `Decimal`, or store integer minor units.
- Treat the database/catalog as the source of truth for prices.
- Snapshot product name, SKU, unit price, and quantity at purchase time.
- Normalize order items into an `order_items` table.
- Make order creation and inventory reservation transactional.
- Recalculate totals server-side using one shared pricing service.
- Validate refund amount and cumulative refunds.
- Add idempotency keys for order creation and agent writes.

### 8. Harden API behavior

**Required work**

- Bound pagination (`limit`) and validate non-negative `skip`.
- Add deterministic sorting.
- Add database constraints and unique indexes where appropriate.
- Handle SQLAlchemy integrity errors as clean 4xx responses.
- Avoid committing in both the dependency and route; choose one transaction boundary.
- Add request IDs and structured error responses.
- Move `/flow/recent` before `/flow/{task_id}`; the current route order can shadow it.
- Consolidate duplicate flow endpoints or clearly justify both.
- Remove the duplicate SQLAlchemy `Base` definitions in `db/base.py` and `db/session.py`.

### 9. Make agent execution production-safe

**Required work**

- Validate tool arguments using typed schemas, not raw `**parameters`.
- Treat the agent as untrusted: allowlist tools, validate permissions server-side, and never trust a model-declared permission level.
- Define execution timeout, cancellation, retries, and backoff.
- Persist step state as it changes so a crash does not erase progress.
- Add idempotency to tools.
- Prevent indirect prompt injection from order notes, customer data, and tool output.
- Redact secrets and sensitive customer data from traces.
- Define a maximum plan length and tool-call budget.
- Separate deterministic business rules from model-generated planning.

**Senior-level message:** the model proposes; the policy layer decides; the tool layer executes.

---

## P2 — Operational maturity and proof of engineering judgment

### 10. Add real database migrations

Alembic is listed and configured, but no migration environment or versions exist. `create_all` runs at startup, which is not a production migration strategy.

**Required work**

- Add Alembic `env.py` and initial migration.
- Run migrations as an explicit deployment step.
- Test upgrade and downgrade paths.
- Seed data separately from schema creation.
- Document backup/restore and migration rollback.

### 11. Add CI/CD and quality gates

**Required CI jobs**

- Backend format/lint (`ruff` or `black` + `isort`).
- Backend typecheck (`mypy` or `pyright`).
- Backend tests with PostgreSQL integration tests.
- Frontend lint, typecheck, tests, and production build.
- Docker image build.
- Secret scanning and dependency scanning.
- Coverage report with a meaningful threshold for critical modules.

**Required branch protections**

- Pull request required.
- CI must pass.
- At least one review for protected changes.
- No direct pushes to `main`.

### 12. Add observability and operational health

**Required work**

- Structured JSON logs with correlation/task IDs.
- Readiness checks for PostgreSQL and required dependencies.
- Liveness checks that do not depend on external services.
- Metrics for API latency, error rate, agent success/failure, approval backlog, and stuck-order age.
- Traces spanning API → agent planner → flow engine → tools → database.
- A minimal Grafana/Prometheus stack or documented hosted equivalent.
- Alert thresholds and an incident/runbook section.

### 13. Improve security posture

**Required work**

- Threat model for agent tool use.
- Rate limiting for login, order creation, and agent execution.
- Input size limits and output sanitization.
- Secure headers and HTTPS deployment.
- Secret management; no credentials in logs.
- Audit-log retention and tamper-resistance policy.
- Dependency update automation.
- Document handling of PII and customer addresses.

### 14. Make deployment intentional

Do not add Kubernetes just to list it on a résumé. A well-explained single-host or managed deployment is more senior than an unused manifest.

Choose one:

- Docker Compose demo + managed database for portfolio use; or
- A small cloud deployment with IaC, health checks, backups, and logs.

Document availability goals, scaling limits, cost, backup policy, and failure modes.

---

## P3 — Turn the UI into a convincing product demo

### 15. Replace prototype UI behaviors

**Required work**

- Remove the hard-coded `92` agent success rate. Calculate it from traces or remove it.
- Add loading skeletons, empty states, and actionable error messages.
- Replace `alert()` with inline errors/toasts.
- Use client-side navigation instead of `window.location.href`.
- Add order detail, customer, and product views.
- Add filtering, sorting, and pagination backed by the API.
- Add an approvals inbox for high-risk actions.
- Add recent agent tasks and a reusable “run task” experience.
- Add keyboard and screen-reader support.
- Make the data tables usable on mobile.

### 16. Build a repeatable demo scenario

Create a seeded story that demonstrates the entire value proposition:

1. Dashboard shows a stuck order with an address or payment issue.
2. Operator asks the agent to investigate.
3. Agent calls read-only tools and displays the reasoning graph.
4. Agent proposes a high-risk action.
5. Operator rejects it; audit trail records the rejection.
6. Operator asks for a safer alternative.
7. Agent performs an approved low-risk action.
8. Order is resolved and metrics update.

Record a short GIF/video and add it to the README.

---

## Documentation that a senior project needs

| Document | Purpose |
|---|---|
| `README.md` | What it is, why it matters, screenshots, quickstart, demo credentials |
| `docs/ARCHITECTURE.md` | Components, request flow, trust boundaries, data flow |
| `docs/DECISIONS/` | ADRs for modular monolith, agent policy layer, database, approvals |
| `docs/API.md` | Authentication, endpoints, errors, pagination, examples |
| `docs/DATA_MODEL.md` | Entities, invariants, state machine, monetary policy |
| `docs/AGENT_SAFETY.md` | Tool permissions, approvals, prompt-injection controls, audit |
| `docs/TESTING.md` | Test strategy, fixtures, integration tests, coverage |
| `docs/RUNBOOK.md` | Startup, migrations, seeding, logs, common failures |
| `docs/DEPLOYMENT.md` | Environments, configuration, secrets, rollback |
| `docs/SECURITY.md` | Threat model, reporting, data handling |
| `CONTRIBUTING.md` | Local setup, conventions, PR process |
| `CHANGELOG.md` | Notable changes and release history |
| `LICENSE` | Actual license file; README currently claims MIT without one |

The README should answer in 30 seconds:

1. What problem does this solve?
2. What is technically hard about it?
3. What did you personally build?
4. Why is it safe to let an agent touch order data?
5. How do I run and evaluate it?

---

## Recommended implementation order

### Phase 1 — Repair credibility (1–2 focused days)

- Fix frontend build and lock dependencies.
- Add `.env.example`.
- Correct database URL.
- Add local Agent Core mock.
- Make `make demo` work.
- Rewrite README to match reality.
- Add GitHub Actions build/test workflow.

### Phase 2 — Protect the core workflow (3–5 days)

- Add auth and roles.
- Complete approval persistence/resume.
- Implement state machine.
- Fix pricing, refunds, and numeric types.
- Add API validation and transaction boundaries.
- Add backend integration tests.

### Phase 3 — Prove production thinking (3–5 days)

- Add migrations.
- Add structured logs, request IDs, readiness checks, and metrics.
- Add frontend tests and accessible UI states.
- Add architecture, ADR, security, API, and runbook docs.
- Deploy a live demo.

### Phase 4 — Portfolio packaging (1–2 days)

- Record demo walkthrough.
- Add screenshots and architecture diagram.
- Publish live URL.
- Write a concise case study with tradeoffs and results.
- Prepare interview answers using evidence from tests, traces, and metrics.

---

## Questions the finished project should let you answer confidently

### Architecture

- Why is this a modular monolith rather than the microservices claimed in the current README?
- What would make you split the agent planner into a separate service?
- Where are the trust boundaries between user input, model output, policy checks, tools, and database?
- Why did you choose PostgreSQL and what are its scaling limits here?

### Correctness

- How do you prevent illegal order transitions?
- How do you prevent double refunds and duplicate order creation?
- How do database transactions protect inventory and order totals?
- What happens if the process crashes after a tool mutates data but before the trace is saved?

### Agent safety

- Why can’t the agent approve its own high-risk action?
- How do you handle prompt injection in order notes or customer-provided text?
- How do you validate model-generated tool arguments?
- What is your maximum execution budget and timeout?
- How do you replay or audit exactly what happened?

### Testing

- Which tests give you the most confidence, and why?
- How do you test PostgreSQL behavior without mocking away the important parts?
- How did you test concurrency and idempotency?
- What is not covered by tests yet?

### Operations

- How do you know the system is healthy?
- What metrics would alert you that agents are failing?
- How do you roll back a migration?
- How do you recover from partial agent execution?
- What breaks first at 10× load?

### Product judgment

- Why is an agent better than a rules engine for this workflow?
- Which decisions should remain deterministic?
- How do you measure whether the agent actually saves time?
- How do you prevent automation from making customer experience worse?

---

## Bottom line

The project does not need more surface area. It needs **closure**.

A smaller system that builds, runs, protects high-risk actions, enforces domain invariants, has tests, and explains its tradeoffs will impress senior reviewers far more than a larger system with broken setup and aspirational documentation.

The strongest portfolio version of Nexus OMS is:

> A runnable modular-monolith OMS with a policy-controlled agent, persistent human-in-the-loop approvals, immutable audit traces, transactional domain logic, and a polished demo that proves the entire workflow end to end.
