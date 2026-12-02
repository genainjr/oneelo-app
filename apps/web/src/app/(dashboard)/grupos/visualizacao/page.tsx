'use client';

import { useCallback, useState } from 'react';
import {
  Calendar,
  Clock,
  Home,
  Loader2,
  MapPin,
  Sparkles,
  UserCheck,
  Users,
  Users2,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { PageHeader } from '@/components/app/page-header';
import { StatCard } from '@/components/app/stat-card';
import { EntityCard } from '@/components/app/entity-card';
import { EmptyState } from '@/components/app/empty-state';
import { PlanRestrictedNotice } from '@/components/app/plan-upgrade-gate';
import { FilterActions, FilterShell } from '@/components/app/filter-shell';
import { FilterInput, FilterSelect } from '@/components/app/filter-field';
import { useFilterState } from '@/hooks/use-filter-state';
import { useAuthUser } from '@/contexts/auth-user-context';
import { getGroupTerminologyLabels } from '@/lib/group-terminology';
import {
  getGrupoEncontros,
  useGruposVisualizacao,
  type GrupoEncontroItem,
} from '@/hooks/use-grupos';
import type { FrequenciaGrupo, GrupoMembroRole, PerfilGrupo } from '@/types';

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
  MISTO: 'Geral',
  CASAIS: 'Casais',
  JOVENS: 'Jovens',
  ADOLESCENTES: 'Adolescentes (12–17)',
  MULHERES: 'Mulheres',
  HOMENS: 'Homens',
  SENIOR: 'Idosos (60+)',
};

const FREQUENCIA_LABELS: Record<FrequenciaGrupo, string> = {
  SEMANAL: 'Semanal',
  QUINZENAL: 'Quinzenal',
  MENSAL: 'Mensal',
  SOB_DEMANDA: 'Sob demanda',
};

const ROLE_LABELS: Record<GrupoMembroRole, string> = {
  LEADER: 'Líder',
  CO_LEADER: 'Co-líder',
  MEMBER: 'Participante',
};

interface ViewFilters {
  search: string;
  perfil: '' | PerfilGrupo;
}

const EMPTY_VIEW_FILTERS: ViewFilters = {
  search: '',
  perfil: '',
};

