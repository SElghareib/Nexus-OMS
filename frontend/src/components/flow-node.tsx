'use client';

import { Handle, Position, type NodeProps } from '@xyflow/react';
import { AlertTriangle, CheckCircle2, Clock3, XCircle } from 'lucide-react';

function StatusIcon({ status }: { status?: string }) {
  if (status === 'success') return <CheckCircle2 size={15} className="text-emerald-400" />;
  if (status === 'failed' || status === 'rejected') return <XCircle size={15} className="text-red-400" />;
  if (status === 'waiting_approval') return <Clock3 size={15} className="text-orange-400" />;
  return <AlertTriangle size={15} className="text-blue-400" />;
}

export function FlowNodeCard({ data, type }: NodeProps) {
  const status = String(data.status ?? 'pending');
  const isResult = type === 'result';
  return (
    <div className={`w-72 rounded-2xl border bg-slate-900/95 p-4 shadow-2xl backdrop-blur ${status === 'success' ? 'border-emerald-400/40' : status === 'failed' || status === 'rejected' ? 'border-red-400/50' : status === 'waiting_approval' ? 'border-orange-400/60' : 'border-cyan-400/30'}`}>
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-slate-900 !bg-cyan-300" />
      <div className="flex items-center justify-between gap-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">{isResult ? 'Execution result' : 'Plan step'}</span>
        <StatusIcon status={status} />
      </div>
      <p className="mt-2 text-sm font-semibold leading-snug text-white">{String(data.label ?? 'Agent step')}</p>
      {data.description ? <p className="mt-2 text-xs leading-relaxed text-slate-400">{String(data.description)}</p> : null}
      {data.parameters ? (
        <pre className="mt-3 max-h-24 overflow-auto rounded-lg bg-black/40 p-2 text-[10px] leading-relaxed text-cyan-200">{JSON.stringify(data.parameters, null, 2)}</pre>
      ) : null}
      {data.result ? (
        <pre className="mt-3 max-h-24 overflow-auto rounded-lg bg-emerald-400/10 p-2 text-[10px] leading-relaxed text-emerald-200">{JSON.stringify(data.result, null, 2)}</pre>
      ) : null}
      {data.error ? <p className="mt-3 rounded-lg bg-red-400/10 p-2 text-xs text-red-200">{String(data.error)}</p> : null}
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-slate-900 !bg-cyan-300" />
    </div>
  );
}

export const flowNodeTypes = {
  plan: FlowNodeCard,
  result: FlowNodeCard,
};
