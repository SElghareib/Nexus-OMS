'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Background, Controls, MiniMap, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowLeft, ArrowUpRight, CheckCircle2, Copy, GitBranch, ShieldAlert } from 'lucide-react';

import { flowNodeTypes } from '@/components/flow-node';
import { RequireAuth } from '@/components/require-auth';
import { useAuth } from '@/components/providers';
import { agentApi } from '@/lib/api';
import { titleCase } from '@/lib/utils';
import type { FlowData } from '@/types';

function statusTone(status: string): string {
  if (status === 'success' || status === 'approved') return 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300';
  if (status === 'failed' || status === 'rejected') return 'border-red-400/30 bg-red-400/10 text-red-300';
  if (status === 'waiting_approval') return 'border-orange-400/30 bg-orange-400/10 text-orange-300';
  return 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300';
}

function AgentFlowContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const taskId = searchParams.get('task');
  const [flowData, setFlowData] = useState<FlowData | null>(null);
  const [recentFlows, setRecentFlows] = useState<FlowData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        if (taskId) {
          const data = await agentApi.getFlowData(taskId);
          if (!cancelled) setFlowData(data);
        } else {
          const data = await agentApi.getRecentFlows();
          if (!cancelled) setRecentFlows(data);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load execution data.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => { cancelled = true; };
  }, [taskId]);

  const nodes = flowData?.nodes.map((node) => ({
    id: node.id,
    type: node.type,
    position: node.position,
    data: { label: node.label, status: node.status, ...node.data },
  })) ?? [];
  const edges = flowData?.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    label: edge.label,
    animated: edge.animated,
    style: edge.style,
  })) ?? [];

  async function copyTaskId() {
    if (!taskId) return;
    await navigator.clipboard.writeText(taskId);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  if (loading) return <div className="py-24 text-center text-sm text-slate-500">Loading {taskId ? 'execution trace' : 'recent agent runs'}...</div>;

  if (!taskId) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-700">Agent operations</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Recent agent runs</h1>
            <p className="mt-2 text-sm text-slate-500">Inspect plans, tool execution, and human approval checkpoints from previous tasks.</p>
          </div>
          <Link href="/dashboard" className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800">
            Launch an agent task <ArrowUpRight size={16} />
          </Link>
        </div>

        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

        {recentFlows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
            <GitBranch className="mx-auto text-cyan-600" size={30} />
            <h2 className="mt-4 text-lg font-semibold text-slate-900">No agent runs yet</h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-500">
              Start by investigating a stuck order. Your agent&apos;s plan and each tool call will appear here as an inspectable execution trace.
            </p>
            <Link href="/dashboard" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-cyan-600">
              Open order queue <ArrowUpRight size={15} />
            </Link>
          </div>
        ) : (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-semibold text-slate-950">Execution history</h2>
              <p className="mt-1 text-sm text-slate-500">{recentFlows.length} recent {recentFlows.length === 1 ? 'run' : 'runs'}</p>
            </div>
            <div className="divide-y divide-slate-100">
              {recentFlows.map((flow) => (
                <article key={flow.task_id} className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${statusTone(flow.status)}`}>{titleCase(flow.status)}</span>
                      <span className="font-mono text-xs text-slate-400">{flow.task_id.slice(0, 8)}</span>
                    </div>
                    <p className="mt-2 text-sm font-medium text-slate-800">{flow.nodes[0]?.data?.request || flow.nodes[0]?.label || 'Agent execution'}</p>
                    <p className="mt-1 text-xs text-slate-500">{flow.nodes.length} nodes · {flow.edges.length} transitions</p>
                  </div>
                  <Link href={`/agent-flow?task=${encodeURIComponent(flow.task_id)}`} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-cyan-700 transition hover:border-cyan-300 hover:bg-cyan-50">
                    View trace <ArrowUpRight size={15} />
                  </Link>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  if (error || !flowData) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20">
        <div className="rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto text-red-500" size={32} />
          <h1 className="mt-4 text-2xl font-semibold text-slate-950">Trace unavailable</h1>
          <p className="mt-2 text-sm text-slate-500">{error ?? 'The execution trace could not be found.'}</p>
          <Link href="/agent-flow" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white"><ArrowLeft size={15} /> Back to agent runs</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <Link href="/agent-flow" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft size={14} /> All agent runs</Link>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Agent execution trace</h1>
            <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusTone(flowData.status)}`}>{titleCase(flowData.status)}</span>
          </div>
          <button onClick={copyTaskId} className="mt-2 inline-flex items-center gap-2 font-mono text-xs text-slate-400 hover:text-slate-600">
            {taskId} {copied ? <CheckCircle2 size={13} className="text-emerald-500" /> : <Copy size={13} />}
          </button>
        </div>
        {flowData.status === 'waiting_approval' && user?.role === 'admin' && (
          <Link href="/approvals" className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 transition hover:bg-orange-600">
            <ShieldAlert size={16} /> Review pending approval
          </Link>
        )}
      </div>

      <div className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 shadow-2xl shadow-slate-950/20">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4 text-white">
          <div className="flex items-center gap-2 text-sm font-medium"><GitBranch size={16} className="text-cyan-300" /> Execution graph</div>
          <span className="text-xs text-slate-500">{flowData.nodes.length} nodes · {flowData.edges.length} transitions</span>
        </div>
        <div className="h-[620px] w-full">
          <ReactFlow nodes={nodes} edges={edges} nodeTypes={flowNodeTypes} fitView attributionPosition="bottom-left">
            <Background color="#334155" gap={22} />
            <Controls className="!border-white/10 !bg-slate-900 !text-white" />
            <MiniMap pannable zoomable nodeColor={(node) => String(node.data?.status) === 'success' ? '#10b981' : String(node.data?.status) === 'waiting_approval' ? '#f97316' : '#38bdf8'} maskColor="rgba(2,6,23,0.75)" className="!border !border-white/10 !bg-slate-900" />
          </ReactFlow>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-5 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-xs text-slate-500">
        <span className="font-semibold uppercase tracking-wider text-slate-400">Legend</span>
        <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-blue-400" /> Plan</span>
        <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Success</span>
        <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-orange-400" /> Awaiting approval</span>
        <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-red-400" /> Failed / rejected</span>
      </div>
    </div>
  );
}

export default function AgentFlowPage() {
  return (
    <RequireAuth>
      <Suspense fallback={<div className="py-12 text-center text-gray-600">Loading agent runs...</div>}>
        <AgentFlowContent />
      </Suspense>
    </RequireAuth>
  );
}
