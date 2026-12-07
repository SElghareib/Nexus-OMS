# Order Domain Rules

## Money

- Catalog prices and order totals use `NUMERIC(12, 2)` and Python `Decimal`.
- Clients never provide authoritative prices.
- Order lines snapshot product name, SKU, unit price, quantity, and line total.
- Totals are calculated server-side and rounded half-up to cents.
- API responses serialize money as JSON numbers for frontend compatibility.

## Inventory

- Order creation locks product rows, validates stock, decrements inventory, and writes order lines in one transaction.
- Duplicate product lines are consolidated before stock validation.
- Cancellation restores reserved inventory exactly once.
- Shipped and delivered goods are not automatically restocked by a refund; physical return handling is a separate workflow.
- `inventory_reserved` distinguishes active reservations from consumed or released stock.

## State machine

| From | Allowed next states |
|---|---|
| `pending` | `processing`, `cancelled`, `stuck` |
| `processing` | `shipped`, `cancelled`, `stuck` |
| `stuck` | `processing`, `cancelled` |
| `shipped` | `delivered` |
| `delivered` | `refunded` |
| `cancelled` | `refunded` |
| `refunded` | terminal |

The generic agent status tool cannot perform cancellation, stuck, or refund transitions. Those operations require dedicated tools and, where applicable, human approval. This prevents an agent from bypassing the approval policy by calling a lower-risk tool with a high-risk target state.

## Refunds

- Only delivered, cancelled, or already-refunded orders can be refunded.
- Refund amount must be positive and cannot exceed the remaining refundable balance.
- Partial refunds accumulate in `refunded_amount`.
- Refunds do not silently restock inventory.

## Idempotency

- `POST /orders` accepts an `idempotency_key`.
- Repeating the same key and canonical request returns the original order.
- Reusing the key with a different request returns `409 Conflict`.
- A request hash detects accidental or malicious key reuse.

## Deletion

Hard deletion is restricted to cancelled orders whose inventory has already been released. Financial and fulfilled orders are retained.
