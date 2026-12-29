import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Wrench,
  RefreshCw,
  LogOut,
  Search,
  AlertTriangle,
  ClipboardList,
  Clock,
  PlayCircle,
  Flame,
  ChevronLeft,
  ChevronRight,
  FilterX,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { getSummary, listTickets } from '../api.js';
import { DEFAULT_OPTIONS, PriorityBadge, RoleBadge, StatusBadge, formatDateTime } from '../components/Badges.jsx';
import { TicketDrawer } from '../components/TicketDrawer.jsx';

const PAGE_SIZE = 20;

export function Dashboard({ user, onLogout, onUnauthorized }) {
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [summary, setSummary] = useState({
    total: 0,
    byStatus: { aberto: 0, em_andamento: 0, aguardando: 0, concluido: 0, cancelado: 0 },
    criticosAbertos: 0,
    altasAbertas: 0,
  });
  const [tickets, setTickets] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);

  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [category, setCategory] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  const reqIdRef = useRef(0);
  const canEdit = user.role === 'operador' || user.role === 'admin';

  useEffect(() => {
    const timer = setTimeout(() => {
      setOffset(0);
      setSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadSummary = useCallback(async () => {
    const data = await getSummary();
    setSummary(data.summary);
    if (data.options) setOptions(data.options);
  }, []);

  const loadTickets = useCallback(async () => {
    const currentId = ++reqIdRef.current;
    const data = await listTickets({ status, priority, category, search, limit: PAGE_SIZE, offset });
    if (currentId !== reqIdRef.current) return;
    setTickets(data.items);
    setTotal(data.total);
  }, [status, priority, category, search, offset]);

  const refreshAll = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        await Promise.all([loadSummary(), loadTickets()]);
      } catch (err) {
        if (err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(err.message || 'Não foi possível carregar os chamados.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [loadSummary, loadTickets, onUnauthorized],
  );

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  function clearFilters() {
    setStatus('');
    setPriority('');
    setCategory('');
    setSearchInput('');
    setSearch('');
    setOffset(0);
  }

  function applyQuickFilter(next) {
    setStatus(next.status ?? '');
    setPriority(next.priority ?? '');
    setCategory(next.category ?? '');
    setOffset(0);
  }

  async function handleTicketUpdated(updated) {
    setSelected(updated);
    setTickets((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    try {
      await Promise.all([loadSummary(), loadTickets()]);
    } catch (err) {
      if (err.status === 401) onUnauthorized();
    }
  }

  const hasFilters = Boolean(status || priority || category || search);
  const startItem = total === 0 ? 0 : offset + 1;
  const endItem = Math.min(offset + tickets.length, total);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-slate-900">Teela</h1>
              <p className="text-xs text-slate-500">Painel de Manutenção</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-slate-800">{user.name}</p>
              <div className="flex justify-end mt-0.5">
                <RoleBadge role={user.role} />
              </div>
            </div>

            <button
              type="button"
              onClick={() => refreshAll({ silent: true })}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              title="Atualizar dados"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Atualizar</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-red-700"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        {summary.criticosAbertos > 0 && (
          <div className="flex flex-col gap-3 rounded-2xl bg-red-600 px-5 py-4 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold">
                  {summary.criticosAbertos === 1
                    ? '1 chamado crítico em aberto exige atenção imediata'
                    : `${summary.criticosAbertos} chamados críticos em aberto exigem atenção imediata`}
                </p>
                <p className="text-xs text-red-100">
                  Priorize ocorrências de segurança registradas pelo atendimento emergencial.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => applyQuickFilter({ priority: 'critica' })}
              className="shrink-0 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              Ver críticos
            </button>
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <button
            type="button"
            onClick={clearFilters}
            className="rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 transition hover:ring-teal-300"
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Total</span>
              <ClipboardList className="h-4 w-4" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{summary.total}</p>
          </button>

          <button
            type="button"
            onClick={() => applyQuickFilter({ status: 'aberto' })}
            className="rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 transition hover:ring-emerald-300"
          >
            <div className="flex items-center justify-between text-emerald-700">
              <span className="text-xs font-medium">Abertos</span>
              <Clock className="h-4 w-4" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{summary.byStatus.aberto}</p>
          </button>

          <button
            type="button"
            onClick={() => applyQuickFilter({ status: 'em_andamento' })}
            className="rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 transition hover:ring-indigo-300"
          >
            <div className="flex items-center justify-between text-indigo-700">
              <span className="text-xs font-medium">Em andamento</span>
              <PlayCircle className="h-4 w-4" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{summary.byStatus.em_andamento}</p>
          </button>

          <button
            type="button"
            onClick={() => applyQuickFilter({ priority: 'critica' })}
            className="rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 transition hover:ring-red-300"
          >
            <div className="flex items-center justify-between text-red-600">
              <span className="text-xs font-medium">Críticos abertos</span>
              <Flame className="h-4 w-4" />
            </div>
            <p className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900">{summary.criticosAbertos}</span>
              <span className="text-xs text-slate-500">({summary.altasAbertas} altas)</span>
            </p>
          </button>
        </section>

        <section className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar por protocolo, local, equipamento ou descrição..."
                className="block w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={status}
                onChange={(e) => { setOffset(0); setStatus(e.target.value); }}
                aria-label="Filtrar por status"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              >
                <option value="">Todos os status</option>
                {options.statuses.map((s) => (
                  <option key={s} value={s}>{options.statusLabels[s] || s}</option>
                ))}
              </select>

              <select
                value={priority}
                onChange={(e) => { setOffset(0); setPriority(e.target.value); }}
                aria-label="Filtrar por prioridade"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              >
                <option value="">Todas as prioridades</option>
                {options.priorities.map((p) => (
                  <option key={p} value={p}>{options.priorityLabels[p] || p}</option>
                ))}
              </select>

              <select
                value={category}
                onChange={(e) => { setOffset(0); setCategory(e.target.value); }}
                aria-label="Filtrar por categoria"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              >
                <option value="">Todas as categorias</option>
                {options.categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  <FilterX className="h-4 w-4" />
                  Limpar
                </button>
              )}
            </div>
          </div>

          {error && (
            <div role="alert" className="m-4 flex items-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-inset ring-red-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Protocolo</th>
                  <th className="px-4 py-3">Ocorrência</th>
                  <th className="px-4 py-3">Categoria</th>
                  <th className="px-4 py-3">Prioridade</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Atualizado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                      <span className="inline-flex items-center gap-2 text-sm">
                        <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                        Carregando chamados...
                      </span>
                    </td>
                  </tr>
                ) : tickets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center">
                      <p className="text-sm font-medium text-slate-700">Nenhum chamado encontrado</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {hasFilters ? 'Tente ajustar ou limpar os filtros aplicados.' : 'Os chamados abertos pelo WhatsApp aparecerão aqui.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  tickets.map((t) => {
                    const isCriticalOpen =
                      t.priority === 'critica' && !['concluido', 'cancelado'].includes(t.status);
                    return (
                      <tr
                        key={t.id}
                        onClick={() => setSelected(t)}
                        className={`cursor-pointer transition hover:bg-slate-50 ${
                          isCriticalOpen ? 'border-l-4 border-l-red-500 bg-red-50/30' : ''
                        }`}
                      >
                        <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-slate-900">
                          {t.protocol}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-slate-900">
                            {t.location} · <span className="font-normal text-slate-600">{t.equipment}</span>
                          </p>
                          <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-slate-500">{t.description}</p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">{t.category}</td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <PriorityBadge priority={t.priority} labels={options.priorityLabels} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <StatusBadge status={t.status} labels={options.statusLabels} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">
                          {formatDateTime(t.updatedAt)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Mostrando <strong className="font-semibold text-slate-900">{startItem}–{endItem}</strong> de{' '}
              <strong className="font-semibold text-slate-900">{total}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(o - PAGE_SIZE, 0))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Anterior
              </button>
              <button
                type="button"
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => setOffset((o) => o + PAGE_SIZE)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Próxima
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {selected && (
        <TicketDrawer
          ticket={selected}
          options={options}
          canEdit={canEdit}
          onClose={() => setSelected(null)}
          onUpdated={handleTicketUpdated}
          onUnauthorized={onUnauthorized}
        />
      )}
    </div>
  );
}