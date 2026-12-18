'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Check, Code2, Copy, ExternalLink, LockKeyhole, Search, ShieldCheck } from 'lucide-react';

import { RequireAuth } from '@/components/require-auth';

const endpoints = [
  {
    method: 'POST',
    path: '/api/v1/integrations/token',
    access: 'Machine client credentials',
    summary: 'Exchange a provisioned client ID and secret for a short-lived service token.',
    detail: 'Uses HTTP Basic authentication and the client_credentials grant. The requested scopes must already be assigned to that client.',
  },
  {
    method: 'GET',
    path: '/api/v1/integrations/health',
    access: 'Service token · integrations:health',
    summary: 'Check whether the Nexus machine API is available.',
    detail: 'This verifies the service-token path as well as the API route. It is not a public liveness probe.',
  },
  {
    method: 'GET',
    path: '/api/v1/integrations/providers',
    access: 'Human session · administrator',
    summary: 'List configured knowledge providers without exposing credential values.',
    detail: 'Returns safe metadata such as provider name, base URL, resource type, and configuration status.',
  },
  {
    method: 'POST',
    path: '/api/v1/integrations/providers/{provider_id}/test',
    access: 'Human session · administrator',
    summary: 'Run a bounded connection test against one configured provider.',
    detail: 'The provider ID is aegis or agentic-rag. Credentials and target URLs are loaded from the Nexus backend environment, not from the request.',
  },
  {
    method: 'POST',
    path: '/api/v1/integrations/knowledge/search',
    access: 'Human session · administrator or operator',
    summary: 'Search all configured knowledge providers and return normalized citations.',
    detail: 'Provider errors are reported individually. A missing result is represented as insufficient evidence, not as proof that a policy does not exist.',
  },
  {
    method: 'GET',
    path: '/api/v1/integrations/orders/{order_id}',
    access: 'Service token · orders:read',
    summary: 'Read one order for a provisioned machine client.',
    detail: 'The order ID must be included in that client’s explicit allowlist unless allow_all_orders is deliberately enabled. This endpoint has no write counterpart.',
  },
];

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setFailed(false);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      setFailed(true);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" onClick={() => void copy()} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 transition hover:border-cyan-300 hover:text-cyan-800">
        {copied ? <Check size={13} /> : <Copy size={13} />}
        {copied ? 'Copied' : label}
      </button>
      {failed && <span className="text-xs text-rose-600" role="status">Clipboard unavailable</span>}
    </span>
  );
}

const tokenExample = String.raw`curl -X POST "$NEXUS_API/api/v1/integrations/token" \
  -u "$CLIENT_ID:$CLIENT_SECRET" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "grant_type=client_credentials" \
  --data-urlencode "scope=orders:read"`;

const orderExample = String.raw`curl "$NEXUS_API/api/v1/integrations/orders/123" \
  -H "Authorization: Bearer $SERVICE_ACCESS_TOKEN"`;

