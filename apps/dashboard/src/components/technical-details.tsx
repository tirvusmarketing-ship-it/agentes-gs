import type { ReactNode } from 'react';

interface TechnicalDetailsProps {
  summary?: string;
  children: ReactNode;
}

export function TechnicalDetails({
  summary = 'Ver detalhes tecnicos',
  children,
}: TechnicalDetailsProps) {
  return (
    <details className="group rounded-[24px] border border-white/10 bg-white/[0.03] p-5">
      <summary className="cursor-pointer list-none text-sm font-medium text-slate-200 marker:hidden">
        <span className="inline-flex items-center gap-2">
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-slate-400">
            Modo tecnico
          </span>
          {summary}
        </span>
      </summary>
      <div className="mt-4 border-t border-white/10 pt-4 text-sm text-slate-300">{children}</div>
    </details>
  );
}
