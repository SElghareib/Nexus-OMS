# ADR 0002 — The planner proposes; application policy decides

**Status:** Accepted

## Context

Model-generated plans are untrusted input. Trusting model-provided tool names, arguments, or permission labels would allow prompt injection or accidental policy bypass.

## Decision

The planner returns typed proposed steps only. Nexus OMS resolves tools from a server-side registry, validates arguments, derives permission levels from registry metadata, and requires persisted human approval for high-risk writes.

## Consequences

- The planner needs no database credentials.
- Permission policy cannot be overridden by prompt content.
- The deterministic demo planner and a future LLM planner share the same safety boundary.
- Tool argument schemas and policy tests become security-critical code.
