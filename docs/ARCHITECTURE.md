# Architecture

## System context

Nexus OMS is a modular monolith with a replaceable planning service. The design favors explicit trust boundaries and transactional correctness over premature service decomposition.

```mermaid
flowchart LR
    UI[Next.js UI] -->|Same-origin REST| API[FastAPI modular monolith]
    API --> DB[(PostgreSQL)]
    API -->|Plan request| AGENT[Agent Core planner]
    API --> POLICY[Policy and approval layer]
    POLICY --> TOOLS[Registered OMS tools]
    TOOLS --> DB
    PROM[Prometheus] -->|/metrics| API
```

## Modules

- **Identity:** users, bcrypt passwords, JWT cookies, role dependencies.
- **Orders:** customer/product/order aggregates, pricing, inventory, state machine.
- **Agent gateway:** calls the planner and translates responses into typed plans.
- **Flow engine:** executes registered tools, stops for approvals, persists traces.
- **Approvals:** durable human decisions with row-level concurrency control.
- **Audit:** immutable record of requested, approved, rejected, and executed actions.
- **Observability:** JSON logs, request IDs, health probes, Prometheus metrics.

## Agent request sequence

```mermaid
sequenceDiagram
    participant U as Operator
    participant A as FastAPI
    participant P as Planner
    participant F as Flow Engine
    participant D as PostgreSQL
    participant H as Administrator

    U->>A: POST /agent/run
    A->>P: Submit task and context
    P-->>A: Proposed tool plan
    A->>F: Execute with server-side policy
    F->>D: Persist trace and read-only results
    alt High-risk action
        F->>D: Persist pending approval
        F-->>U: Waiting for approval
        H->>A: Approve exact stored action
        A->>F: Resume from approved step
        F->>D: Execute write and audit approver
    else Low-risk action
        F->>D: Execute and persist trace
    end
    F-->>U: Final trace and result
```

## Why not microservices?

The current bottleneck is domain correctness, not independent scaling. A modular monolith keeps order transactions, authorization, and approval state atomic while preserving clear module boundaries. The planner is already isolated because it is the one component likely to change or scale independently.

## Data integrity

- PostgreSQL is the system of record.
- Monetary values use fixed-precision decimals.
- Inventory and order writes share a transaction.
- Order status follows an explicit transition table.
- Idempotency keys protect retried order creation.
- Approval rows are locked during decisions to prevent double execution.

## Failure model

- Planner unavailable: agent execution returns `503`; order APIs remain usable.
- Database unavailable: readiness fails; no schema mutation occurs at startup.
- Process crash during a plan: persisted trace and approval state remain inspectable; approved writes are idempotent at the approval boundary.
- Rejected approval: no tool write occurs.
