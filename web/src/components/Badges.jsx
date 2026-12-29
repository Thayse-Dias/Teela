export const DEFAULT_OPTIONS = {
  categories: ['Elétrica', 'Hidráulica', 'Climatização', 'Civil', 'Equipamentos', 'Outros'],
  priorities: ['baixa', 'media', 'alta', 'critica'],
  priorityLabels: { baixa: 'Baixa', media: 'Média', alta: 'Alta', critica: 'Crítica' },
  statuses: ['aberto', 'em_andamento', 'aguardando', 'concluido', 'cancelado'],
  statusLabels: {
    aberto: 'Aberto',
    em_andamento: 'Em andamento',
    aguardando: 'Aguardando peça/terceiro',
    concluido: 'Concluído',
    cancelado: 'Cancelado',
  },
};

const PRIORITY_STYLES = {
  baixa: 'bg-slate-100 text-slate-700 ring-slate-200',
  media: 'bg-sky-50 text-sky-700 ring-sky-200',
  alta: 'bg-amber-50 text-amber-800 ring-amber-200',
  critica: 'bg-red-50 text-red-700 ring-red-200 font-semibold',
};

const STATUS_STYLES = {
  aberto: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  em_andamento: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  aguardando: 'bg-amber-50 text-amber-800 ring-amber-200',
  concluido: 'bg-slate-100 text-slate-600 ring-slate-200',
  cancelado: 'bg-rose-50 text-rose-700 ring-rose-200',
};

const ROLE_LABELS = {
  leitor: 'Leitor',
  operador: 'Operador',
  admin: 'Admin',
};

export function PriorityBadge({ priority, labels = DEFAULT_OPTIONS.priorityLabels }) {
  const style = PRIORITY_STYLES[priority] || PRIORITY_STYLES.media;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style}`}>
      {priority === 'critica' && (
        <span className="h-1.5 w-1.5 rounded-full bg-red-600 animate-pulse" aria-hidden="true" />
      )}
      {labels[priority] || priority}
    </span>
  );
}

export function StatusBadge({ status, labels = DEFAULT_OPTIONS.statusLabels }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.aberto;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style}`}>
      {labels[status] || status}
    </span>
  );
}

export function RoleBadge({ role }) {
  return (
    <span className="inline-flex items-center rounded-md bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700 ring-1 ring-inset ring-teal-200">
      {ROLE_LABELS[role] || role}
    </span>
  );
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}