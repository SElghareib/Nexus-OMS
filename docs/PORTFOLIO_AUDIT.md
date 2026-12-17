# Nexus OMS — Current Portfolio Readiness Review

**Reviewed:** 17 December 2026  
**Repository:** `SElghareib/Nexus-OMS`  
**Baseline:** `main` at `451fbb4abce9acf3d373d1e6e09d9418925c5a07`

> This review supersedes the earlier prototype-era assessment. That assessment described commit `0bbff1f` and should not be used to describe the current repository.

## Executive assessment

Nexus OMS has moved well beyond the early prototype. The current repository contains a runnable-demo path, a modular-monolith backend, a separate deterministic planner component, authentication and role checks, persisted approval workflows, audit/execution traces, domain services, automated tests, CI, and substantial operational and portfolio documentation.

The strongest portfolio story is not “an autonomous AI that safely runs an order business.” It is:

> **An order-management workflow where a planner can propose actions, while application policy, domain rules, and human approval control what actually executes.**

That is a credible engineering problem and a useful demonstration of trust boundaries. Keep the claims aligned with what the repository currently proves.

## What is already present

| Area | Current evidence |
|---|---|
| Product and demo | README quickstart, seeded demo accounts, `make demo`, and a documented investigation/approval scenario |
| Architecture | Modular-monolith documentation and an architecture diagram |
| Human oversight | Persisted approval records, approve/reject paths, workflow resume behavior, and approver audit identity |
| Domain correctness | Order transition, catalog-price, inventory reservation, discount, refund, and idempotency logic |
| Tests | Backend tests covering authentication/roles, approval outcomes, order-domain behavior, and API behavior |
| Frontend | Typecheck, lint, build, and Playwright end-to-end steps in CI |
| Operations and security | Deployment, testing, observability, runbook, security, and API documentation |
| Portfolio assets | Case study, demo script, architecture SVG, and dashboard/approval/agent-flow screenshots |

These artifacts should be maintained and verified, not recreated.

## Verified issues

### P0 — Restore a green backend CI run

The current workflow launches the backend test suite with `pytest -q` from the `backend` working directory. The original pull-request rerun confirmed that the explicit pytest `pythonpath` setting fixed package discovery: Ruff passed and **13 backend tests passed**. The next step then failed because `python scripts/smoke_postgres.py` launches a file path without adding the backend project root to Python's import path. The CI workflow now invokes that check as a module (`python -m scripts.smoke_postgres`), which preserves the backend root on the module search path. The updated workflow still needs a green run before this can be called closed.

The original main-branch failure during test collection was:

```text
ModuleNotFoundError: No module named 'app'
```

The failure occurred while importing the test modules; it is not evidence that the test assertions themselves failed.

The pytest configuration did not explicitly add the backend project root to its import path. This review branch adds:

```toml
pythonpath = ["."]
```

That makes the backend package import path explicit for the console-script invocation used by CI. The change still needs a fresh GitHub Actions run before it can be called fixed.

### P1 — Resolve dependency-update compatibility before merging

The reviewed Dependabot updates exposed two separate concerns:

- The Uvicorn update PR and FastAPI update PR each encountered the earlier backend test-collection import failure.
- The FastAPI update also conflicted with the pinned Pydantic 2.5.3 version.

This review branch aligns FastAPI 0.167.0, Pydantic 2.14.4, and Uvicorn 0.56.0 together. The updated full CI run passed for backend, frontend, and agent-core, and CodeQL passed. Keep the dependency changes grouped; do not reintroduce one package update without checking its peer constraints.

### P1 — Verify the demo from a clean environment

The repository documents a Docker Compose demo path, but documentation is not the same as a successful clean-machine run. Verify the full setup from a fresh checkout, including database initialization, seeding, login, agent task creation, approval, resume/rejection, and audit inspection.

### P2 — Close the remaining evidence gaps

The existing test and operations documentation identifies areas that still deserve targeted validation:

- Concurrent approval decisions and duplicate submissions.
- Inventory contention and partial failures.
- Planner timeouts and interrupted execution.
- Recovery behavior after a write succeeds but trace persistence fails.
- Real-model planning/evaluation, if a model-backed planner is later introduced.

Add tests and report measured results before making stronger reliability claims.

## Product and portfolio positioning

### Claims to make

- The application separates planning from policy enforcement and tool execution.
- High-risk actions are gated by persisted human approval.
- The workflow records execution and approval history.
- Domain operations have explicit validation and tests.
- The repository includes a repeatable local demo and architecture documentation.

### Claims to avoid unless separately demonstrated

- Do not describe the default planner as a production LLM integration. The current demo planner is deterministic.
- Do not imply that a public production deployment exists; no public deployment URL is currently documented.
- Do not call the audit trail immutable or tamper-proof without a demonstrated storage and retention control that supports that claim.
- Do not imply that the documented test suite proves production-scale concurrency or failure recovery.

## Recommended order of work

1. Merge the pytest import-path correction only after the PR's CI run is green.
2. Resolve the FastAPI/Pydantic dependency constraints as a coordinated upgrade.
3. Run the full Docker Compose demo from a clean checkout and capture fresh evidence.
4. Add concurrency and partial-failure tests for approvals and inventory.
5. Record a short demo using the existing scenario and screenshots; update them only where the UI has changed.
6. Consider hosting only after local reproducibility and operational behavior are verified.

## Review conclusion

Nexus OMS is already a substantial portfolio project. Its immediate weakness is not missing documentation or missing features; it is the lack of a currently green backend CI result and a clean-environment demo verification. Fix those proof gaps before adding more infrastructure or expanding the feature set.
