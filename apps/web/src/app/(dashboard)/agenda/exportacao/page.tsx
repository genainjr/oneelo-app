'use client';

import { useEventos } from '@/hooks/use-eventos';
import { useExport } from '@/hooks/use-export';
import { ExportField, ExportShell } from '@/components/app/export-shell';
import {
  toExportDateTimeValue,
  toExportDateValue,
} from '@/lib/export-formatters';

const ALL_FIELDS: ExportField[] = [
  { key: 'titulo', label: 'Título', type: 'text' },
  { key: 'dataInicio', label: 'Data de início', type: 'datetime' },
  { key: 'dataFim', label: 'Data de término', type: 'datetime' },
  { key: 'local', label: 'Local', type: 'text' },
  { key: 'status', label: 'Status', type: 'text' },
  { key: 'descricao', label: 'Descrição', type: 'text' },
  { key: 'createdAt', label: 'Criado em', type: 'date' },
];

const STATUS_LABEL: Record<string, string> = {
  AGENDADO: 'Agendado',
  REALIZADO: 'Realizado',
  CANCELADO: 'Cancelado',
};

export default function AgendaExportacaoPage() {
  const { eventos, loading } = useEventos();

  const exportHook = useExport(
    ALL_FIELDS,
    eventos,
    'agenda',
    (ev, f) => {
      if (f.key === 'status') return STATUS_LABEL[ev.status] ?? ev.status;
      if (f.key === 'dataInicio') return toExportDateTimeValue(ev.dataInicio);
      if (f.key === 'dataFim') return toExportDateTimeValue(ev.dataFim);
      if (f.key === 'createdAt') {
        return toExportDateValue(ev.createdAt, 'timestamp');
      }
      return ((ev as unknown as Record<string, unknown>)[f.key] as string) ?? '';
    },
    { sheetName: 'Agenda' },
  );

  return (
    <ExportShell
      title="Exportação de Agenda"
      description="Selecione os campos e baixe a lista de eventos em CSV ou Excel (.xlsx)."
      fields={ALL_FIELDS}
      loading={loading}
      totalItems={eventos.length}
      selectedFields={exportHook.selectedFields}
      onToggleField={exportHook.toggleField}
      onSelectAll={exportHook.selectAll}
      onClear={exportHook.clearAll}
      format={exportHook.format}
      onFormatChange={exportHook.setFormat}
      exporting={exportHook.exporting}
      onExport={exportHook.handleExport}
      error={exportHook.error}
    />
  );
}
