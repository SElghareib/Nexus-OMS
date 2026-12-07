# ADR 0003 — Fixed-precision decimal money

**Status:** Accepted

## Context

Binary floating point is unsuitable for financial totals. The prototype used `Float` for prices and totals and accepted client-provided prices.

## Decision

Use PostgreSQL `NUMERIC(12, 2)` and Python `Decimal`. The server reads authoritative prices from the catalog, snapshots them on order lines, and rounds half-up to cents. API responses serialize decimals as JSON numbers for frontend compatibility.

## Consequences

- Totals are deterministic and auditable.
- Client price tampering has no effect.
- Calculations are slightly more verbose but domain-critical.
- Database migrations are required when changing precision.
