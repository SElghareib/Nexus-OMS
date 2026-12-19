'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useAuth } from '@/components/providers';

const links = [
  { href: '/', label: 'Dashboard' },
  { href: '/dashboard', label: 'Orders' },
  { href: '/agent-flow', label: 'Investigations' },
  { href: '/approvals', label: 'Approvals', roles: ['admin'] },
  { href: '/integrations', label: 'Integrations', roles: ['admin'] },
  { href: '/case-study', label: 'Case study' },
];

function isActivePath(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const visibleLinks = links.filter((link) => !link.roles || (user && link.roles.includes(user.role)));

  // Authentication remains a focused entry flow; the application chrome starts after sign-in.
  if (pathname === '/login') return null;

  return (
    <header className="nexus-site-header">
      <div className="nexus-site-header__inner">
        <Link href="/" className="nexus-brand" aria-label="Nexus OMS home">
          <span className="nexus-brand__mark" aria-hidden="true">N</span>
          <span className="nexus-brand__copy">
            <strong>Nexus OMS</strong>
            <small>Order operations</small>
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="nexus-primary-nav">
          {visibleLinks.map((link) => {
            const active = isActivePath(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className="nexus-nav-link"
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="nexus-account">
          {user ? (
            <>
              <div className="nexus-account-details">
                <strong>{user.full_name}</strong>
                <small>{user.role}</small>
              </div>
              <button type="button" onClick={logout} aria-label="Sign out" className="nexus-account-action">
                Sign out
              </button>
            </>
          ) : (
            <Link href="/login" className="nexus-account-action">Sign in</Link>
          )}
        </div>
      </div>

      <nav aria-label="Mobile navigation" className="nexus-mobile-nav">
        {visibleLinks.map((link) => {
          const active = isActivePath(pathname, link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? 'page' : undefined}
              className="nexus-nav-link"
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
