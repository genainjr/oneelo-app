'use client';

import { useMinisterios } from '@/hooks/use-ministerios';
import { useExport } from '@/hooks/use-export';
import { ExportField, ExportShell } from '@/components/app/export-shell';
import { toExportDateValue } from '@/lib/export-formatters';

const ALL_FIELDS: ExportField[] = [
  { key: 'nome', label: 'Nome', type: 'text' },
  { key: 'descricao', label: 'Descrição', type: 'text' },
  { key: 'ativo', label: 'Status', type: 'text' },
  { key: 'membros', label: 'Nº de membros', type: 'number' },
  { key: 'funcoes', label: 'Nº de funções', type: 'number' },
  { key: 'createdAt', label: 'Criado em', type: 'date' },
];

export default function MinisteriosExportacaoPage() {
  const { ministerios, loading } = useMinisterios();

  const exportHook = useExport(
    ALL_FIELDS,
    ministerios,
    'ministerios',
    (m, f) => {
      if (f.key === 'ativo') return m.ativo ? 'Ativo' : 'Inativo';
      if (f.key === 'membros') {
        const count = Number(m._count?.membros ?? m.membros?.length ?? 0);
        return { csv: String(count), xlsx: count };
      }
      if (f.key === 'funcoes') {
        const count = Number(m.funcoes?.length ?? 0);
        return { csv: String(count), xlsx: count };
      }
      if (f.key === 'createdAt') {
        return toExportDateValue(m.createdAt, 'timestamp');
      }
      return ((m as unknown as Record<string, unknown>)[f.key] as string) ?? '';
    },
    { sheetName: 'Ministérios' },
  );

  return (
    <ExportShell
      title="Exportação de Ministérios"
      description="Selecione os campos e baixe a lista de ministérios em CSV ou Excel (.xlsx)."
      fields={ALL_FIELDS}
      loading={loading}
      totalItems={ministerios.length}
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
