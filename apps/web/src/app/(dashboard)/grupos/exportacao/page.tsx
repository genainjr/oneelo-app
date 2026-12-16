'use client';

import { useLocale } from 'next-intl';
import { useAuthUser } from '@/contexts/auth-user-context';
import { getGroupTerminologyLabels } from '@/lib/group-terminology';
import { useGrupos } from '@/hooks/use-grupos';
import { useExport } from '@/hooks/use-export';
import { ExportField, ExportShell } from '@/components/app/export-shell';
import { PlanRestrictedNotice } from '@/components/app/plan-upgrade-gate';
import { PageHeader } from '@/components/app/page-header';

const WEEKDAY_NAMES: Record<number, string> = {
  0: 'Domingo',
  1: 'Segunda-feira',
  2: 'Terça-feira',
  3: 'Quarta-feira',
  4: 'Quinta-feira',
  5: 'Sexta-feira',
  6: 'Sábado',
};

const PERFIL_LABELS: Record<string, string> = {
  MISTO: 'Geral',
  CASAIS: 'Casais',
  JOVENS: 'Jovens',
  ADOLESCENTES: 'Adolescentes (12–17)',
  MULHERES: 'Mulheres',
  HOMENS: 'Homens',
  SENIOR: 'Idosos (60+)',
};

const ALL_FIELDS: ExportField[] = [
  { key: 'nome', label: 'Nome', type: 'text' },
  { key: 'perfil', label: 'Perfil', type: 'text' },
  { key: 'status', label: 'Status', type: 'text' },
  { key: 'diaSemana', label: 'Dia da Semana', type: 'text' },
  { key: 'horario', label: 'Horário', type: 'text' },
  { key: 'bairro', label: 'Bairro', type: 'text' },
  { key: 'cidade', label: 'Cidade', type: 'text' },
  { key: 'membrosAtivos', label: 'Membros Ativos', type: 'number' },
  { key: 'lideres', label: 'Líderes', type: 'text' },
  { key: 'weeklyReportStatus', label: 'Relatório da Semana', type: 'text' },
];

export default function GruposExportacaoPage() {
  const { user } = useAuthUser();
  const locale = useLocale();
  const isPlanEnabled = user?.tenant?.planCapabilities?.gruposCrescimento !== false;
  const groupLabels = getGroupTerminologyLabels(
    user?.tenant?.groupTerminology,
    locale,
    user?.tenant?.groupTerminologyCustom,
  );

  const { items, loading } = useGrupos({}, isPlanEnabled);

  const exportHook = useExport(
    ALL_FIELDS,
    items,
    'grupos',
    (g, f) => {
      if (f.key === 'perfil') {
        return (g.perfis ?? ['MISTO'])
          .map((p) => PERFIL_LABELS[p] ?? p)
          .join(', ');
      }
      if (f.key === 'diaSemana') {
        return g.diaSemana !== null && g.diaSemana !== undefined
          ? WEEKDAY_NAMES[g.diaSemana] ?? ''
          : '';
      }
      if (f.key === 'membrosAtivos') {
        const count = g.activeMembersCount ?? g.membros?.length ?? 0;
        return { csv: String(count), xlsx: count };
      }
      if (f.key === 'lideres') {
        return (g.membros ?? [])
          .filter((m) => m.role === 'LEADER' || m.role === 'CO_LEADER')
          .map((l) => l.membro.nomeExibicao || l.membro.nome)
          .join(', ');
      }
      return String((g as unknown as Record<string, unknown>)[f.key] ?? '');
    },
    { sheetName: groupLabels.shortPlural },
  );

  if (!isPlanEnabled) {
    return (
      <div className="space-y-6">
        <PageHeader title={groupLabels.exportTitle} />
        <PlanRestrictedNotice
          title={`${groupLabels.plural} disponível a partir do plano Básico`}
          description={`Faça o upgrade do plano da sua igreja para exportar dados de ${groupLabels.plural.toLowerCase()}.`}
        />
      </div>
    );
  }

  return (
    <ExportShell
      title={groupLabels.exportTitle}
      description={`Selecione os campos e baixe os dados de ${groupLabels.plural.toLowerCase()} em CSV ou Excel (.xlsx). Sem anotações pastorais confidenciais.`}
      fields={ALL_FIELDS}
      loading={loading}
      totalItems={items.length}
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
