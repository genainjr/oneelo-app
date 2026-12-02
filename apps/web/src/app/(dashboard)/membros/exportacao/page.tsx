'use client';

import { useMembros } from '@/hooks/use-membros';
import { useExport } from '@/hooks/use-export';
import { ExportField, ExportShell } from '@/components/app/export-shell';
import { toExportDateValue } from '@/lib/export-formatters';

const ALL_FIELDS: ExportField[] = [
  { key: 'nome', label: 'Nome', type: 'text' },
  { key: 'email', label: 'E-mail', type: 'text' },
  { key: 'whatsapp', label: 'WhatsApp', type: 'phone' },
  { key: 'status', label: 'Status', type: 'text' },
  { key: 'dataNascimento', label: 'Data de nascimento', type: 'date' },
  { key: 'createdAt', label: 'Data de entrada', type: 'date' },
  { key: 'tags', label: 'Tags', type: 'text' },
];

const STATUS_LABEL: Record<string, string> = {
  ATIVO: 'Ativo',
  INATIVO: 'Inativo',
  VISITANTE: 'Visitante',
  TRANSFERIDO: 'Transferido',
};

export default function MembrosExportacaoPage() {
  const { membros, loading } = useMembros();

  const exportHook = useExport(
    ALL_FIELDS,
    membros,
    'membros',
    (m, f) => {
      if (f.key === 'tags') {
        return (
          m.tags?.map((t: { tag: { nome: string } }) => t.tag.nome).join('; ') ??
          ''
        );
      }
      if (f.key === 'status') return STATUS_LABEL[m.status] ?? m.status;
      if (f.key === 'dataNascimento') {
        return toExportDateValue(m.dataNascimento, 'civil');
      }
      if (f.key === 'createdAt') {
        return toExportDateValue(m.createdAt, 'timestamp');
      }
      return ((m as unknown as Record<string, unknown>)[f.key] as string) ?? '';
    },
    { sheetName: 'Membros' },
  );

  return (
    <ExportShell
      title="Exportação de Membros"
      description="Selecione os campos e baixe a lista de membros em CSV ou Excel (.xlsx)."
      fields={ALL_FIELDS}
      loading={loading}
      totalItems={membros.length}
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
