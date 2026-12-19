'use client';

import { useCallback, useState } from 'react';
import { useAuthUser } from '@/contexts/auth-user-context';
import { api, HttpError } from '@/lib/api';
import { downloadCsv } from '@/lib/csv';
import type {
  ExportCellValue,
  ExportFieldType,
  ExportFormat,
  ExportValuePair,
} from '@/lib/export-formatters';
import { ExportField } from '@/components/app/export-shell';

export type { ExportFormat, ExportFieldType, ExportValuePair };

export interface UseExportOptions {
  sheetName?: string;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function isExportValuePair(
  value: string | ExportValuePair,
): value is ExportValuePair {
  return typeof value === 'object' && value !== null && 'csv' in value && 'xlsx' in value;
}

export function useExport<T>(
  allFields: ExportField[],
  data: T[],
  filenamePrefix: string,
  rowMapper: (item: T, field: ExportField) => string | ExportValuePair,
  options?: UseExportOptions,
) {
  const { user } = useAuthUser();
  const canExportXlsx = Boolean(user?.tenant?.planCapabilities?.exportXlsx);
  const sheetName = options?.sheetName || filenamePrefix;

  const [selectedFields, setSelectedFields] = useState<string[]>(
    allFields.map((f) => f.key),
  );
  const [formatOverride, setFormatOverride] = useState<ExportFormat | null>(null);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const format: ExportFormat = !canExportXlsx
    ? 'csv'
    : (formatOverride ?? 'xlsx');

  const setFormat = useCallback(
    (nextFormat: ExportFormat) => {
      if (nextFormat === 'xlsx' && !canExportXlsx) {
        return;
      }
      setError(null);
      setFormatOverride(nextFormat);
    },
    [canExportXlsx],
  );

  const toggleField = useCallback((key: string) => {
    setSelectedFields((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  }, []);

  const selectAll = useCallback(() => {
    setSelectedFields(allFields.map((f) => f.key));
  }, [allFields]);

  const clearAll = useCallback(() => {
    setSelectedFields([]);
  }, []);

  const handleExport = useCallback(async () => {
    setError(null);
    try {
      const active = allFields.filter((f) => selectedFields.includes(f.key));
      if (active.length === 0) {
        throw new Error('Nenhum campo selecionado.');
      }
      if (!data || data.length === 0) {
        throw new Error('Nenhum dado para exportar.');
      }

      const dateStamp = new Date().toISOString().slice(0, 10);

      if (format === 'csv') {
        const headers = active.map((f) => f.label);
        const rows = data.map((item) =>
          active.map((f) => {
            const mapped = rowMapper(item, f);
            return isExportValuePair(mapped) ? mapped.csv : mapped;
          }),
        );

        downloadCsv(`${filenamePrefix}-${dateStamp}.csv`, headers, rows);
        return;
      }

      setExporting(true);
      const columns = active.map((f) => ({
        key: f.key,
        label: f.label,
        type: f.type ?? ('text' as ExportFieldType),
      }));

      const rows: ExportCellValue[][] = data.map((item) =>
        active.map((f) => {
          const mapped = rowMapper(item, f);
          return isExportValuePair(mapped) ? mapped.xlsx : mapped;
        }),
      );

      const { blob, fileName } = await api.postFile('/api/export/xlsx', {
        filenamePrefix,
        sheetName,
        columns,
        rows,
      });

      triggerBlobDownload(blob, fileName || `${filenamePrefix}-${dateStamp}.xlsx`);
    } catch (err) {
      if (err instanceof HttpError) {
        setError(err.message);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Erro inesperado ao gerar exportação.',
        );
      }
    } finally {
      setExporting(false);
    }
  }, [
    allFields,
    selectedFields,
    data,
    format,
    filenamePrefix,
    sheetName,
    rowMapper,
  ]);

  return {
    selectedFields,
    toggleField,
    selectAll,
    clearAll,
    format,
    setFormat,
    exporting,
    handleExport,
    error,
  };
}
