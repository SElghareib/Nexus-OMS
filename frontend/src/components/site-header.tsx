'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useAuth } from '@/components/providers';

const links = [
  { href: '/', label: 'Dashboard' },
  { href: '/dashboard', label: 'Orders' },
  { href: '/agent-flow', label: 'Agent Flow' },
  { href: '/approvals', label: 'Approvals', roles: ['admin'] },
  { href: '/integrations', label: 'Integrations', roles: ['admin'] },
  { href: '/case-study', label: 'Case Study' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  // The sign-in screen is a standalone entry point, not part of the app shell.
  if (pathname === '/login') return null;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/95 text-white backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          <Link href="/" className="flex shrink-0 items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-cyan-400 text-sm font-black text-slate-950">N</span>
            <span className="text-lg font-semibold tracking-tight">Nexus OMS</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {links.filter((link) => !link.roles || (user && link.roles.includes(user.role))).map((link) => (
              <Link key={link.href} href={link.href} className={`rounded-lg px-3 py-2 text-sm transition ${pathname === link.href ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            {user ? (
              <>
                <div className="hidden text-right sm:block">
                  <p className="text-sm font-medium">{user.full_name}</p>
                  <p className="text-xs uppercase tracking-wider text-cyan-300">{user.role}</p>
                </div>
                <button onClick={logout} className="rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10">Sign out</button>
              </>
            ) : (
              <Link href="/login" className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300">Sign in</Link>
            )}
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto pb-2 md:hidden">
          {links.filter((link) => !link.roles || (user && link.roles.includes(user.role))).map((link) => (
            <Link key={link.href} href={link.href} className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs ${pathname === link.href ? 'bg-white/10 text-white' : 'text-slate-400'}`}>{link.label}</Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
