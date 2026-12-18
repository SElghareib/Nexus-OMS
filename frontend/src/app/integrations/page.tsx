'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Activity, BookOpen, ExternalLink, KeyRound, Search, ShieldCheck, Unplug } from 'lucide-react';

import { RequireAuth } from '@/components/require-auth';
import { useAuth } from '@/components/providers';
import { integrationsApi } from '@/lib/api';
import type { IntegrationProvider, IntegrationProviderTest, KnowledgeSearchResult } from '@/types';

function IntegrationsContent() {
  const { user } = useAuth();
  const [providers, setProviders] = useState<IntegrationProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, IntegrationProviderTest>>({});
  const [query, setQuery] = useState('What is the cancellation and refund procedure?');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<KnowledgeSearchResult | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const loadProviders = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await integrationsApi.providers();
      setProviders(result.providers);
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'Unable to load integration settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'admin') void loadProviders();
  }, [user?.role, loadProviders]);

  async function testConnection(providerId: string) {
    setTesting(providerId);
    setTestResults((current) => {
      const next = { ...current };
      delete next[providerId];
      return next;
    });
    try {
      const result = await integrationsApi.testProvider(providerId);
      setTestResults((current) => ({ ...current, [providerId]: result }));
    } catch (cause) {
      setTestResults((current) => ({
        ...current,
        [providerId]: {
          provider: providerId,
          status: 'error',
          message: cause instanceof Error ? cause.message : 'Connection test failed.',
          citation_count: 0,
        },
      }));
    } finally {
      setTesting(null);
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearchError(null);
    setSearchResult(null);
    setSearching(true);
    try {
      setSearchResult(await integrationsApi.searchKnowledge(query.trim()));
    } catch (cause) {
      setSearchError(cause instanceof Error ? cause.message : 'Knowledge search failed.');
    } finally {
      setSearching(false);
    }
  }

  if (user?.role !== 'admin') {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <ShieldCheck className="mx-auto h-8 w-8 text-slate-400" />
          <h1 className="mt-4 text-2xl font-semibold text-slate-950">Administrator access required</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">Integration credentials and provider configuration are restricted to administrators.</p>
          <Link href="/" className="mt-6 inline-flex rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white">Return to command center</Link>
        </section>
      </main>
    );
  }

  const connectedCount = Object.values(testResults).filter((result) => result.status === 'connected').length;
  const configuredCount = providers.filter((provider) => provider.status === 'configured').length;

  return (
    <main className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-700">Platform connectivity</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Integrations</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Connect Nexus to governed knowledge services. Provider credentials stay on the backend; every call uses a short-lived, scoped service token.
          </p>
        </div>
        <Link href="/api-reference" className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 md:self-auto">
          <BookOpen size={16} /> API reference <ExternalLink size={14} />
        </Link>
      </header>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Knowledge providers</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-950">{providers.length}</p>
          <p className="mt-1 text-xs text-slate-500">Registered connector types</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Configured</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-950">{configuredCount}</p>
          <p className="mt-1 text-xs text-slate-500">Have URL, credentials and resource ID</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Successful tests</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-950">{connectedCount}</p>
          <p className="mt-1 text-xs text-slate-500">Successful checks in this session</p>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-950">Knowledge services</h2>
            <p className="mt-1 text-sm text-slate-500">Nexus queries both services through a normalized citation contract.</p>
          </div>
          <button type="button" onClick={() => void loadProviders()} disabled={loading} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Refresh</button>
        </div>
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading provider configuration…</div>
        ) : loadError ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{loadError}</div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {providers.map((provider) => {
              const test = testResults[provider.id];
              const configured = provider.status === 'configured';
              return (
                <article key={provider.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-700">
                        {provider.id === 'aegis' ? <ShieldCheck size={19} /> : <BookOpen size={19} />}
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-950">{provider.name}</h3>
                        <p className="text-xs text-slate-500">{provider.resource_label} scoped knowledge search</p>
                      </div>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${test?.status === 'connected' ? 'bg-emerald-50 text-emerald-700' : configured ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                      {test?.status === 'connected' ? 'Connected' : configured ? 'Configured · untested' : 'Needs configuration'}
                    </span>
                  </div>
                  <dl className="mt-5 space-y-3 text-sm">
                    <div className="flex flex-wrap justify-between gap-2">
                      <dt className="text-slate-500">Base URL</dt>
                      <dd className="max-w-[70%] break-all text-right font-mono text-xs text-slate-700">{provider.base_url || 'Not configured'}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Permission</dt>
                      <dd className="font-mono text-xs text-slate-700">{provider.scope}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Resource boundary</dt>
                      <dd className="text-xs text-slate-700">Configured {provider.resource_label} ID</dd>
                    </div>
                  </dl>
                  {test && (
                    <div role="status" className={`mt-4 rounded-lg border p-3 text-xs leading-5 ${test.status === 'connected' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
                      {test.message} {test.citation_count > 0 && `Retrieved ${test.citation_count} citation(s).`}
                    </div>
                  )}
                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <Link href={provider.id === 'aegis' ? 'https://github.com/SElghareib/Aegis-dashboard' : 'https://github.com/SElghareib/Agentic-RAG'} target="_blank" rel="noreferrer" className="text-xs font-medium text-cyan-700 hover:text-cyan-900">Service repository</Link>
                    <button type="button" disabled={!configured || testing !== null} onClick={() => void testConnection(provider.id)} className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40">
                      <Activity size={14} /> {testing === provider.id ? 'Testing…' : 'Test connection'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-800"><Search size={19} /></div>
          <div>
            <h2 className="font-semibold text-slate-950">Search connected knowledge</h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">Run the same question against every configured provider and inspect the source passages returned to Nexus.</p>
          </div>
        </div>
        <form onSubmit={handleSearch} className="mt-5 space-y-3">
          <label htmlFor="knowledge-query" className="block text-sm font-medium text-slate-700">Question</label>
          <textarea id="knowledge-query" rows={3} maxLength={1000} value={query} onChange={(event) => setQuery(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-3 text-sm outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100" placeholder="Ask about an operational policy…" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">Scores are provider-specific and are not ranked against each other. No document write permissions are requested.</p>
            <button type="submit" disabled={searching || !query.trim()} className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
              <Search size={15} /> {searching ? 'Searching…' : 'Search providers'}
            </button>
          </div>
        </form>
        {searchError && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{searchError}</p>}
        {searchResult && (
          <div className="mt-6 space-y-4 border-t border-slate-100 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-slate-950">Retrieved evidence</h3>
              <span className="text-xs text-slate-500">{searchResult.citations.length} citations · {searchResult.status}</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {searchResult.providers.map((provider) => (
                <div key={provider.provider} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-medium text-slate-700">{provider.provider}</span>
                  <span className={provider.status === 'connected' ? 'text-emerald-700' : 'text-amber-700'}>{provider.status}</span>
                </div>
              ))}
            </div>
            {searchResult.insufficient_evidence ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">No supporting passages were found. Nexus should not present this as established policy.</div>
            ) : (
              <div className="space-y-3">
                {searchResult.citations.map((citation, index) => (
                  <article key={`${citation.provider}-${citation.document_id}-${citation.chunk_index}-${index}`} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{citation.document_name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{citation.provider} · chunk {citation.chunk_index ?? '—'}</p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600">{citation.score_type === 'tfidf_cosine' ? 'TF-IDF cosine' : 'Weighted RRF'} · {citation.score.toFixed(4)}</span>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{citation.excerpt}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2"><KeyRound size={17} className="text-slate-500" /><h2 className="font-semibold text-slate-950">Credential handling</h2></div>
          <p className="mt-2 text-sm leading-6 text-slate-600">Client secrets and signing keys are read from backend environment configuration. They are never sent to this page, stored in browser storage, or included in API responses.</p>
          <p className="mt-3 text-xs leading-5 text-slate-500">Rotate a credential by changing it in the provider and Nexus environments, then restart the affected services. Use separate secrets for Aegis and Agentic-RAG.</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2"><Unplug size={17} className="text-slate-500" /><h2 className="font-semibold text-slate-950">Failure behavior</h2></div>
          <p className="mt-2 text-sm leading-6 text-slate-600">Provider failures are reported individually. One unavailable knowledge service does not hide successful results from the other provider.</p>
          <p className="mt-3 text-xs leading-5 text-slate-500">A failed or empty search is not evidence that a policy does not exist. Treat missing evidence as an explicit uncertainty.</p>
        </article>
      </section>
    </main>
  );
}

export default function IntegrationsPage() {
  return (
    <RequireAuth>
      <IntegrationsContent />
    </RequireAuth>
  );
}