function EndpointCard({ endpoint }: { endpoint: (typeof endpoints)[number] }) {
  const methodTone =
    endpoint.method === 'GET'
      ? 'bg-emerald-50 text-emerald-700'
      : 'bg-cyan-50 text-cyan-800';

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-3">
        <span className={\`rounded-md px-2.5 py-1 font-mono text-[11px] font-bold \${methodTone}\`}>
          {endpoint.method}
        </span>
        <code className="break-all text-sm font-semibold text-slate-900">{endpoint.path}</code>
        <CopyButton value={endpoint.path} label="Copy path" />
      </div>
      <h3 className="mt-3 font-semibold text-slate-900">{endpoint.summary}</h3>
      <p className="mt-2 text-sm leading-6 text-slate-600">{endpoint.detail}</p>
      <p className="mt-4 border-t border-slate-100 pt-3 text-xs font-medium text-slate-500">
        Access: {endpoint.access}
      </p>
    </article>
  );
}

function ApiReferenceContent() {
  const [query, setQuery] = useState('');
  const visibleEndpoints = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return endpoints;
    return endpoints.filter(endpoint =>
      [endpoint.method, endpoint.path, endpoint.summary, endpoint.detail, endpoint.access]
        .some(value => value.toLowerCase().includes(normalized))
    );
  }, [query]);

  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-4 border-b border-slate-200 pb-6">
        <Link
          href="/integrations"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-slate-900"
        >
          <ArrowLeft size={15} /> Back to integrations
        </Link>
        <div className="flex items-start gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-800">
            <BookOpen size={21} />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-700">
              Nexus OMS · API v1
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">
              API reference
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              Stable integration routes, their authentication boundaries, and example requests.
              The interactive FastAPI schema remains available in development; this reference
              is kept in the frontend so the route guide also works when production OpenAPI is disabled.
            </p>
          </div>
        </div>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <LockKeyhole className="text-slate-500" size={19} />
          <h2 className="mt-3 font-semibold text-slate-900">Separate identities</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Human JWT sessions and machine tokens are different credentials. A service token
            cannot be used as a signed-in user.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <ShieldCheck className="text-slate-500" size={19} />
          <h2 className="mt-3 font-semibold text-slate-900">Least privilege</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Tokens carry explicit scopes and resource allowlists. Knowledge integrations are
            read-only; they cannot write orders or decide approvals.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <Code2 className="text-slate-500" size={19} />
          <h2 className="mt-3 font-semibold text-slate-900">Versioned routes</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Use the /api/v1 prefix. The backend OpenAPI document is available at
            /api-openapi.json in development.
          </p>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-slate-950">Available endpoints</h2>
            <p className="mt-1 text-sm text-slate-500">
              Each route declares its own principal and required permission.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500">{visibleEndpoints.length} of {endpoints.length} routes</span>
        </div>
        <label className="flex min-h-11 items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 text-slate-400 shadow-sm">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by path, permission, or purpose…" aria-label="Search API endpoints" className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400" />
        </label>
        <div className="grid gap-3 md:grid-cols-2">
          {visibleEndpoints.map((endpoint) => <EndpointCard key={endpoint.path} endpoint={endpoint} />)}
        </div>
        {visibleEndpoints.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">No route matches that search. Try a method, scope, or path segment.</p>}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-950">Service token exchange</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            The calling service authenticates with its own provisioned client ID and secret.
            Keep both values in the caller’s server-side secret store; never place them in browser code.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-500">The client secret must remain in the calling service's server-side secret store.</p><CopyButton value={tokenExample} label="Copy cURL" /></div><pre className="overflow-x-auto rounded-2xl bg-slate-950 p-5 text-xs leading-6 text-cyan-100"><code>{tokenExample}</code></pre>
        <p className="text-xs leading-5 text-slate-500">
          Token exchange succeeds only for clients configured in SERVICE_CLIENTS_JSON.
          The service-token signing key is separate from the human-session SECRET_KEY.
        </p>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-950">Read an allowlisted order</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            The example below assumes the token was issued with orders:read and the requested
            order ID is present in that client’s order_ids allowlist.
          </p>
        </div>
        <div className="flex justify-end"><CopyButton value={orderExample} label="Copy cURL" /></div><pre className="overflow-x-auto rounded-2xl bg-slate-950 p-5 text-xs leading-6 text-cyan-100"><code>{orderExample}</code></pre>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="font-semibold text-slate-900">OpenAPI schema and interactive explorer</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Browse the full backend schema or use Swagger UI with a service token issued out of band.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api-docs" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-cyan-300 hover:text-cyan-800">Swagger UI <ExternalLink size={13} /></a>
          <a href="/api-openapi.json" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-cyan-300 hover:text-cyan-800">OpenAPI JSON <ExternalLink size={13} /></a>
        </div>
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <h2 className="font-semibold text-amber-950">Integration boundary</h2>
        <p className="mt-2 text-sm leading-6 text-amber-900">
          Aegis and Agentic-RAG may return knowledge passages and citations to Nexus.
          Nexus remains the system of record for order state. A citation is supporting context,
          not policy authorization; refunds, cancellations, and other protected writes remain
          subject to Nexus business rules and human approval.
        </p>
      </section>
    </main>
  );
}

export default function ApiReferencePage() {
  return (
    <RequireAuth>
      <ApiReferenceContent />
    </RequireAuth>
  );
}
