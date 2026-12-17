'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useAuth } from '@/components/providers';

const links = [
  { href: '/', label: 'Dashboard' },
  { href: '/dashboard', label: 'Orders' },
  { href: '/agent-flow', label: 'Agent Flow' },
  { href: '/approvals', label: 'Approvals', roles: ['admin', 'operator'] },
  { href: '/case-study', label: 'Case Study' },
];

function isActivePath(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const visibleLinks = links.filter((link) => !link.roles || (user && link.roles.includes(user.role)));

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/95 text-white shadow-sm shadow-slate-950/10 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-3 sm:gap-4">
          <Link href="/" className="flex shrink-0 items-center gap-3" aria-label="Nexus OMS home">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-cyan-400 text-sm font-black text-slate-950">N</span>
            <span className="text-base font-semibold tracking-tight sm:text-lg">Nexus OMS</span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            {visibleLinks.map((link) => {
              const active = isActivePath(pathname, link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-lg px-3 py-2 text-sm font-medium transition ${active ? 'bg-white/10 text-white shadow-inner shadow-white/5' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {user ? (
              <>
                <div className="hidden text-right sm:block">
                  <p className="max-w-40 truncate text-sm font-medium">{user.full_name}</p>
                  <p className="text-[11px] uppercase tracking-wider text-cyan-300">{user.role}</p>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  aria-label="Sign out"
                  className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-white/25 hover:bg-white/10 sm:text-sm"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link href="/login" className="rounded-lg bg-cyan-400 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-300 sm:px-4 sm:text-sm">Sign in</Link>
            )}
          </div>
        </div>

        <nav aria-label="Mobile navigation" className="mobile-nav flex gap-1 overflow-x-auto pb-2 md:hidden">
          {visibleLinks.map((link) => {
            const active = isActivePath(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition ${active ? 'border-cyan-300/20 bg-white/10 text-white' : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-white'}`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
