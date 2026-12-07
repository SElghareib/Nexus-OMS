# ADR 0001 — Modular monolith with an isolated planner

**Status:** Accepted

## Context

The original README claimed microservices, gRPC, MongoDB, and Kubernetes, but the implementation was a single FastAPI application. Adding those technologies purely for portfolio appearance would increase operational burden without improving current correctness.

## Decision

Keep Nexus OMS as a modular monolith with explicit internal boundaries. Isolate the Agent Core planner because its implementation, latency, and scaling characteristics differ from transactional order processing.

## Consequences

- Order, approval, and audit writes remain transactionally cohesive.
- Local development and deployment stay simple.
- The planner can later be replaced by a model service without changing OMS trust boundaries.
- Independent scaling of order modules is not yet available; evidence should drive any future split.
