'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';

import { useAuth } from '@/components/providers';

const demoUsers = [
  { role: 'Administrator', email: 'admin@nexus.dev', password: 'NexusAdmin123!' },
  { role: 'Operator', email: 'operator@nexus.dev', password: 'NexusOperator123!' },
  { role: 'Viewer', email: 'viewer@nexus.dev', password: 'NexusViewer123!' },
];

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
    <main className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-[1.1fr_0.9fr]">
      <section className="hidden bg-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-cyan-300">Agent operations, under control</p>
          <h1 className="mt-6 max-w-xl text-5xl font-semibold leading-tight tracking-tight">
            Automation that knows when to ask for help.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-slate-300">
            Nexus OMS combines transactional order operations with explainable agent plans, role-based access, and human approval for high-risk actions.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {['Policy-controlled tools', 'Persistent approvals', 'Complete audit trails'].map((item) => (
            <div key={item} className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-slate-200">{item}</div>
          ))}
        </div>
      </section>
      <section className="flex items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-md">
          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/60">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-700">Secure access</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Sign in to Nexus</h2>
            <p className="mt-2 text-sm text-slate-500">Use a seeded demo identity to explore the workflow.</p>
            <form onSubmit={handleSubmit} className="mt-8 space-y-5">
              <label className="block text-sm font-medium text-slate-700">
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
                  required
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
                  required
                />
              </label>
              {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                {submitting ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
          </div>
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Demo identities</p>
            <div className="mt-3 space-y-2">
              {demoUsers.map((demo) => (
                <button
                  key={demo.email}
                  onClick={() => { setEmail(demo.email); setPassword(demo.password); }}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-left text-sm hover:border-cyan-400 hover:bg-cyan-50"
                >
                  <span><span className="font-medium text-slate-800">{demo.role}</span><span className="ml-2 text-slate-500">{demo.email}</span></span>
                  <span className="text-cyan-700">Use</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
