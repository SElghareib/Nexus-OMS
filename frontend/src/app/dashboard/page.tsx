'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Plus, Search, Send, ShieldCheck, X } from 'lucide-react';

import { RequireAuth } from '@/components/require-auth';
import { CreateOrderForm } from '@/components/create-order-form';
import { useAuth } from '@/components/providers';
import { agentApi, ordersApi } from '@/lib/api';
import { formatCurrency, getStatusColor, titleCase } from '@/lib/utils';
import type { Order } from '@/types';

type Filter = 'all' | 'stuck' | 'active';

function approvalPathFor(order: Order): string {
  if (['pending', 'processing', 'stuck'].includes(order.status)) {
    return 'Cancellation may require administrator approval';
  }
  if (['delivered', 'cancelled', 'refunded'].includes(order.status)) {
    return order.refunded_amount < order.total_amount
      ? 'Refund may require administrator approval'
      : 'No refundable balance remains';
  }
  if (order.status === 'shipped') return 'Refund can be considered after delivery';
  return 'No further refund or cancellation action available';
}

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const selectedOrderId = searchParams.get('order');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningTask, setRunningTask] = useState(false);
  const [taskInput, setTaskInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    async function loadOrders() {
      setLoading(true);
      setError(null);
      try {
        const data = await ordersApi.list(undefined, 0, 100);
        setOrders(data);
        if (selectedOrderId) {
          const order = data.find((item) => item.id === Number(selectedOrderId));
          if (order?.is_stuck) {
            setTaskInput(`Investigate stuck order #${order.id}. Reason: ${order.stuck_reason}. Check the order details and recommend the safest next action.`);
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load orders');
      } finally {
        setLoading(false);
      }
    }
    void loadOrders();
  }, [selectedOrderId]);

  const selectedOrder = orders.find((order) => order.id === Number(selectedOrderId));
  const stuckOrders = orders.filter((order) => order.is_stuck);
  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (filter === 'stuck' && !order.is_stuck) return false;
      if (filter === 'active' && !['pending', 'processing', 'stuck'].includes(order.status)) return false;
      if (!term) return true;
      return `#${order.id} customer #${order.customer_id} ${order.status} ${order.stuck_reason ?? ''}`.toLowerCase().includes(term);
    });
  }, [orders, filter, search]);

  async function handleRunAgent() {
    if (!taskInput.trim() || !selectedOrder) return;
    setRunningTask(true);
    setError(null);
    try {
      const result = await agentApi.runTask(taskInput, selectedOrder.id);
      router.push(`/agent-flow?task=${result.task_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run agent task');
    } finally {
      setRunningTask(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-700">OPERATIONS / ORDERS</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Order queue</h1>
          <p className="mt-2 text-sm text-slate-500">Review exceptions, verify order state, and launch a documented investigation.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-2">
            {(['all', 'stuck', 'active'] as Filter[]).map((item) => (
              <button key={item} onClick={() => setFilter(item)} className={`rounded-xl px-4 py-2 text-sm font-medium capitalize transition ${filter === item ? 'bg-slate-950 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>{item}</button>
            ))}
          </div>
          {user?.role !== 'viewer' && (
            <button
              type="button"
              onClick={() => { setNotice(null); setCreateOpen((open) => !open); }}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-cyan-600"
            >
              <Plus size={16} /> New order
            </button>
          )}
        </div>
      </div>

      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</div>}
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      {createOpen && (
        <CreateOrderForm
          onCancel={() => setCreateOpen(false)}
          onCreated={(createdOrder) => {
            setOrders((current) => [createdOrder, ...current.filter((order) => order.id !== createdOrder.id)]);
            setFilter('all');
            setSearch('');
            setCreateOpen(false);
            setNotice(`Order #${createdOrder.id} was created. Inventory has been reserved.`);
            router.replace('/dashboard');
          }}
        />
      )}

      {selectedOrder && (
        <section className="overflow-hidden rounded-2xl border border-cyan-200 bg-white shadow-lg shadow-cyan-950/5">
          <div className="flex flex-col gap-4 bg-slate-950 px-6 py-5 text-white sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Investigation workbench</p>
              <h2 className="mt-1 text-xl font-semibold">Order #{selectedOrder.id}</h2>
              <p className="mt-1 text-sm text-slate-300">{selectedOrder.stuck_reason ?? 'No exception reason recorded'}</p>
            </div>
            <button onClick={() => { setTaskInput(''); router.push('/dashboard'); }} className="inline-flex items-center gap-2 self-start rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 hover:bg-white/10"><X size={14} /> Close</button>
          </div>
          <div className="grid gap-6 p-6 lg:grid-cols-[1fr_0.65fr]">
            <div>
              <label htmlFor="task" className="text-sm font-medium text-slate-800">Investigation brief</label>
              <textarea id="task" value={taskInput} onChange={(event) => setTaskInput(event.target.value)} rows={5} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm leading-relaxed outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-100" placeholder="Describe the outcome you want..." />
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button onClick={handleRunAgent} disabled={runningTask || !taskInput.trim() || user?.role === 'viewer'} className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-cyan-600 disabled:cursor-not-allowed disabled:opacity-40">
                  {runningTask ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Send size={15} />}
                  {runningTask ? 'Preparing investigation…' : 'Run investigation'}
                </button>
                <button onClick={() => setTaskInput(`Cancel order #${selectedOrder.id} after verifying its details.`)} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50">Try a cancellation</button>
                {user?.role === 'viewer' && <span className="text-xs text-slate-400">Viewer role is read-only.</span>}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Order context</p>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Status</dt><dd className="font-medium text-slate-800">{titleCase(selectedOrder.status)}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Total</dt><dd className="font-medium text-slate-800">{formatCurrency(selectedOrder.total_amount)}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Items</dt><dd className="font-medium text-slate-800">{selectedOrder.items.length}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Inventory</dt><dd className="font-medium text-slate-800">{selectedOrder.inventory_reserved ? 'Reserved' : 'Released / consumed'}</dd></div>
              </dl>
              <div className="mt-5 flex items-start gap-2 rounded-lg bg-white p-3 text-xs leading-relaxed text-slate-600"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-600" /><span><strong className="text-slate-800">Approval policy:</strong> Investigation and read-only steps can run directly. If the agent proposes an eligible refund or cancellation, execution pauses for an administrator. The order&apos;s current state and business rules determine which actions are allowed.</span></div>
            </div>
          </div>
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-950">{filter === 'stuck' ? 'Stuck orders' : filter === 'active' ? 'Active orders' : 'All orders'}</h2>
            <p className="mt-1 text-sm text-slate-500">{filteredOrders.length} shown · {stuckOrders.length} stuck in the loaded dataset</p>
          </div>
          <label className="relative block sm:w-72">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search order, customer, status..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-cyan-400 focus:bg-white" />
          </label>
        </div>
        {loading ? (
          <div className="space-y-3 p-6">{[1, 2, 3, 4].map((item) => <div key={item} className="h-14 animate-pulse rounded-xl bg-slate-100" />)}</div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-12 text-center"><Search className="mx-auto text-slate-300" size={28} /><p className="mt-3 font-medium text-slate-700">No matching orders</p><p className="mt-1 text-sm text-slate-400">Try another filter or search term.</p></div>
        ) : (
          <>
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr><th className="px-6 py-3 font-medium">Order</th><th className="px-6 py-3 font-medium">Customer</th><th className="px-6 py-3 font-medium">Status</th><th className="px-6 py-3 font-medium">Total</th><th className="px-6 py-3 font-medium">Exception</th><th className="px-6 py-3 font-medium">Approval path</th><th className="px-6 py-3 text-right font-medium">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((order) => (
                  <tr key={order.id} className={`transition hover:bg-slate-50 ${selectedOrderId === String(order.id) ? 'bg-cyan-50/60' : ''}`}>
                    <td className="px-6 py-4 font-semibold text-slate-900">#{order.id}</td>
                    <td className="px-6 py-4 text-slate-500">Customer #{order.customer_id}</td>
                    <td className="px-6 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusColor(order.status)}`}>{titleCase(order.status)}</span></td>
                    <td className="px-6 py-4 text-slate-700">{formatCurrency(order.total_amount)}</td>
                    <td className="max-w-xs px-6 py-4 text-slate-500">{order.is_stuck ? <span className="inline-flex items-center gap-1.5 text-orange-700"><AlertTriangle size={14} /> {order.stuck_reason}</span> : <span className="text-slate-300">—</span>}</td>
                    <td className="px-6 py-4"><span className={`inline-flex max-w-[220px] rounded-lg px-2.5 py-1.5 text-xs leading-5 ${['pending', 'processing', 'stuck', 'delivered', 'cancelled'].includes(order.status) && order.refunded_amount < order.total_amount ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>{approvalPathFor(order)}</span></td>
                    <td className="px-6 py-4 text-right">
                      {order.is_stuck && user?.role !== 'viewer' ? (
                        <Link href={`/dashboard?order=${order.id}`} className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-cyan-700 hover:text-cyan-900">Investigate <ArrowRight size={14} /></Link>
                      ) : (
                        <span className="text-xs text-slate-300">No action</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 p-3 md:hidden">
            {filteredOrders.map((order) => (
              <article key={order.id} className={`nexus-mobile-order ${selectedOrderId === String(order.id) ? 'is-selected' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="nexus-mobile-order__title">Order #{order.id}</p>
                    <p className="nexus-mobile-order__meta">Customer #{order.customer_id}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusColor(order.status)}`}>{titleCase(order.status)}</span>
                </div>
                <div className="nexus-mobile-order__detail">
                  <span>Order total</span>
                  <strong className="font-semibold text-slate-900">{formatCurrency(order.total_amount)}</strong>
                </div>
                {order.is_stuck && <p className="nexus-mobile-order__exception">{order.stuck_reason}</p>}
                <p className="nexus-mobile-order__approval">{approvalPathFor(order)}</p>
                <div className="mt-3 flex justify-end">
                  {order.is_stuck && user?.role !== 'viewer' ? (
                    <Link href={`/dashboard?order=${order.id}`} className="nexus-mobile-order__action">Investigate <ArrowRight size={14} /></Link>
                  ) : <span className="py-2 text-xs text-slate-400">No action available</span>}
                </div>
              </article>
            ))}
          </div>
          </>
        )}
      </section>

      <div className="nexus-workflow-note">
        <ShieldCheck size={18} aria-hidden="true" />
        <p><strong>Review sequence:</strong> select an order marked as stuck, run an investigation, and inspect the approval checkpoint before any protected change is resumed.</p>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <RequireAuth>
      <Suspense fallback={<div className="py-12 text-center text-gray-600">Loading orders...</div>}>
        <DashboardContent />
      </Suspense>
    </RequireAuth>
  );
}
