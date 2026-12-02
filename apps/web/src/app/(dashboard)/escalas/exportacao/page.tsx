'use client';

import { useEscalas } from '@/hooks/use-escalas';
import { useExport } from '@/hooks/use-export';
import { ExportField, ExportShell } from '@/components/app/export-shell';
import { toExportDateValue } from '@/lib/export-formatters';

const ALL_FIELDS: ExportField[] = [
  { key: 'ministerio', label: 'Ministério', type: 'text' },
  { key: 'mes', label: 'Mês', type: 'text' },
  { key: 'ano', label: 'Ano', type: 'number' },
  { key: 'status', label: 'Status', type: 'text' },
  { key: 'dias', label: 'Nº de dias', type: 'number' },
  { key: 'observacoes', label: 'Observações', type: 'text' },
  { key: 'createdAt', label: 'Criado em', type: 'date' },
];

const STATUS_LABEL: Record<string, string> = {
  RASCUNHO: 'Rascunho',
  PUBLICADA: 'Publicada',
  ENCERRADA: 'Encerrada',
};

const MESES = [
  '',
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export default function EscalasExportacaoPage() {
  const { escalas, loading } = useEscalas();

  const exportHook = useExport(
    ALL_FIELDS,
    escalas,
    'escalas',
    (e, f) => {
      if (f.key === 'ministerio') return e.ministerio?.nome ?? '';
      if (f.key === 'mes') return MESES[e.mes] ?? String(e.mes);
      if (f.key === 'ano') {
        const year = Number(e.ano);
        return { csv: String(year), xlsx: year };
      }
      if (f.key === 'status') return STATUS_LABEL[e.status] ?? e.status;
      if (f.key === 'dias') {
        const days = Number(e._count?.dias ?? e.dias?.length ?? 0);
        return { csv: String(days), xlsx: days };
      }
      if (f.key === 'observacoes') return e.observacoes ?? '';
      if (f.key === 'createdAt') {
        return toExportDateValue(e.createdAt, 'timestamp');
      }
      return '';
    },
    { sheetName: 'Escalas' },
  );

  return (
    <ExportShell
      title="Exportação de Escalas"
      description="Selecione os campos e baixe a lista de escalas em CSV ou Excel (.xlsx)."
      fields={ALL_FIELDS}
      loading={loading}
      totalItems={escalas.length}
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
