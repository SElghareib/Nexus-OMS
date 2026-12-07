# ADR 0004 — Persistent approval as a resumable execution boundary

**Status:** Accepted

## Context

High-risk agent actions cannot execute immediately. An in-memory pending list would be lost on restart and could not provide a reliable audit trail.

## Decision

Persist each pending action with task ID, step ID, exact tool parameters, requester, status, approver, reason, and timestamps. Lock the approval row during decisions. Approval resumes the plan from the approved step; rejection terminates without calling the tool.

## Consequences

- Decisions survive process restarts.
- Concurrent decisions cannot both execute the same action.
- The audit trail identifies who authorized the write.
- The flow engine must persist enough plan and trace state to resume safely.
