'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { RequireAuth } from '@/components/require-auth';
import { useAuth } from '@/components/providers';
import { approvalsApi } from '@/lib/api';
import { formatDate, titleCase } from '@/lib/utils';
import type { Approval } from '@/types';

function ApprovalsContent() {
  const { user } = useAuth();
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setApprovals(await approvalsApi.list());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load approvals');
    } finally {
      setLoading(false);
    }
  }, []);

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  async function decide(id: string, decision: 'approve' | 'reject') {
    if (!reason[id]?.trim()) {
      setError('Enter a decision reason before approving or rejecting this action.');
      return;
    }
    setBusyId(id);
    setError(null);
    try {
      if (decision === 'approve') await approvalsApi.approve(id, reason[id]);
      else await approvalsApi.reject(id, reason[id]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record decision');
    } finally {
      setBusyId(null);
    }
  }

  const pending = approvals.filter((item) => item.status === 'pending');
  const history = approvals.filter((item) => item.status !== 'pending');

  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Administrator access required</h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
            Approval decisions are restricted to administrators. Operators can follow a task from its execution trace, but cannot access the approval inbox.
          </p>
          <Link href="/" className="mt-6 inline-flex items-center rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800">
            Return to command center
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-700">Human in the loop</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Approval inbox</h1>
        <p className="mt-2 max-w-2xl text-slate-600">
          High-risk agent actions stop here. Administrators approve or reject the exact tool call before any write is executed.
        </p>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">Loading approvals...</div>
      ) : pending.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="font-medium text-slate-800">No pending approvals</p>
          <p className="mt-1 text-sm text-slate-500">Run a refund or cancellation task to see the approval workflow.</p>
        </div>
      ) : (
        <div className="grid max-w-5xl gap-5">
          {pending.map((approval) => (
            <article key={approval.id} className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-flex rounded-full bg-orange-100 px-2.5 py-1 text-xs font-semibold text-orange-700">Pending approval</span>
                  <h2 className="mt-3 text-lg font-semibold text-slate-950">{approval.tool_name}</h2>
                  <p className="mt-1 text-sm text-slate-600">{approval.description}</p>
                </div>
                <Link href={`/agent-flow?task=${approval.task_id}`} className="text-sm font-medium text-cyan-700 hover:underline">
                  View trace
                </Link>
              </div>
              <pre className="mt-4 overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-200">
                {JSON.stringify(approval.parameters, null, 2)}
              </pre>
              {user?.role === 'admin' ? (
                <label className="mt-4 block text-sm font-medium text-slate-700">
                  Decision reason <span className="text-red-600">· required</span>
                  <textarea
                    value={reason[approval.id] ?? ''}
                    onChange={(event) => setReason((current) => ({ ...current, [approval.id]: event.target.value }))}
                    rows={3}
                    required
                    maxLength={1000}
                    className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
                    placeholder="Explain why you are approving or rejecting this action. This will be saved in the decision history."
                  />
                  <span className="mt-1 block text-xs font-normal text-slate-500">Saved permanently with the administrator&apos;s decision in the audit record.</span>
                </label>
              ) : (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                  <p className="font-semibold text-slate-800">Administrator decision required</p>
                  <p className="mt-1">An administrator must enter the decision reason and approve or reject this exact action. You can inspect the request and its execution trace.</p>
                </div>
              )}
              {user?.role === 'admin' ? (
                <div className="mt-4 flex gap-3">
                  <button
                    onClick={() => decide(approval.id, 'approve')}
                    disabled={busyId === approval.id}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    Approve and resume
                  </button>
                  <button
                    onClick={() => decide(approval.id, 'reject')}
                    disabled={busyId === approval.id}
                    className="rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              ) : (
                <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-100 font-bold" aria-hidden="true">!</span><div><p className="font-semibold">Administrator decision required</p><p className="mt-1 text-amber-800">This request is visible to you, but only an administrator can record a decision and its reason.</p></div></div>
              )}
            </article>
          ))}
        </div>
      )}

      {history.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-6 py-4">
            <h2 className="font-semibold text-slate-900">Decision history</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {history.map((approval) => (
              <div key={approval.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 text-sm">
                <div>
                  <p className="font-medium text-slate-800">{approval.tool_name} <span className="ml-2 font-normal text-slate-500">{approval.task_id.slice(0, 8)}</span></p>
                  <p className="mt-1 text-slate-500">{approval.decision_reason || 'No reason provided'}</p>
                </div>
                <div className="text-right">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${approval.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                    {titleCase(approval.status)}
                  </span>
                  <p className="mt-1 text-xs text-slate-400">{approval.decided_at ? formatDate(approval.decided_at) : ''}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

export default function ApprovalsPage() {
  return <RequireAuth><ApprovalsContent /></RequireAuth>;
}
