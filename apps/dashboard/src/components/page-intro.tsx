import type { ReactNode } from 'react';

interface PageIntroProps {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
  aside?: ReactNode;
}

export function PageIntro({
  eyebrow,
  title,
  description,
  actions,
  aside,
}: PageIntroProps) {
  return (
    <section className="rounded-[30px] border border-white/8 bg-[linear-gradient(180deg,rgba(22,26,35,0.94),rgba(16,19,27,0.98))] p-6 shadow-[0_16px_40px_rgba(0,0,0,0.18)] md:p-8">
      <div className="flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-4xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-slate-500">
            {eyebrow}
          </p>
          <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-[-0.05em] text-white md:text-4xl">
            {title}
          </h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400 md:text-base">
            {description}
          </p>
          {actions ? <div className="mt-6 flex flex-wrap gap-3">{actions}</div> : null}
        </div>

        {aside ? <div className="relative xl:max-w-sm">{aside}</div> : null}
      </div>
    </section>
  );
}
