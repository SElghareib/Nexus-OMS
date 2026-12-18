'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

import { useAuth } from '@/components/providers';

export function CaseStudyActions({ closing = false }: { closing?: boolean }) {
  const { user, loading } = useAuth();
  const href = user ? '/' : '/login';
  const label = loading ? 'Loading demo access' : user ? (closing ? 'Return to your workspace' : 'Return to command center') : closing ? 'Launch the demo' : 'Open live demo';

  return (
    <Link
      href={href}
      aria-disabled={loading}
      className={closing
        ? 'mt-8 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800'
        : 'inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300'}
    >
      {label} <ArrowRight size={16} />
    </Link>
  );
}
