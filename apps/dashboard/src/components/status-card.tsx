interface StatusCardProps {
  title: string;
  value: string;
  description: string;
}

export const StatusCard = ({ title, value, description }: StatusCardProps) => {
  return (
    <article className="rounded-[22px] border border-white/8 bg-white/[0.04] p-5 shadow-[0_10px_24px_rgba(0,0,0,0.16)]">
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">{title}</p>
      <p className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-white">{value}</p>
      <p className="mt-3 text-sm leading-6 text-slate-400">{description}</p>
    </article>
  );
};
