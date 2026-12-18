'use client';

import type { Metadata } from 'next';
import Link from 'next/link';
import { useAuth } from '@/components/providers';
import { ArrowRight, Bot, CheckCircle2, Database, GitBranch, ShieldCheck } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Nexus OMS — Portfolio Case Study',
  description: 'A senior-level case study in controlled agent automation, transactional order integrity, and human-in-the-loop approvals.',
};

const decisions = [
  { title: 'Modular monolith', detail: 'Kept order, approval, and audit writes atomic while isolating the replaceable planner.' },
  { title: 'Policy over prompts', detail: 'The server registry—not the model—decides which tools exist and which actions require approval.' },
  { title: 'Decimal money', detail: 'PostgreSQL NUMERIC and Python Decimal eliminate floating-point financial drift.' },
  { title: 'Durable approvals', detail: 'Pending actions persist with exact parameters and resume safely after an administrator decision.' },
];

const evidence = [
  { value: '13+', label: 'backend tests' },
  { value: '8', label: 'database tables' },
  { value: '3', label: 'authorization roles' },
  { value: '100%', label: 'server-priced orders' },
];

export default function CaseStudyPage() {
  const { user } = useAuth();
  const demoHref = user ? '/' : '/login';
  const demoLabel = user ? 'Return to command center' : 'Open live demo';
  return (
    <main>
      <section className="relative overflow-hidden bg-slate-950 px-4 py-20 text-white sm:px-6 lg:px-8 lg:py-28">
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative mx-auto max-w-5xl">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-cyan-300">Portfolio case study · Full-stack systems</p>
          <h1 className="mt-6 max-w-4xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">Nexus OMS: automation that knows when to ask for help.</h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-300">An order management platform where an agent can investigate exceptions and propose writes—but cannot bypass policy, inventory rules, or human approval.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={demoHref} className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300">{demoLabel} <ArrowRight size={16} /></Link>
            <a href="https://github.com/SElghareib/Nexus-OMS" className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10">View source</a>
          </div>
          <div className="mt-14 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {evidence.map((item) => (
              <div key={item.label} className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
                <p className="text-2xl font-semibold text-white">{item.value}</p>
                <p className="mt-1 text-xs uppercase tracking-wider text-slate-400">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-700">The problem</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">Agent demos usually stop before the hard part.</h2>
          </div>
          <div className="space-y-4 text-slate-600">
            <p>Order exceptions are expensive because they combine investigation, judgment, and operational risk. An agent can shorten the investigation, but refunds and cancellations cannot be treated like ordinary autocomplete.</p>
            <p>Nexus OMS makes the boundary explicit: the planner proposes, application policy authorizes, registered tools execute, and high-risk writes wait for a human decision.</p>
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-700">Engineering decisions</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">Simple architecture. Serious invariants.</h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {decisions.map((decision, index) => (
              <article key={decision.title} className="rounded-2xl border border-slate-200 p-6">
                <span className="text-xs font-semibold text-cyan-700">0{index + 1}</span>
                <h3 className="mt-3 text-lg font-semibold text-slate-950">{decision.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{decision.detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-700">System design</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">A clear trust boundary, not a diagram full of boxes.</h2>
          <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/architecture.svg" alt="Nexus OMS system architecture and approval boundary" className="w-full" />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-3">
          {[
            { icon: Bot, title: 'Explainable agent flow', detail: 'Every plan step, tool result, approval, and failure is persisted and visualized.' },
            { icon: Database, title: 'Transactional integrity', detail: 'Pricing, inventory, idempotency, and state transitions are enforced in PostgreSQL.' },
            { icon: ShieldCheck, title: 'Human-controlled risk', detail: 'Admins approve exact stored actions; rejection performs no write and remains auditable.' },
          ].map((item) => (
            <article key={item.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-cyan-50 text-cyan-700"><item.icon size={20} /></span>
              <h3 className="mt-5 text-lg font-semibold text-slate-950">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-slate-100 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-700">Product evidence</p><h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">Built to be demonstrated, not just described.</h2></div>
            <GitBranch className="hidden text-slate-400 sm:block" size={36} />
          </div>
          <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/screenshots/dashboard.png" alt="Nexus OMS operations dashboard" className="w-full" />
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5"><CheckCircle2 className="text-emerald-600" size={18} /><p className="mt-2 text-sm text-slate-600">PostgreSQL CI validates migrations, seed data, and domain invariants.</p></div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5"><CheckCircle2 className="text-emerald-600" size={18} /><p className="mt-2 text-sm text-slate-600">Structured logs, readiness probes, and Prometheus metrics support operations.</p></div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6">
        <h2 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">See the full approval loop in under two minutes.</h2>
        <p className="mx-auto mt-4 max-w-2xl text-slate-600">Sign in as an operator, investigate a stuck order, propose a cancellation, then approve or reject it as an administrator.</p>
        <Link href={demoHref} className="mt-8 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800">{user ? "Return to your workspace" : "Launch the demo"} <ArrowRight size={16} /></Link>
      </section>
    </main>
  );
}
