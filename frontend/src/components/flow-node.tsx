'use client';

import { Handle, Position, type NodeProps } from '@xyflow/react';
import { AlertTriangle, BookOpen, CheckCircle2, Clock3, XCircle } from 'lucide-react';

function StatusIcon({ status }: { status?: string }) {
  if (status === 'success') return <CheckCircle2 size={15} className="text-emerald-400" />;
  if (status === 'failed' || status === 'rejected') return <XCircle size={15} className="text-red-400" />;
  if (status === 'waiting_approval') return <Clock3 size={15} className="text-orange-400" />;
  if (status === 'degraded') return <AlertTriangle size={15} className="text-amber-400" />;
  return <AlertTriangle size={15} className="text-blue-400" />;
}

export function FlowNodeCard({ data, type }: NodeProps) {
  const status = String(data.status ?? 'pending');
  const isResult = type === 'result';
  const evidence = (data.knowledge_evidence ?? (
    data.tool === 'search_operational_knowledge' ? data.result : undefined
  )) as {
    status?: string;
    insufficient_evidence?: boolean;
    providers?: Array<{ provider?: string; status?: string; error?: string }>;
    citations?: Array<{
      provider?: string;
      document_name?: string;
      excerpt?: string;
      score?: number;
      chunk_index?: number | null;
    }>;
  } | undefined;
  return (
    <div className={`w-72 rounded-2xl border bg-slate-900/95 p-4 shadow-2xl backdrop-blur ${status === 'success' ? 'border-emerald-400/40' : status === 'failed' || status === 'rejected' ? 'border-red-400/50' : status === 'waiting_approval' ? 'border-orange-400/60' : status === 'degraded' ? 'border-amber-400/60' : 'border-cyan-400/30'}`}>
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
      {evidence ? (
        <section className="mt-3 rounded-xl border border-white/10 bg-black/30 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-200">
            <BookOpen size={13} />
            {data.knowledge_evidence ? 'Policy evidence for this approval' : 'Knowledge lookup'}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(evidence.providers ?? []).map((provider, index) => (
              <span
                key={provider.provider ?? index}
                className="rounded-full bg-white/5 px-2 py-1 text-[10px] text-slate-300"
              >
                {provider.provider ?? 'Provider'}: {provider.status ?? 'unknown'}
              </span>
            ))}
          </div>
          {evidence.citations?.length ? (
            <div className="mt-3 space-y-2">
              {evidence.citations.slice(0, 3).map((citation, index) => (
                <article
                  key={(citation.provider ?? 'source') + '-' + (citation.document_name ?? String(index)) + '-' + index}
                  className="rounded-lg bg-white/5 p-2"
                >
                  <p className="text-[10px] font-semibold text-slate-200">
                    {citation.document_name ?? 'Source document'}
                    {citation.provider ? ' · ' + citation.provider : ''}
                  </p>
                  <p className="mt-1 line-clamp-4 text-[10px] leading-relaxed text-slate-400">
                    {citation.excerpt ?? 'No excerpt supplied.'}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-[10px] leading-relaxed text-amber-200">
              No supporting passages were returned. The approval policy still applies;
              missing evidence is not permission to proceed.
            </p>
          )}
        </section>
      ) : data.result && data.tool !== 'search_operational_knowledge' ? (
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
