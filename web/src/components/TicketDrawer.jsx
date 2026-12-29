import { useEffect, useState } from 'react';
import {
  X,
  Phone,
  Clock,
  AlertTriangle,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Lock,
  MapPin,
  Wrench,
} from 'lucide-react';
import { updateTicket } from '../api.js';
import { PriorityBadge, StatusBadge, formatDateTime } from './Badges.jsx';

export function TicketDrawer({ ticket, options, canEdit, onClose, onUpdated, onUnauthorized }) {
  const [form, setForm] = useState({
    status: ticket.status,
    priority: ticket.priority,
    category: ticket.category,
    location: ticket.location || '',
    equipment: ticket.equipment || '',
    description: ticket.description || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    setForm({
      status: ticket.status,
      priority: ticket.priority,
      category: ticket.category,
      location: ticket.location || '',
      equipment: ticket.equipment || '',
      description: ticket.description || '',
    });
    setError('');
    setSuccess('');
  }, [ticket]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  function getChanges() {
    const changes = {};
    if (form.status !== ticket.status) changes.status = form.status;
    if (form.priority !== ticket.priority) changes.priority = form.priority;
    if (form.category !== ticket.category) changes.category = form.category;
    if (form.location.trim() !== (ticket.location || '')) changes.location = form.location.trim();
    if (form.equipment.trim() !== (ticket.equipment || '')) changes.equipment = form.equipment.trim();
    if (form.description.trim() !== (ticket.description || '')) changes.description = form.description.trim();
    return changes;
  }

  const hasChanges = Object.keys(getChanges()).length > 0;
  const isCriticalOpen =
    ticket.priority === 'critica' && !['concluido', 'cancelado'].includes(ticket.status);

  async function handleSave(event) {
    event.preventDefault();
    const changes = getChanges();
    if (Object.keys(changes).length === 0) return;

    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const data = await updateTicket(ticket.id, changes);
      setSuccess('Alterações salvas com sucesso.');
      onUpdated(data.ticket);
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err.message || 'Erro ao atualizar o chamado.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`Chamado ${ticket.protocol}`}>
      <div className="fixed inset-0 bg-slate-900/40" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-slate-900">{ticket.protocol}</span>
              <PriorityBadge priority={ticket.priority} labels={options.priorityLabels} />
              <StatusBadge status={ticket.status} labels={options.statusLabels} />
            </div>
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="h-3.5 w-3.5" />
              Aberto em {formatDateTime(ticket.createdAt)} · Atualizado em {formatDateTime(ticket.updatedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Fechar painel"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {isCriticalOpen && (
              <div className="flex items-start gap-2.5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-inset ring-red-200">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" />
                <div>
                  <p className="font-semibold">Chamado crítico / emergencial</p>
                  <p className="mt-0.5 text-xs text-red-700">
                    Confirme o local e o equipamento com a equipe e priorize o atendimento.
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3 text-sm ring-1 ring-inset ring-slate-200">
              <div className="flex items-center gap-2 text-slate-700">
                <Phone className="h-4 w-4 text-slate-400" />
                <span className="font-medium">Solicitante:</span>
                <span className="font-mono text-xs">{ticket.requesterPhone}</span>
              </div>
              {ticket.priorityReason && (
                <span className="text-xs text-slate-500">
                  Motivo da prioridade: {ticket.priorityReason}
                </span>
              )}
            </div>

            {!canEdit && (
              <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-2.5 text-xs text-slate-600 ring-1 ring-inset ring-slate-200">
                <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>Seu perfil (Leitor) permite apenas consultar chamados. O telefone fica mascarado (LGPD).</span>
              </div>
            )}

            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700 ring-1 ring-inset ring-red-200">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 ring-1 ring-inset ring-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{success}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="drawer-status" className="block text-xs font-medium text-slate-700 mb-1">
                  Status
                </label>
                <select
                  id="drawer-status"
                  disabled={!canEdit}
                  value={form.status}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                  className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-50 disabled:text-slate-600"
                >
                  {options.statuses.map((s) => (
                    <option key={s} value={s}>{options.statusLabels[s] || s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="drawer-priority" className="block text-xs font-medium text-slate-700 mb-1">
                  Prioridade
                </label>
                <select
                  id="drawer-priority"
                  disabled={!canEdit}
                  value={form.priority}
                  onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
                  className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-50 disabled:text-slate-600"
                >
                  {options.priorities.map((p) => (
                    <option key={p} value={p}>{options.priorityLabels[p] || p}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="drawer-category" className="block text-xs font-medium text-slate-700 mb-1">
                Categoria
              </label>
              <select
                id="drawer-category"
                disabled={!canEdit}
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-50 disabled:text-slate-600"
              >
                {options.categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="drawer-location" className="flex items-center gap-1 text-xs font-medium text-slate-700 mb-1">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" /> Local
                </label>
                <input
                  id="drawer-location"
                  type="text"
                  maxLength={200}
                  disabled={!canEdit}
                  value={form.location}
                  onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                  className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-50 disabled:text-slate-600"
                />
              </div>

              <div>
                <label htmlFor="drawer-equipment" className="flex items-center gap-1 text-xs font-medium text-slate-700 mb-1">
                  <Wrench className="h-3.5 w-3.5 text-slate-400" /> Equipamento
                </label>
                <input
                  id="drawer-equipment"
                  type="text"
                  maxLength={200}
                  disabled={!canEdit}
                  value={form.equipment}
                  onChange={(e) => setForm((f) => ({ ...f, equipment: e.target.value }))}
                  className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-50 disabled:text-slate-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="drawer-description" className="block text-xs font-medium text-slate-700 mb-1">
                Descrição do problema
              </label>
              <textarea
                id="drawer-description"
                rows={4}
                maxLength={2000}
                disabled={!canEdit}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-50 disabled:text-slate-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/70"
            >
              Fechar
            </button>
            {canEdit && (
              <button
                type="submit"
                disabled={saving || !hasChanges}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {saving ? 'Salvando...' : 'Salvar alterações'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}