function formatDateBr(iso: string): string {
  const key = iso.slice(0, 10);
  const [y, m, d] = key.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export default function GruposVisualizacaoPage() {
  const { user } = useAuthUser();
  const locale = useLocale();
  const t = useTranslations('groups');
  const isPlanEnabled = user?.tenant?.planCapabilities?.gruposCrescimento !== false;
  const groupLabels = getGroupTerminologyLabels(
    user?.tenant?.groupTerminology,
    locale,
  );
  const isAdminOrStaff = user?.role === 'ADMIN' || user?.role === 'STAFF';
  const myLeaderGroupIds = new Set(
    (user?.membro?.grupos ?? [])
      .filter((g) => g.role === 'LEADER' || g.role === 'CO_LEADER')
      .map((g) => g.grupoId),
  );

  const [appliedFilters, setAppliedFilters] = useState<ViewFilters>(EMPTY_VIEW_FILTERS);
  const { formState, setFormState, handleClear } = useFilterState<ViewFilters>({
    initialState: EMPTY_VIEW_FILTERS,
    onApply: setAppliedFilters,
    debounceFields: ['search'],
  });
  const [onlyMyGroups, setOnlyMyGroups] = useState(false);

  const [expandedMembersId, setExpandedMembersId] = useState<string | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [historyById, setHistoryById] = useState<Record<string, GrupoEncontroItem[]>>({});
  const [loadingHistoryId, setLoadingHistoryId] = useState<string | null>(null);
  const [historyErrorId, setHistoryErrorId] = useState<string | null>(null);

  const { items: rawItems, loading, error, refetch } =
    useGruposVisualizacao(isPlanEnabled);

  const toggleMembers = useCallback((grupoId: string) => {
    setExpandedMembersId((current) => (current === grupoId ? null : grupoId));
  }, []);

  const toggleHistory = useCallback(
    async (grupoId: string) => {
      if (expandedHistoryId === grupoId) {
        setExpandedHistoryId(null);
        return;
      }
      setExpandedHistoryId(grupoId);
      setHistoryErrorId(null);
      if (historyById[grupoId]) return;

      setLoadingHistoryId(grupoId);
      try {
        const data = await getGrupoEncontros(grupoId);
        setHistoryById((current) => ({
          ...current,
          [grupoId]: Array.isArray(data) ? data : [],
        }));
      } catch {
        setHistoryErrorId(grupoId);
      } finally {
        setLoadingHistoryId(null);
      }
    },
    [expandedHistoryId, historyById],
  );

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

  const items = rawItems.filter((g) => {
    if (appliedFilters.perfil && g.perfil !== appliedFilters.perfil) return false;
    if (appliedFilters.search.trim()) {
      const q = appliedFilters.search.trim().toLowerCase();
      const hay = `${g.nome} ${g.bairro ?? ''} ${g.cidade ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const myGroupIds = new Set((user?.membro?.grupos ?? []).map((g) => g.grupoId));
  const displayed = onlyMyGroups
    ? items.filter((g) => myGroupIds.has(g.id))
    : items;

  const totalParticipantes = rawItems.reduce(
    (acc, g) => acc + (g.activeMembersCount ?? g.membros?.length ?? 0),
    0,
  );
  const totalLideres = new Set(
    rawItems.flatMap((g) =>
      (g.membros ?? [])
        .filter((m) => m.role === 'LEADER' || m.role === 'CO_LEADER')
        .map((m) => m.membroId),
    ),
  ).size;
  const totalSemanais = rawItems.filter(
    (g) => (g.frequencia ?? 'SEMANAL') === 'SEMANAL',
  ).length;

  return (
    <div className="p-6 space-y-6">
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

      {/* Resumo no topo seguindo padrão de Ministérios Visualização */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title={groupLabels.shortPlural}
          value={rawItems.length}
          icon={<Users2 className="h-5 w-5" />}
          color="brand"
        />
        <StatCard
          title="Participantes"
          value={totalParticipantes}
          icon={<Users className="h-5 w-5" />}
          color="blue"
        />
        <StatCard
          title="Encontros Semanais"
          value={totalSemanais}
          icon={<Calendar className="h-5 w-5" />}
          color="emerald"
        />
        <StatCard
          title="Líderes e Co-líderes"
          value={totalLideres}
          icon={<Sparkles className="h-5 w-5" />}
          color="amber"
        />
      </div>

      <FilterShell
        actions={
          <FilterActions
            onClear={handleClear}
            onReload={() => void refetch()}
            loading={loading}
          />
        }
      >
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 items-end">
          <FilterInput
            type="search"
            label={
              groupLabels.singular === 'Célula'
                ? 'Nome da célula'
                : `Nome do ${groupLabels.singular.toLowerCase()}`
            }
            value={formState.search}
            onChange={(e) =>
              setFormState((prev) => ({ ...prev, search: e.target.value }))
            }
            placeholder={t('searchPlaceholder')}
          />
          <FilterSelect
            label="Perfil"
            value={formState.perfil}
            onChange={(e) =>
              setFormState((prev) => ({
                ...prev,
                perfil: e.target.value as '' | PerfilGrupo,
              }))
            }
          >
            <option value="">{t('allProfiles')}</option>
            {Object.entries(PERFIL_LABELS).map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </FilterSelect>
        </div>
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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 items-start">
          {displayed.map((grupo) => {
            const scheduleLabel =
              grupo.diaSemana !== null && grupo.diaSemana !== undefined
                ? `${WEEKDAY_NAMES[grupo.diaSemana] ?? ''}${grupo.horario ? ` às ${grupo.horario}` : ''}`
                : grupo.horario || 'Horário flexível';
            const locationLabel = [grupo.bairro, grupo.cidade]
              .filter(Boolean)
              .join(' · ');
            const isParticipant = myGroupIds.has(grupo.id);
            const canViewHistory =
              isAdminOrStaff || myLeaderGroupIds.has(grupo.id);
            const members = grupo.membros ?? [];
            const membersCount = grupo.activeMembersCount ?? members.length;
            const leaders = members.filter(
              (m) => m.role === 'LEADER' || m.role === 'CO_LEADER',
            );
            const isMembersOpen = expandedMembersId === grupo.id;
            const isHistoryOpen = expandedHistoryId === grupo.id;
            const encontros = historyById[grupo.id] ?? [];

            return (
              <EntityCard
                key={grupo.id}
                className="flex flex-col p-5 justify-between relative overflow-hidden"
              >
                <div className="absolute top-4 right-4 flex flex-col items-end gap-1.5">
                  <span
                    className={`inline-flex px-2 py-0.5 text-xs font-semibold rounded-full border ${
                      grupo.status === 'ATIVO'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                        : 'bg-amber-50 text-amber-700 border-amber-100'
                    }`}
                  >
                    {grupo.status === 'ATIVO' ? 'Ativo' : 'Em pausa'}
                  </span>
                  <span className="inline-flex items-center rounded-lg border border-gray-100 bg-gray-50 px-2 py-1 text-[11px] font-semibold text-gray-600">
                    {membersCount} {membersCount === 1 ? 'membro' : 'membros'}
                  </span>
                </div>

                <div className="space-y-2 pr-28">
                  <h3 className="text-base font-bold text-gray-800 tracking-tight">
                    {grupo.nome}
                  </h3>
                  <p className="text-sm text-gray-500 line-clamp-2 min-h-[2.5rem]">
                    {grupo.descricao || 'Sem descrição'}
                  </p>
                </div>

                <div className="border-t border-gray-100 my-4 pt-3 text-xs text-gray-500 font-medium">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-xl border border-gray-100 bg-white p-3">
                      <p className="mb-1.5 text-xs font-semibold text-gray-600">
                        Lideranças
                      </p>
                      <div className="mt-2 space-y-1">
                        {leaders.length > 0 ? (
                          leaders.map((item) => (
                            <div
                              key={`${grupo.id}-${item.id}`}
                              className="flex items-start justify-between gap-2"
                            >
                              <span className="min-w-0 flex-1 whitespace-normal break-words text-sm font-semibold leading-snug text-gray-800">
                                {item.membro.nomeExibicao || item.membro.nome}
                              </span>
                              <span className="shrink-0 pt-0.5 text-[11px] font-semibold text-accent-ink">
                                {ROLE_LABELS[item.role]}
                              </span>
                            </div>
                          ))
                        ) : (
                          <p className="text-sm text-gray-400">Sem líder</p>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-gray-100 bg-white p-3">
                      <p className="mb-1.5 text-xs font-semibold text-gray-600">
                        Encontros e Local
                      </p>
                      <div className="mt-2 space-y-1.5 text-xs text-gray-600">
                        <p className="flex items-center gap-1.5 font-semibold text-gray-800">
                          <Clock className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                          <span>{scheduleLabel}</span>
                        </p>
                        {locationLabel && (
                          <p className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                            <span>{locationLabel}</span>
                          </p>
                        )}
                        {(isParticipant || isAdminOrStaff) && grupo.endereco && (
                          <p className="text-[11px] text-gray-700">
                            Endereço: {grupo.endereco}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <span className="inline-flex items-center rounded-lg border border-accent-soft-border bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-ink">
                            {FREQUENCIA_LABELS[grupo.frequencia ?? 'SEMANAL']}
                          </span>
                          {grupo.perfil !== 'MISTO' && (
                            <span className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
                              {PERFIL_LABELS[grupo.perfil]}
                            </span>
                          )}
                          {isParticipant && (
                            <span className="inline-flex items-center rounded-lg bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">
                              Participante
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Ações inline padrão Ministérios Visualização */}
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  {canViewHistory && (
                    <button
                      type="button"
                      onClick={() => void toggleHistory(grupo.id)}
                      aria-expanded={isHistoryOpen}
                      className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 shadow-xs transition hover:bg-gray-50"
                    >
                      {isHistoryOpen ? 'Minimizar histórico' : 'Mostrar histórico'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleMembers(grupo.id)}
                    aria-expanded={isMembersOpen}
                    className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 shadow-xs transition hover:bg-gray-50"
                  >
                    {isMembersOpen ? 'Minimizar membros' : 'Mostrar membros'}
                  </button>
                </div>

                {/* Painel expansível: Participantes */}
                {isMembersOpen && (
                  <div className="mt-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3">
                    {members.length === 0 ? (
                      <p className="text-xs text-gray-500">
                        Nenhum participante vinculado ainda.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {members.map((gm) => (
                          <li
                            key={gm.id}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate font-medium text-gray-800">
                              {gm.membro.nomeExibicao || gm.membro.nome}
                            </span>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              {gm.isHost && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 border border-amber-200">
                                  <Home className="h-2.5 w-2.5" />
                                  Anfitrião
                                </span>
                              )}
                              <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-gray-600 border border-gray-200">
                                {ROLE_LABELS[gm.role]}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* Painel expansível: Histórico */}
                {isHistoryOpen && (
                  <div className="mt-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3">
                    {loadingHistoryId === grupo.id ? (
                      <div className="flex items-center justify-center py-4 text-gray-400">
                        <Loader2 className="h-4 w-4 animate-spin" />
                      </div>
                    ) : historyErrorId === grupo.id ? (
                      <p className="text-xs text-red-600">
                        Não foi possível carregar o histórico de encontros.
                      </p>
                    ) : encontros.length === 0 ? (
                      <p className="text-xs text-gray-500">
                        Nenhum encontro registrado ainda.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {encontros.map((enc) => {
                          const memberPresences = enc.presencas.filter(
                            (p) => !p.isVisitor,
                          );
                          const visitors = enc.presencas.filter(
                            (p) => p.isVisitor,
                          );
                          const presentCount = memberPresences.filter(
                            (p) => p.status === 'PRESENTE',
                          ).length;
                          const absentCount = memberPresences.filter(
                            (p) => p.status === 'AUSENTE',
                          ).length;

                          return (
                            <div
                              key={enc.id}
                              className="rounded-lg border border-gray-200 bg-white p-2.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <span className="inline-flex items-center gap-1 font-semibold text-gray-900">
                                  <Calendar className="h-3.5 w-3.5 text-brand" />
                                  {formatDateBr(enc.dataEncontro)}
                                </span>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                                    enc.status === 'REALIZADO'
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                      : 'border-gray-200 bg-gray-100 text-gray-600'
                                  }`}
                                >
                                  {enc.status === 'REALIZADO'
                                    ? 'Realizado'
                                    : 'Cancelado'}
                                </span>
                              </div>
                              {enc.tema && (
                                <p className="mt-1 font-medium text-gray-700">
                                  {enc.tema}
                                </p>
                              )}
                              {enc.status === 'REALIZADO' && (
                                <p className="mt-1 text-gray-600">
                                  <strong className="text-emerald-700">
                                    {presentCount}
                                  </strong>{' '}
                                  presentes ·{' '}
                                  <strong className="text-red-600">
                                    {absentCount}
                                  </strong>{' '}
                                  ausentes
                                  {visitors.length > 0 && (
                                    <span className="ml-1.5 inline-flex items-center gap-0.5 text-indigo-700">
                                      · <UserCheck className="h-3 w-3" />
                                      {visitors.length}{' '}
                                      {visitors.length === 1
                                        ? 'visitante'
                                        : 'visitantes'}
                                    </span>
                                  )}
                                </p>
                              )}
                              {enc.anotacoesPastorais && (
                                <p className="mt-1.5 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-900 border border-amber-200/70">
                                  {enc.anotacoesPastorais}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </EntityCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
