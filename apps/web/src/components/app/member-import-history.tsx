'use client';

import { useEffect, useState } from 'react';
import { FileSpreadsheet, History, RefreshCw, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { DataTable, type Column } from '@/components/app/data-table';
import { EntityCard } from '@/components/app/entity-card';
import { StatusBadge } from '@/components/app/status-badge';

export interface ImportHistoryItem {
  id: string;
  fileName: string | null;
  strategy: 'SKIP' | 'UPDATE' | null;
  totalRows: number;
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  errorCount: number;
  createdByUserName: string | null;
  createdAt: string;
}

interface ImportHistoryResponse {
  items: ImportHistoryItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const ITEMS_PER_PAGE = 10;

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function getStrategyLabel(strategy: ImportHistoryItem['strategy']): string {
  if (strategy === 'UPDATE') return 'Atualizar duplicados';
  if (strategy === 'SKIP') return 'Pular duplicados';
  return 'Padrão';
}

function getStatusBadgeProps(item: ImportHistoryItem): { label: string; className: string } {
  if (item.errorCount > 0 && item.importedCount === 0 && item.updatedCount === 0) {
    return {
      label: 'Com erros',
      className: 'bg-rose-50 text-rose-700 border border-rose-200',
    };
  }
  if (item.errorCount > 0) {
    return {
      label: 'Parcial',
      className: 'bg-amber-50 text-amber-700 border border-amber-200',
    };
  }
  return {
    label: 'Concluída',
    className: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  };
}

function CounterPills({ item }: { item: ImportHistoryItem }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
        {item.importedCount} {item.importedCount === 1 ? 'importado' : 'importados'}
      </span>
      {item.updatedCount > 0 && (
        <span className="inline-flex items-center rounded-md border border-accent-soft-border bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-ink">
          {item.updatedCount} {item.updatedCount === 1 ? 'atualizado' : 'atualizados'}
        </span>
      )}
      <span className="inline-flex items-center rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
        {item.skippedCount} {item.skippedCount === 1 ? 'ignorado' : 'ignorados'}
      </span>
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
          item.errorCount > 0
            ? 'border-rose-200 bg-rose-50 text-rose-700'
            : 'border-gray-200 bg-gray-50 text-gray-500'
        }`}
      >
        {item.errorCount} {item.errorCount === 1 ? 'erro' : 'erros'}
      </span>
    </div>
  );
}

export function MemberImportHistory() {
  const [items, setItems] = useState<ImportHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    api
      .get<ImportHistoryResponse>(
        `/api/membros/importacoes?page=${page}&limit=${ITEMS_PER_PAGE}`,
      )
      .then((res) => {
        if (cancelled) return;
        setItems(res.items ?? []);
        setTotal(res.total ?? 0);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Não foi possível carregar o histórico de importações.';
        setError(message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page, reloadNonce]);

  const handlePageChange = (nextPage: number) => {
    setLoading(true);
    setError(null);
    setPage(nextPage);
  };

  const handleRefresh = () => {
    setLoading(true);
    setError(null);
    setReloadNonce((n) => n + 1);
  };

  const columns: Column<ImportHistoryItem>[] = [
    {
      key: 'fileName',
      header: 'Arquivo',
      render: (item) => (
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
            <FileSpreadsheet className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-900 truncate max-w-[220px]">
              {item.fileName || 'Importação em lote'}
            </p>
            <p className="text-xs text-gray-500">
              {item.totalRows} {item.totalRows === 1 ? 'linha' : 'linhas'} ·{' '}
              {getStrategyLabel(item.strategy)}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'createdAt',
      header: 'Data e Hora',
      render: (item) => (
        <span className="text-sm text-gray-700 whitespace-nowrap">
          {formatDateTime(item.createdAt)}
        </span>
      ),
    },
    {
      key: 'createdByUserName',
      header: 'Responsável',
      render: (item) => (
        <span className="text-sm text-gray-700">
          {item.createdByUserName || 'Sistema'}
        </span>
      ),
    },
    {
      key: 'summary',
      header: 'Resultado',
      render: (item) => <CounterPills item={item} />,
    },
    {
      key: 'status',
      header: 'Status',
      className: 'text-right',
      render: (item) => {
        const status = getStatusBadgeProps(item);
        return (
          <div className="flex justify-end">
            <StatusBadge label={status.label} className={status.className} />
          </div>
        );
      },
    },
  ];

  return (
    <section
      aria-labelledby="import-history-heading"
      className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 shadow-2xs space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <h2
            id="import-history-heading"
            className="flex items-center gap-2 text-base font-bold text-gray-900"
          >
            <History className="h-5 w-5 text-accent-ink shrink-0" />
            <span>Histórico de Importações</span>
          </h2>
          <p className="text-sm text-gray-500">
            Acompanhe todas as planilhas importadas, contadores de processamento e responsáveis.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 self-start sm:self-auto rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-all disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="shrink-0 font-bold text-rose-700 underline hover:text-rose-900"
          >
            Tentar novamente
          </button>
        </div>
      )}

      <DataTable<ImportHistoryItem>
        columns={columns}
        data={items}
        loading={loading}
        rowKey="id"
        currentPage={page}
        totalItems={total}
        itemsPerPage={ITEMS_PER_PAGE}
        onPageChange={handlePageChange}
        scrollOnPageChange={false}
        emptyTitle="Nenhuma importação registrada"
        emptyDescription="Quando você concluir uma importação de planilha, o histórico e os contadores aparecerão aqui."
        renderMobileCard={(item) => {
          const status = getStatusBadgeProps(item);
          return (
            <EntityCard
              title={item.fileName || 'Importação em lote'}
              subtitle={`${formatDateTime(item.createdAt)} · ${item.createdByUserName || 'Sistema'}`}
              leadingVisual={
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
                  <FileSpreadsheet className="h-4 w-4" />
                </div>
              }
              badge={<StatusBadge label={status.label} className={status.className} />}
              meta={`${item.totalRows} ${item.totalRows === 1 ? 'linha' : 'linhas'} · ${getStrategyLabel(item.strategy)}`}
            >
              <CounterPills item={item} />
            </EntityCard>
          );
        }}
      />
    </section>
  );
}
