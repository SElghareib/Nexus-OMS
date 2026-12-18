import type { Metadata } from 'next';

import { AuthProvider } from '@/components/providers';
import { SiteHeader } from '@/components/site-header';

import './globals.css';

export const metadata: Metadata = {
  title: 'Nexus OMS — Controlled Agent Operations',
  description: 'AI-assisted order management with human approval, audit trails, and role-based access.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 antialiased">
        <AuthProvider>
          <SiteHeader />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
