# Demo walkthrough

A repeatable, 90-second tour of the product thesis: an agent investigates an operational exception, proposes a high-risk action, and waits for an administrator.

## 1. Start a clean demo environment

```bash
make clean
make demo
```

`make demo` starts PostgreSQL, Agent Core, the API, and the frontend, applies migrations, and seeds a deterministic dataset. Order **#12** is deliberately stuck with the reason **“Address verification required.”**

If the stack is already running against an older seed, reset it once:

```bash
make clean
make demo
```

Open http://localhost:3000.

## 2. Sign in as the operator

- **Email:** `operator@nexus.dev`
- **Password:** `NexusOperator123!`

The command center shows server-calculated totals, the exception queue, recent orders, and Agent Core connectivity.



## 3. Create an order (optional)

The order queue also supports manual order entry for administrators and operators.

1. Open **Orders** and choose **New order**.
2. Select a customer, add one or more in-stock products, and set quantities.
3. Review the estimate and submit the order.
4. The API calculates line prices from the product catalog, checks stock under database locks, reserves inventory, and records the order as **Pending**.
5. The new order appears at the top of the queue.

The estimate is only a preview. The server remains authoritative for price, discount calculation, and inventory availability. A stock conflict is returned to the form rather than silently creating an incomplete order.

## 4. Investigate order #12

1. Open **Orders**.
2. Select the stuck order **#12**, or use its **Investigate** action.
3. Run the pre-filled investigation prompt.
4. The execution trace shows the `get_order` read step and its result.

## 5. Propose a cancellation

1. Return to the order workbench.
2. Choose **Try a cancellation** or ask the agent to cancel order #12.
3. The agent plans `get_order` followed by `cancel_order`.
4. Nexus OMS executes the read, then **stops before the write**.
5. The trace displays **Waiting Approval** and links to the approval inbox.

## 6. Decide as the administrator

Sign out and sign in as:

- **Email:** `admin@nexus.dev`
- **Password:** `NexusAdmin123!`

Open **Approvals**. The pending item contains the exact tool, order ID, requester, and parameters. Add a reason such as `Verified with customer`, then choose:

- **Approve and resume:** the stored action executes exactly once, inventory is released, and the trace and decision history update.
- **Reject:** no domain write occurs; the rejection and reason remain auditable.

## 7. Show the evidence

- **Agent Flow:** every step, result, approval pause, and final state.
- **Approvals:** requester, administrator, reason, and decision timestamp.
- **Recent orders:** updated lifecycle state.
- **Viewer role:** sign in as `viewer@nexus.dev` / `NexusViewer123!` to demonstrate read-only navigation and hidden write controls.

## Interview sound bite

> The interesting part is not that the model can call a cancellation tool. It is that the application treats the model output as untrusted input, authorizes the exact stored action, enforces domain invariants transactionally, and requires a human decision before high-risk writes.
