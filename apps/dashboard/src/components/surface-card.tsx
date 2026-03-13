import type { ReactNode } from 'react';

interface SurfaceCardProps {
  children: ReactNode;
  className?: string;
  tone?: 'default' | 'accent' | 'pixel';
}

const toneClassName: Record<NonNullable<SurfaceCardProps['tone']>, string> = {
  default:
    'border-white/8 bg-[linear-gradient(180deg,rgba(22,26,35,0.92),rgba(16,19,27,0.98))] shadow-[0_16px_38px_rgba(0,0,0,0.18)]',
  accent:
    'border-sky-300/14 bg-[linear-gradient(160deg,rgba(20,31,42,0.94),rgba(14,18,27,0.98))] shadow-[0_18px_42px_rgba(0,0,0,0.2)]',
  pixel:
    'border-white/8 bg-[linear-gradient(180deg,rgba(20,20,18,0.98),rgba(11,11,9,0.98))] shadow-[0_16px_36px_rgba(0,0,0,0.32)]',
};

export function SurfaceCard({
  children,
  className = '',
  tone = 'default',
}: SurfaceCardProps) {
  return (
    <section
      className={`rounded-[28px] border p-5 backdrop-blur-xl md:p-6 ${toneClassName[tone]} ${className}`.trim()}
    >
      {children}
    </section>
  );
}
