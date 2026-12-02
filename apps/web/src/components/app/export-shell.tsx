'use client';

import { useState } from 'react';
import { Loader2, Lock } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { PlanUpgradeGate } from '@/components/app/plan-upgrade-gate';
import { useAuthUser } from '@/contexts/auth-user-context';
import type { ExportFieldType, ExportFormat } from '@/lib/export-formatters';

export interface ExportField {
  key: string;
  label: string;
  type?: ExportFieldType;
}

export interface ExportShellProps {
  title: string;
  description: string;
  fields: ExportField[];
  selectedFields: string[];
  onToggleField: (key: string) => void;
  onSelectAll: () => void;
  onClear: () => void;
  format: ExportFormat;
  onFormatChange: (format: ExportFormat) => void;
  exporting?: boolean;
  onExport: () => void;
  loading: boolean;
  totalItems: number;
  error?: string | null;
}

export function ExportShell({
  title,
  description,
  fields,
  selectedFields,
  onToggleField,
  onSelectAll,
  onClear,
  format,
  onFormatChange,
  exporting = false,
  onExport,
  loading,
  totalItems,
  error,
}: ExportShellProps) {
  const { user } = useAuthUser();
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);

  const canExportXlsx = Boolean(user?.tenant?.planCapabilities?.exportXlsx);
  const isAdmin = user?.role === 'ADMIN';
  const effectiveFormat: ExportFormat = canExportXlsx ? format : 'csv';

  return (
    <div className="max-w-2xl mx-auto">
      <PageHeader title={title} description={description} />

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-6">
        {error && (
          <div className="p-4 rounded-xl border border-red-100 bg-red-50 text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        {/* Formato */}
        <div>
          <p className="text-sm font-semibold text-gray-700 mb-3">Formato</p>
          <div className="flex flex-wrap items-center gap-4">
            {canExportXlsx ? (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="export-format"
                  value="xlsx"
                  checked={effectiveFormat === 'xlsx'}
                  onChange={() => onFormatChange('xlsx')}
                  className="accent-accent-ring"
                />
                <span className="text-sm font-medium text-gray-800">
                  Excel (.xlsx)
                </span>
              </label>
            ) : (
              isAdmin && (
                <button
                  type="button"
                  onClick={() => setUpgradeModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600 transition hover:border-blue-300 hover:bg-blue-50/60 hover:text-[#0f2f73]"
                >
                  <Lock className="h-3.5 w-3.5 text-gray-400" />
                  <span>Excel (.xlsx)</span>
                  <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-[#0f2f73]">
                    Essencial
                  </span>
                </button>
              )
            )}

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="export-format"
                value="csv"
                checked={effectiveFormat === 'csv'}
                onChange={() => onFormatChange('csv')}
                className="accent-accent-ring"
              />
              <span className="text-sm font-medium text-gray-800">CSV</span>
            </label>
          </div>
        </div>

        {/* Campos */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-semibold text-gray-700">Campos</p>
            <div className="flex gap-3 text-xs text-accent-ink">
              <button type="button" onClick={onSelectAll} className="hover:underline">
                Selecionar todos
              </button>
              <button type="button" onClick={onClear} className="hover:underline">
                Limpar
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {fields.map((f) => (
              <label
                key={f.key}
                className="flex min-w-0 items-center gap-2.5 p-2.5 rounded-xl border border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors"
              >
                <input
                  type="checkbox"
                  checked={selectedFields.includes(f.key)}
                  onChange={() => onToggleField(f.key)}
                  className="accent-accent-ring w-4 h-4 shrink-0"
                />
                <span className="min-w-0 break-words text-sm text-gray-700">
                  {f.label}
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Resumo */}
        <div className="rounded-xl bg-accent-soft border border-accent-soft-border px-4 py-3 flex items-center gap-3">
          {loading ? (
            <span className="text-sm text-accent-ink">Carregando dados...</span>
          ) : (
            <>
              <svg
                className="w-4 h-4 text-accent-ink flex-shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <span className="text-sm text-accent-ink">
                <strong>{totalItems}</strong> registro(s) ·{' '}
                <strong>{selectedFields.length}</strong> campo(s) selecionado(s)
              </span>
            </>
          )}
        </div>

        {/* Botão */}
        <button
          type="button"
          onClick={onExport}
          disabled={
            loading || exporting || selectedFields.length === 0 || totalItems === 0
          }
          className="w-full py-2.5 px-4 rounded-xl bg-brand hover:bg-brand-hover text-brand-foreground font-semibold text-sm transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {exporting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Gerando Excel...</span>
            </>
          ) : (
            <>
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                />
              </svg>
              <span>
                {effectiveFormat === 'xlsx'
                  ? 'Exportar Excel (.xlsx)'
                  : 'Exportar CSV'}
              </span>
            </>
          )}
        </button>
      </div>

      {isAdmin && (
        <PlanUpgradeGate
          variant="modal"
          open={upgradeModalOpen}
          onClose={() => setUpgradeModalOpen(false)}
          feature="exportXlsx"
          currentPlan={user?.tenant?.plano}
          tenantName={user?.tenant?.nome}
        />
      )}
    </div>
  );
}
