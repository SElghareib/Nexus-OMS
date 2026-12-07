# Security Model

## Trust boundaries

1. **User → API:** all business endpoints require a valid session.
2. **API → Agent Core:** the planner receives a task and context, but no database credentials.
3. **Agent Core → Flow Engine:** planner output is untrusted. Tool names and arguments are validated by application policy.
4. **Flow Engine → Tools:** only registered tools can execute. Permission metadata comes from the server-side registry, never from the model.
5. **High-risk tool → Human approval:** refunds, cancellations, and stuck-order interventions require a persisted administrator decision.

## Authentication

- Passwords are hashed with bcrypt.
- Login issues a signed JWT in an HttpOnly, SameSite=Lax cookie.
- API clients may also present the token as a Bearer token.
- The database is the source of truth for user status and role; token role claims are not used for authorization.
- Logout clears the session cookie.

## Authorization

| Role | Read orders/traces | Run agent | Modify orders | Decide approvals |\n|---|---:|---:|---:|---:|\n| Viewer | Yes | No | No | No |\n| Operator | Yes | Yes | Yes | No |\n| Admin | Yes | Yes | Yes | Yes |\n\n## Approval guarantees

- A high-risk action stops plan execution before the write.
- Approval records persist the exact tool name and parameters.
- Approval and rejection are idempotent: a decided record cannot be decided again.
- Database row locks serialize concurrent decisions.
- Approval records capture requester, approver, reason, and timestamps.
- Audit entries capture the approving administrator for the executed write.
- Rejection marks the trace rejected and does not call the tool.

## Demo credentials

Seeded users exist only to make the portfolio demo reproducible. Change `DEMO_*_PASSWORD` values and set `COOKIE_SECURE=true` behind HTTPS before any non-local deployment.

## Automated controls

- CodeQL analyzes Python and JavaScript/TypeScript on pull requests and weekly schedules.
- Dependabot opens dependency update pull requests.
- Structured logs correlate requests and agent tasks without recording request bodies.
- API responses include baseline browser security headers.
- CI validates migrations, domain invariants, and seeded data against PostgreSQL.

## Production follow-up controls

Before handling real customer data, add rate limiting, account lockout, password rotation, session revocation, secret scanning in CI, centralized audit retention, and a full threat-model review.
