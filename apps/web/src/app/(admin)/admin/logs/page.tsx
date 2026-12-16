'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useAdmin, type AdminAuditLogItem } from '@/hooks/use-admin';
import type { Tenant } from '@/types';

const CATEGORY_LABELS: Record<string, string> = {
  AUTH: 'Autenticação',
  MEMBERS: 'Membros',
  MINISTRIES: 'Ministérios',
  SCHEDULES: 'Escalas',
  BILLING: 'Assinatura & Contrato',
  SECURITY: 'Segurança',
  ADMIN: 'Super Admin',
  LEGACY: 'Sistema',
};

const CATEGORY_COLORS: Record<string, string> = {
  AUTH: 'bg-blue-100 text-blue-800',
  MEMBERS: 'bg-emerald-100 text-emerald-800',
  MINISTRIES: 'bg-purple-100 text-purple-800',
  SCHEDULES: 'bg-amber-100 text-amber-800',
  BILLING: 'bg-indigo-100 text-indigo-800',
  SECURITY: 'bg-red-100 text-red-800',
  ADMIN: 'bg-slate-200 text-slate-800',
  LEGACY: 'bg-gray-100 text-gray-700',
};

function formatBrtDateTime(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(iso));
}

function toDateInputValue(date: Date) {
  return date.toISOString().slice(0, 10);
}

function AdminLogsContent() {
  const searchParams = useSearchParams();
  const initialTenantId = searchParams.get('tenantId') ?? '';

  const { listLogs, listTenants } = useAdmin();

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantId, setTenantId] = useState(initialTenantId);
  const [category, setCategory] = useState('');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return toDateInputValue(d);
  });
  const [endDate, setEndDate] = useState(() => toDateInputValue(new Date()));
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<AdminAuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    listTenants()
      .then(setTenants)
      .catch(() => {
        // Ignora erro ao carregar lista auxiliar de tenants
      });
  }, []);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listLogs({
        tenantId: tenantId || undefined,
        category: category || undefined,
        startDate: startDate ? `${startDate}T00:00:00.000Z` : undefined,
        endDate: endDate ? `${endDate}T23:59:59.999Z` : undefined,
        search: search.trim() || undefined,
        page,
        limit: 25,
      });
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch {
      setError('Não foi possível carregar os logs de auditoria.');
    } finally {
      setLoading(false);
    }
  }, [tenantId, category, startDate, endDate, search, page]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar ao Portal Super Admin
            </Link>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="h-6 w-6 text-indigo-600" />
              Logs de Auditoria & Atividade
            </h1>
            <p className="text-sm text-slate-600">
              Acompanhe eventos críticos por igreja, usuário e categoria (horário de Brasília).
            </p>
          </div>

          <button
            type="button"
            onClick={() => void fetchLogs()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>

        {/* Filtros */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Igreja</label>
            <select
              value={tenantId}
              onChange={(e) => {
                setTenantId(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Todas as igrejas</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome} ({t.slug})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Categoria</label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Todas as categorias</option>
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Data inicial</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Data final</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Busca</label>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Usuário, ação ou descrição..."
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Tabela */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Data/Hora (BRT)</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Igreja</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Usuário</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Categoria</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Descrição</th>
                  <th className="px-4 py-3 text-right font-semibold text-slate-600">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
                      Carregando logs...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      Nenhum registro encontrado para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const isExpanded = expandedId === item.id;
                    const badgeColor =
                      CATEGORY_COLORS[item.category] ?? CATEGORY_COLORS.LEGACY;
                    const badgeLabel =
                      CATEGORY_LABELS[item.category] ?? item.category;

                    return (
                      <>
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 whitespace-nowrap text-slate-700 font-mono text-xs">
                            {formatBrtDateTime(item.createdAt)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-slate-800">
                            {item.tenantName ? (
                              <div>
                                <div className="font-medium">{item.tenantName}</div>
                                <div className="text-xs text-slate-500">{item.tenantSlug}</div>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Plataforma</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {item.actorName || item.actorEmail ? (
                              <div>
                                <div className="font-medium">{item.actorName ?? '—'}</div>
                                {item.actorEmail && (
                                  <div className="text-xs text-slate-500">{item.actorEmail}</div>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Sistema</span>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${badgeColor}`}
                            >
                              {badgeLabel}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-800">{item.description}</td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {item.metadata ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedId(isExpanded ? null : item.id)
                                }
                                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
                              >
                                {isExpanded ? (
                                  <>
                                    Ocultar <ChevronUp className="h-3.5 w-3.5" />
                                  </>
                                ) : (
                                  <>
                                    Ver JSON <ChevronDown className="h-3.5 w-3.5" />
                                  </>
                                )}
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                        {isExpanded && item.metadata && (
                          <tr key={`${item.id}-meta`} className="bg-slate-50">
                            <td colSpan={6} className="px-4 py-3">
                              <pre className="text-xs bg-slate-900 text-slate-100 rounded-lg p-3 overflow-x-auto">
                                {JSON.stringify(item.metadata, null, 2)}
                              </pre>
                            </td>
                          </tr>
                        )}
                      </>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Paginação */}
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-sm text-slate-600">
            <span>
              Total: <strong>{total}</strong> registros
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-50"
              >
                Anterior
              </button>
              <span>
                Página {page} de {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-50"
              >
                Próxima
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminLogsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin mr-2" />
          Carregando...
        </div>
      }
    >
      <AdminLogsContent />
    </Suspense>
  );
}
