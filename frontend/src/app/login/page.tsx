'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';

import { useAuth } from '@/components/providers';

const demoUsers = [
  { role: 'Administrator', email: 'admin@nexus.dev', password: 'NexusAdmin123!', description: 'Reviews and decides high-risk actions' },
  { role: 'Operator', email: 'operator@nexus.dev', password: 'NexusOperator123!', description: 'Investigates orders and starts agent tasks' },
  { role: 'Viewer', email: 'viewer@nexus.dev', password: 'NexusViewer123!', description: 'Explores operational data read-only' },
];

const workflow = [
  { number: '01', title: 'Investigate', detail: 'An operator asks the agent to inspect a stuck order and gather context.' },
  { number: '02', title: 'Pause at risk', detail: 'The policy-controlled tool layer blocks sensitive writes and saves the exact proposed action.' },
  { number: '03', title: 'Human decides', detail: 'An administrator approves or rejects. The outcome and execution trace remain auditable.' },
];

const capabilities = ['Order and inventory workflows', 'Explainable agent execution traces', 'Role-based access and durable approvals', 'Transactional writes and audit history'];

export default function LoginPage() {
  const router = useRouter();
  const { user, login } = useAuth();
  const [email, setEmail] = useState('operator@nexus.dev');
  const [password, setPassword] = useState('NexusOperator123!');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) router.replace('/');
  }, [user, router]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login({ email, password });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-slate-50 lg:grid-cols-[1.12fr_0.88fr]">
      <section className="relative flex min-h-[560px] flex-col overflow-hidden bg-slate-950 px-6 py-10 text-white sm:px-10 sm:py-12 lg:min-h-screen lg:px-14 lg:py-14 xl:px-20">
        <div className="pointer-events-none absolute -right-32 top-24 h-96 w-96 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -left-32 bottom-10 h-80 w-80 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-400 font-bold text-slate-950">N</span>
            <span className="text-lg font-semibold tracking-tight">Nexus OMS</span>
            <span className="ml-auto rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-200">Interactive demo</span>
          </div>

          <div className="my-10 sm:my-14 lg:my-auto lg:py-12">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-cyan-300">AI-assisted order operations</p>
            <h1 className="mt-5 max-w-2xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl xl:text-6xl">
              Let agents investigate. Keep people in control.
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
              Nexus OMS is an order management platform with a controlled AI agent workflow. It helps teams investigate stuck orders and propose actions, while application policies—not the model—enforce business rules and prevent high-risk changes from happening without human approval.
            </p>

            <div className="mt-9 grid gap-3 sm:grid-cols-3">
              {workflow.map((step) => (
                <article key={step.number} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                  <p className="text-xs font-bold tracking-widest text-cyan-300">{step.number}</p>
                  <h2 className="mt-3 text-sm font-semibold text-white">{step.title}</h2>
                  <p className="mt-2 text-xs leading-5 text-slate-400">{step.detail}</p>
                </article>
              ))}
            </div>
          </div>

          <div className="relative border-t border-white/10 pt-6">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">What the platform demonstrates</p>
            <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {capabilities.map((item) => (
                <div key={item} className="flex items-start gap-2 text-xs leading-5 text-slate-300">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-300" />
                  {item}
                </div>
              ))}
            </div>
            <p className="mt-6 text-[11px] text-slate-500">Built with Next.js · FastAPI · PostgreSQL · Docker</p>
          </div>
        </div>
      </section>

      <section className="flex min-h-[640px] items-center justify-center px-4 py-12 sm:px-8 lg:min-h-screen lg:px-10">
        <div className="w-full max-w-md">
          <div className="mb-8 text-center lg:text-left">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-700">Secure demo access</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Sign in to Nexus</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">Choose a demo role to explore the order workflow and approval controls.</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-8">
            <form onSubmit={handleSubmit} className="space-y-5">
              <label className="block text-sm font-medium text-slate-700">
                Email address
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="username"
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
                  required
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
                  required
                />
              </label>
              {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Signing in...' : 'Sign in to demo'}
              </button>
            </form>
          </div>

          <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Demo identities</p>
              <p className="mt-1 text-xs text-slate-500">Select a role to fill in its demo credentials.</p>
            </div>
            <div className="mt-4 space-y-2">
              {demoUsers.map((demo) => (
                <button
                  key={demo.email}
                  type="button"
                  onClick={() => { setEmail(demo.email); setPassword(demo.password); setError(null); }}
                  aria-pressed={email === demo.email}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left transition ${email === demo.email ? 'border-cyan-400 bg-cyan-50' : 'border-slate-200 hover:border-cyan-300 hover:bg-slate-50'}`}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-800">{demo.role}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">{demo.description}</span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-cyan-700">{email === demo.email ? 'Selected' : 'Use role'}</span>
                </button>
              ))}
            </div>
          </div>
          <p className="mt-5 text-center text-xs leading-5 text-slate-400">Demo credentials are for local evaluation only. Do not use them in production.</p>
        </div>
      </section>
    </main>
  );
}
