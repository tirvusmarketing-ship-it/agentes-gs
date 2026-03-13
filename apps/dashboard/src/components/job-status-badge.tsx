interface JobStatusBadgeProps {
  status: 'queued' | 'running' | 'waiting_review' | 'completed' | 'failed' | 'cancelled';
}

const statusStyles: Record<JobStatusBadgeProps['status'], string> = {
  queued: 'border border-white/10 bg-white/[0.05] text-slate-300',
  running: 'border border-lime-300/20 bg-lime-400/10 text-lime-100',
  waiting_review: 'border border-amber-300/20 bg-amber-400/10 text-amber-100',
  completed: 'border border-emerald-300/20 bg-emerald-400/10 text-emerald-100',
  failed: 'border border-rose-300/20 bg-rose-400/10 text-rose-100',
  cancelled: 'border border-slate-400/20 bg-slate-400/10 text-slate-300'
};

const statusLabel: Record<JobStatusBadgeProps['status'], string> = {
  queued: 'Na fila',
  running: 'Em execucao',
  waiting_review: 'Pronto para revisao',
  completed: 'Concluido',
  failed: 'Falhou',
  cancelled: 'Cancelado'
};

export const JobStatusBadge = ({ status }: JobStatusBadgeProps) => {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] ${statusStyles[status]}`}
    >
      {statusLabel[status]}
    </span>
  );
};
