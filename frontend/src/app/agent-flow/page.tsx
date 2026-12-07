'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Background, Controls, MiniMap, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowLeft, CheckCircle2, Copy, GitBranch, ShieldAlert } from 'lucide-react';

import { flowNodeTypes } from '@/components/flow-node';
import { RequireAuth } from '@/components/require-auth';
import { agentApi } from '@/lib/api';
import { titleCase } from '@/lib/utils';
import type { FlowData } from '@/types';

function AgentFlowContent() {
  const searchParams = useSearchParams();
  const taskId = searchParams.get('task');
  const [flowData, setFlowData] = useState<FlowData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function loadFlowData() {
      if (!taskId) {
        setError('No task ID provided.');
        setLoading(false);
        return;
      }
      try {
        setFlowData(await agentApi.getFlowData(taskId));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load execution trace.');
      } finally {
        setLoading(false);
      }
    }
    void loadFlowData();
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

  if (loading) return <div className="py-24 text-center text-sm text-slate-500">Loading execution trace...</div>;

  if (error || !flowData) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20">
        <div className="rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto text-red-500" size={32} />
          <h1 className="mt-4 text-2xl font-semibold text-slate-950">Trace unavailable</h1>
          <p className="mt-2 text-sm text-slate-500">{error ?? 'The execution trace could not be found.'}</p>
          <Link href="/dashboard" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white"><ArrowLeft size={15} /> Back to orders</Link>
        </div>
      </div>
    );
  }

  const statusTone = flowData.status === 'success' ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300' : flowData.status === 'failed' || flowData.status === 'rejected' ? 'border-red-400/30 bg-red-400/10 text-red-300' : 'border-orange-400/30 bg-orange-400/10 text-orange-300';

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft size={14} /> Order queue</Link>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Agent execution trace</h1>
            <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusTone}`}>{titleCase(flowData.status)}</span>
          </div>
          <button onClick={copyTaskId} className="mt-2 inline-flex items-center gap-2 font-mono text-xs text-slate-400 hover:text-slate-600">
            {taskId} {copied ? <CheckCircle2 size={13} className="text-emerald-500" /> : <Copy size={13} />}
          </button>
        </div>
        {flowData.status === 'waiting_approval' && (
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
      <Suspense fallback={<div className="py-12 text-center text-gray-600">Loading execution trace...</div>}>
        <AgentFlowContent />
      </Suspense>
    </RequireAuth>
  );
}
