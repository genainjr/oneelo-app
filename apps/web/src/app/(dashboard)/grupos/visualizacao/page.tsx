'use client';

import { useState } from 'react';
import { Clock, MapPin, Users } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState } from '@/components/app/empty-state';
import { PlanRestrictedNotice } from '@/components/app/plan-upgrade-gate';
import { FilterActions, FilterShell } from '@/components/app/filter-shell';
import { FilterInput, FilterSelect } from '@/components/app/filter-field';
import { useFilterState } from '@/hooks/use-filter-state';
import { useAuthUser } from '@/contexts/auth-user-context';
import { getGroupTerminologyLabels } from '@/lib/group-terminology';
import { useGruposVisualizacao } from '@/hooks/use-grupos';
import type { PerfilGrupo } from '@/types';

const WEEKDAY_NAMES: Record<number, string> = {
  0: 'Domingo',
  1: 'Segunda-feira',
  2: 'Terça-feira',
  3: 'Quarta-feira',
  4: 'Quinta-feira',
  5: 'Sexta-feira',
  6: 'Sábado',
};

const PERFIL_LABELS: Record<PerfilGrupo, string> = {
  MISTO: 'Misto',
  CASAIS: 'Casais',
  JOVENS: 'Jovens',
  ADOLESCENTES: 'Adolescentes',
  MULHERES: 'Mulheres',
  HOMENS: 'Homens',
  SENIOR: 'Sênior',
};

interface ViewFilters {
  search: string;
  perfil: '' | PerfilGrupo;
}

const EMPTY_VIEW_FILTERS: ViewFilters = {
  search: '',
  perfil: '',
};

export default function GruposVisualizacaoPage() {
  const { user } = useAuthUser();
  const locale = useLocale();
  const t = useTranslations('groups');
  const isPlanEnabled = user?.tenant?.planCapabilities?.gruposCrescimento !== false;
  const groupLabels = getGroupTerminologyLabels(
    user?.tenant?.groupTerminology,
    locale,
  );
  const [appliedFilters, setAppliedFilters] = useState<ViewFilters>(EMPTY_VIEW_FILTERS);
  const { formState, setFormState, handleClear } = useFilterState<ViewFilters>({
    initialState: EMPTY_VIEW_FILTERS,
    onApply: setAppliedFilters,
    debounceFields: ['search'],
  });
  const [onlyMyGroups, setOnlyMyGroups] = useState(false);

  const { items: rawItems, loading, error } = useGruposVisualizacao(isPlanEnabled);

  const items = rawItems.filter((g) => {
    if (appliedFilters.perfil && g.perfil !== appliedFilters.perfil) return false;
    if (appliedFilters.search.trim()) {
      const q = appliedFilters.search.trim().toLowerCase();
      const hay = `${g.nome} ${g.bairro ?? ''} ${g.cidade ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (!isPlanEnabled) {
    return (
      <div className="space-y-6">
        <PageHeader title={groupLabels.viewTitle} />
        <PlanRestrictedNotice
          title={`${groupLabels.plural} disponível a partir do plano Básico`}
          description={`Faça o upgrade do plano da sua igreja para visualizar os ${groupLabels.plural.toLowerCase()} da comunidade.`}
        />
      </div>
    );
  }

  const myGroupIds = new Set((user?.membro?.grupos ?? []).map((g) => g.grupoId));
  const displayed = onlyMyGroups
    ? items.filter((g) => myGroupIds.has(g.id))
    : items;

  return (
    <div className="space-y-6">
      <PageHeader
        title={groupLabels.viewTitle}
        description={t('subtitle')}
        action={
          myGroupIds.size > 0 ? (
            <button
              type="button"
              onClick={() => setOnlyMyGroups((v) => !v)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                onlyMyGroups
                  ? 'border-brand bg-brand text-brand-foreground'
                  : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              {onlyMyGroups ? 'Mostrando meus grupos' : 'Filtrar meus grupos'}
            </button>
          ) : undefined
        }
      />

      <FilterShell>
        <FilterInput
          label="Buscar"
          value={formState.search}
          onChange={(e) => setFormState((prev) => ({ ...prev, search: e.target.value }))}
          placeholder={t('searchPlaceholder')}
        />
        <FilterSelect
          label="Perfil"
          value={formState.perfil}
          onChange={(e) =>
            setFormState((prev) => ({ ...prev, perfil: e.target.value as '' | PerfilGrupo }))
          }
        >
          <option value="">{t('allProfiles')}</option>
          {Object.entries(PERFIL_LABELS).map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
        </FilterSelect>
        <FilterActions onClear={handleClear} />
      </FilterShell>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-44 rounded-2xl border border-gray-200 bg-white p-5 animate-pulse"
            />
          ))}
        </div>
      ) : displayed.length === 0 ? (
        <EmptyState
          title={t('emptyTitle')}
          description="Nenhum grupo ativo encontrado com os filtros informados."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {displayed.map((grupo) => {
            const scheduleLabel =
              grupo.diaSemana !== null && grupo.diaSemana !== undefined
                ? `${WEEKDAY_NAMES[grupo.diaSemana] ?? ''}${grupo.horario ? ` às ${grupo.horario}` : ''}`
                : grupo.horario || 'Horário flexível';
            const locationLabel = [grupo.bairro, grupo.cidade]
              .filter(Boolean)
              .join(' · ');
            const isParticipant = myGroupIds.has(grupo.id);

            return (
              <div
                key={grupo.id}
                className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-gray-900">
                      {grupo.nome}
                    </h3>
                    <span className="mt-1 inline-block rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                      {PERFIL_LABELS[grupo.perfil]}
                    </span>
                  </div>
                  {isParticipant && (
                    <span className="rounded-full bg-brand/10 px-2.5 py-0.5 text-[11px] font-semibold text-brand">
                      Participante
                    </span>
                  )}
                </div>

                <div className="mt-4 space-y-1.5 text-xs text-gray-600">
                  <p className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-gray-400" />
                    {scheduleLabel}
                  </p>
                  {locationLabel && (
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-gray-400" />
                      {locationLabel}
                    </p>
                  )}
                  {isParticipant && grupo.endereco && (
                    <p className="text-xs font-medium text-gray-700">
                      Endereço: {grupo.endereco}
                    </p>
                  )}
                  <p className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-gray-400" />
                    {grupo.activeMembersCount ?? grupo.membros?.length ?? 0} participantes
                  </p>
                </div>

                {(() => {
                  const lideres = (grupo.membros ?? []).filter(
                    (m) => m.role === 'LEADER' || m.role === 'CO_LEADER',
                  );
                  if (lideres.length === 0) return null;
                  return (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {lideres.map((l) => (
                        <span
                          key={l.id}
                          className="rounded-lg bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700"
                        >
                          {l.role === 'LEADER' ? 'Líder: ' : 'Co-líder: '}
                          {l.membro.nomeExibicao || l.membro.nome}
                        </span>
                      ))}
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
