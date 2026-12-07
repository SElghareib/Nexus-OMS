# Delivery Sprints

## Sprint 1 — Repair credibility

**Objective:** a clean checkout builds, starts, and demonstrates the core agent flow.

- [x] Fix frontend dependency resolution
- [x] Add missing API client and utilities
- [x] Add lockfile
- [x] Fix Next.js production prerendering
- [x] Correct async PostgreSQL URL
- [x] Add deterministic local Agent Core
- [x] Add environment template
- [x] Add production frontend Docker image
- [x] Add CI skeleton
- [x] Align README with actual architecture

**Acceptance gate:** `npm ci`, typecheck, lint, and production build pass; Compose configuration is valid; backend and planner pass syntax validation.

## Sprint 2 — Identity and approvals

- [x] JWT authentication with HttpOnly cookies
- [x] Seeded admin, operator, and viewer users
- [x] Role-based authorization on business endpoints
- [x] Persistent pending approvals
- [x] Approve/reject/resume endpoints and UI
- [x] Approval audit history and approver attribution
- [x] Integration tests for authentication, approval, and rejection

**Acceptance gate:** unauthenticated requests are rejected, viewers cannot run agents, high-risk plans pause, admin approval resumes and executes exactly once, rejection performs no write, and audit records identify the approver.

## Sprint 3 — Domain integrity

- [x] Explicit order state machine
- [x] Decimal money handling and server-authoritative pricing
- [x] Normalized order lines with immutable price snapshots
- [x] Transactional inventory reservation and cancellation release
- [x] Bounded cumulative refunds
- [x] Idempotency keys and request-hash conflict detection
- [x] Alembic baseline migration and migration-first startup
- [x] Domain integration tests
- [x] Agent policy test preventing approval bypass

**Acceptance gate:** catalog prices determine totals, stock cannot go negative, cancellation restores stock once, illegal transitions fail, refunds cannot exceed the remaining balance, idempotent retries do not duplicate orders, and migrations create the complete schema from an empty database.

## Sprint 4 — Confidence and operations

- [x] Expanded domain, API, security, and agent integration tests
- [x] PostgreSQL 15 migration, seed, and smoke validation in CI
- [x] Structured JSON logs with request/task correlation
- [x] Liveness and readiness probes
- [x] Prometheus metrics and optional local monitoring stack
- [x] CodeQL and Dependabot configuration
- [x] Architecture document and ADRs
- [x] Testing, observability, security, and operations documentation

**Acceptance gate:** CI validates the schema and seed against PostgreSQL, tests cover the critical security/domain paths, readiness reflects dependencies, logs correlate requests and tasks, metrics expose system behavior, and operators have documented recovery procedures.

## Sprint 5 — Portfolio delivery

- [x] Responsive command center, order workbench, trace cards, and approval inbox
- [x] Server-calculated dashboard statistics endpoint
- [x] Deterministic seed with a scripted stuck-order workflow
- [x] Playwright tests for login, investigation, approval, viewer restrictions, mobile layout, and case study
- [x] Generated desktop and mobile screenshots
- [x] Architecture visual and interactive `/case-study` page
- [x] Written case study and 90-second demo guide
- [x] Caddy HTTPS edge and deployment/go-live documentation
- [ ] Provision a public domain and live URL (requires a hosting target)

**Acceptance gate:** frontend typecheck, lint, production build, backend tests, migration/seed smoke validation, and browser workflow tests pass; portfolio evidence is committed; deployment prerequisites are documented. **Met.** Public hosting is the only remaining external provisioning step.
