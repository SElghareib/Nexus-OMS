'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CircleDollarSign,
  Clock3,
  Package,
  ShieldCheck,
} from 'lucide-react';

import { RequireAuth } from '@/components/require-auth';
import { useAuth } from '@/components/providers';
import { agentApi, ordersApi, type OrderStats } from '@/lib/api';
import { formatCurrency, getStatusColor, titleCase } from '@/lib/utils';
import type { Order } from '@/types';

function DashboardContent() {
  const { user } = useAuth();
  const [stats, setStats] = useState<OrderStats | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [agentHealth, setAgentHealth] = useState<'checking' | 'connected' | 'disconnected'>('checking');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadData() {
      setError(null);
      try {
        const [orderStats, orders] = await Promise.all([ordersApi.stats(), ordersApi.list(undefined, 0, 50)]);
        setStats(orderStats);
        setRecentOrders(orders.slice(0, 8));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load dashboard');
      } finally {
        setLoading(false);
      }
      try {
        const health = await agentApi.healthCheck();
        setAgentHealth(health.agent_core === 'connected' ? 'connected' : 'disconnected');
      } catch {
        setAgentHealth('disconnected');
      }
    }
    void loadData();
  }, []);

  const stuckOrders = recentOrders.filter((order) => order.is_stuck).slice(0, 5);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <section className="nexus-command-hero">
        <div className="nexus-command-hero__content">
          <div>
            <p className="nexus-command-hero__eyebrow">OPERATIONS / ORDER CONTROL</p>
            <h1>Order operations, under control.</h1>
            <p>Track fulfilment, investigate exceptions and review every proposed action before a protected change is resumed.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/agent-flow" className="nexus-hero-action primary">
              View agent runs <ArrowRight size={16} />
            </Link>
            {user?.role === 'admin' && (
              <Link href="/approvals" className="nexus-hero-action">
                <ShieldCheck size={16} /> Review approvals
              </Link>
            )}
          </div>
        </div>
      </section>

      {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total orders', value: stats ? stats.total_orders.toLocaleString() : '—', icon: Package, tone: 'bg-blue-50 text-blue-700', note: 'Across the demo dataset' },
          { label: 'Needs attention', value: stats ? stats.stuck_orders.toLocaleString() : '—', icon: AlertTriangle, tone: 'bg-orange-50 text-orange-700', note: 'Stuck orders in the queue' },
          { label: 'Active fulfillment', value: stats ? stats.active_orders.toLocaleString() : '—', icon: Clock3, tone: 'bg-indigo-50 text-indigo-700', note: 'Pending, processing, or stuck' },
          { label: 'Order value', value: stats ? formatCurrency(stats.order_value) : '—', icon: CircleDollarSign, tone: 'bg-emerald-50 text-emerald-700', note: 'Server-calculated totals' },
        ].map((metric) => (
          <article key={metric.label} className="nexus-metric-card">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-500">{metric.label}</p>
                <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">{loading ? '…' : metric.value}</p>
              </div>
              <span className="nexus-metric-icon"><metric.icon size={19} /></span>
            </div>
            <p className="mt-4 text-xs text-slate-400">{metric.note}</p>
          </article>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.65fr_1fr]">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
            <div>
              <h2 className="font-semibold text-slate-950">Exception queue</h2>
              <p className="mt-1 text-sm text-slate-500">Orders that need investigation or intervention</p>
            </div>
            <Link href="/dashboard" className="text-sm font-medium text-cyan-700 hover:text-cyan-900">View all →</Link>
          </div>
          {stuckOrders.length === 0 ? (
            <div className="p-10 text-center">
              <ShieldCheck className="mx-auto text-emerald-500" size={30} />
              <p className="mt-3 font-medium text-slate-800">No stuck orders in this view</p>
              <p className="mt-1 text-sm text-slate-500">The queue is clear. New exceptions will appear here.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {stuckOrders.map((order) => (
                <div key={order.id} className="flex flex-col gap-4 px-6 py-5 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-4">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600"><AlertTriangle size={18} /></span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-slate-900">Order #{order.id}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${getStatusColor(order.status)}`}>{titleCase(order.status)}</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{order.stuck_reason}</p>
                      <p className="mt-1 text-xs text-slate-400">Customer #{order.customer_id} · {formatCurrency(order.total_amount)}</p>
                    </div>
                  </div>
                  <Link href={`/dashboard?order=${order.id}`} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-cyan-300 hover:text-cyan-700">
                    Investigate <ArrowRight size={14} />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        <aside className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-950">Agent Core</h2>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${agentHealth === 'connected' ? 'bg-emerald-50 text-emerald-700' : agentHealth === 'checking' ? 'bg-slate-100 text-slate-600' : 'bg-red-50 text-red-700'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${agentHealth === 'connected' ? 'bg-emerald-500' : agentHealth === 'checking' ? 'bg-slate-400' : 'bg-red-500'}`} />
                {agentHealth === 'connected' ? 'Connected' : agentHealth === 'checking' ? 'Checking' : 'Disconnected'}
              </span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-500">The planner proposes tool calls. Nexus OMS validates policy, persists the trace, and pauses before high-risk writes.</p>
            <div className="mt-5 space-y-3">
              {[
                { icon: Activity, label: 'Execution record', detail: 'Every step has a trace' },
                { icon: ShieldCheck, label: 'Human approval', detail: 'Protected writes pause for review' },
                { icon: CircleDollarSign, label: 'Transactional controls', detail: 'Money and inventory rules enforced' },
              ].map((item) => (
                <div key={item.label} className="nexus-control-row">
                  <item.icon size={17} className="text-cyan-700" />
                  <div><p className="text-sm font-medium text-slate-800">{item.label}</p><p className="text-xs text-slate-500">{item.detail}</p></div>
                </div>
              ))}
            </div>
          </div>

          <div className="nexus-workflow-note">
            <ShieldCheck size={18} aria-hidden="true" />
            <div>
              <strong>Approval boundary</strong>
              <p>Investigations can proceed. Refunds and cancellations remain paused until an administrator reviews the exact proposed action.</p>
              <Link href="/approvals" className="nexus-workflow-note__link">Open approval inbox <ArrowRight size={14} /></Link>
            </div>
          </div>
        </aside>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-6 py-5">
          <h2 className="font-semibold text-slate-950">Recent orders</h2>
          <p className="mt-1 text-sm text-slate-500">Latest activity across the order lifecycle</p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr><th className="px-6 py-3 font-medium">Order</th><th className="px-6 py-3 font-medium">Customer</th><th className="px-6 py-3 font-medium">Status</th><th className="px-6 py-3 font-medium">Total</th><th className="px-6 py-3 font-medium">Created</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentOrders.map((order) => (
                <tr key={order.id} className="hover:bg-slate-50">
                  <td className="px-6 py-4 font-medium text-slate-900">#{order.id}</td>
                  <td className="px-6 py-4 text-slate-500">Customer #{order.customer_id}</td>
                  <td className="px-6 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusColor(order.status)}`}>{titleCase(order.status)}</span></td>
                  <td className="px-6 py-4 text-slate-700">{formatCurrency(order.total_amount)}</td>
                  <td className="px-6 py-4 text-slate-400">{new Date(order.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function Dashboard() {
  return <RequireAuth><DashboardContent /></RequireAuth>;
}
