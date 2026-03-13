'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

interface DashboardShellProps {
  children: ReactNode;
}

const navigation = [
  { href: '/', label: 'Dashboard' },
  { href: '/jarvis', label: 'JARVIS' },
  { href: '/escritorio', label: 'Escritorio' },
  { href: '/missions', label: 'Missoes' },
  { href: '/jobs', label: 'Jobs' },
  { href: '/handoffs', label: 'Handoffs' },
  { href: '/teams', label: 'Times' },
  { href: '/stores', label: 'Lojas' },
  { href: '/oportunidades', label: 'Oportunidades' },
  { href: '/criacoes', label: 'Criacoes' },
];

const quickLinks = [
  { href: '/rafael/new', label: 'Nova oportunidade' },
  { href: '/caio/new', label: 'Nova criacao' },
];

const isActive = (pathname: string, href: string) => {
  if (href === '/') {
    return pathname === '/';
  }

  return pathname === href || pathname.startsWith(`${href}/`);
};

export function DashboardShell({ children }: DashboardShellProps) {
  const pathname = usePathname();
  const isOfficeRoute = pathname === '/escritorio' || pathname.startsWith('/escritorio/');
  const isJarvisRoute = pathname === '/jarvis' || pathname.startsWith('/jarvis/');

  if (isOfficeRoute) {
    return <div className="min-h-screen bg-[#0b0e14] text-slate-100">{children}</div>;
  }

  if (isJarvisRoute) {
    return <div className="min-h-screen bg-[#07101d] text-slate-100">{children}</div>;
  }

  return (
    <div className="min-h-screen bg-app text-slate-100">
      <div className="relative mx-auto grid min-h-screen max-w-[1480px] grid-cols-1 gap-6 px-4 py-4 lg:grid-cols-[220px_minmax(0,1fr)] lg:px-6 lg:py-6">
        <aside className="hidden lg:flex lg:flex-col">
          <div className="glass-shell sticky top-6 flex h-[calc(100vh-3rem)] flex-col rounded-[28px] border border-white/8 p-4">
            <div className="px-2 pb-5">
              <p className="text-[10px] font-medium uppercase tracking-[0.34em] text-slate-500">
                GS Group
              </p>
              <h1 className="mt-3 text-xl font-semibold tracking-[-0.04em] text-white">
                Operacao
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                Navegacao limpa e leitura operacional por padrao.
              </p>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto px-1 pb-5">
              {navigation.map((item) => {
                const active = isActive(pathname, item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 rounded-[18px] px-3 py-3 text-sm transition ${
                      active
                        ? 'bg-white/[0.08] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]'
                        : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-sky-300' : 'bg-slate-700'}`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="border-t border-white/8 px-1 pt-4">
              <div className="grid gap-2">
                {quickLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="rounded-[16px] border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <div className="flex min-h-screen flex-col gap-4">
          <header className="glass-shell sticky top-4 z-20 rounded-[24px] border border-white/8 px-4 py-3 lg:hidden">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.34em] text-slate-500">GS Group</p>
                <p className="text-sm text-white">Operacao</p>
              </div>
              <Link
                href="/jarvis"
                className="rounded-full border border-white/10 px-4 py-2 text-xs text-slate-200"
              >
                JARVIS
              </Link>
            </div>
            <nav className="hide-scrollbar mt-4 flex gap-2 overflow-x-auto pb-1">
              {navigation.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`whitespace-nowrap rounded-full border px-3 py-2 text-xs transition ${
                      active
                        ? 'border-white/12 bg-white/[0.08] text-white'
                        : 'border-white/10 bg-white/[0.02] text-slate-400 hover:bg-white/[0.05] hover:text-white'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </header>

          <main className="flex-1">{children}</main>
        </div>
      </div>
    </div>
  );
}
