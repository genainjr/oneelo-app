'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  History,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
  Users2,
} from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { PageHeader } from '@/components/app/page-header';
import { StatCard } from '@/components/app/stat-card';
import { EmptyState } from '@/components/app/empty-state';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { PlanRestrictedNotice } from '@/components/app/plan-upgrade-gate';
import { FilterActions, FilterShell } from '@/components/app/filter-shell';
import { FilterInput, FilterSelect } from '@/components/app/filter-field';
import { useFilterState } from '@/hooks/use-filter-state';
import { useAuthUser } from '@/contexts/auth-user-context';
import { getGroupTerminologyLabels } from '@/lib/group-terminology';
import {
  buildGruposSummaryCards,
  buildWhatsappUrl,
  type GruposSummaryCardKey,
} from '@/lib/grupos-summary-cards';
import {
  deleteGrupo,
  useGrupos,
  useGruposMetrics,
  type GrupoEncontroItem,
  type GrupoListItem,
} from '@/hooks/use-grupos';
import { GrupoFormModal } from '@/components/grupos/grupo-form-modal';
import { GrupoMembersModal } from '@/components/grupos/grupo-members-modal';
import { GrupoMeetingAttendanceModal } from '@/components/grupos/grupo-meeting-attendance-modal';
import { GrupoHistoryModal } from '@/components/grupos/grupo-history-modal';
import { GrupoUnassignedMembersModal } from '@/components/grupos/grupo-unassigned-members-modal';
import type {
  FrequenciaGrupo,
  PerfilGrupo,
  StatusGrupo,
  StatusRelatorioSemanalGrupo,
} from '@/types';

interface GrupoFilterState {
  search: string;
  status: '' | StatusGrupo;
  perfil: '' | PerfilGrupo;
  diaSemana: '' | string;
}

const EMPTY_FILTERS: GrupoFilterState = {
  search: '',
  status: '',
  perfil: '',
  diaSemana: '',
};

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

function formatLastMeeting(iso?: string | null): string | null {
  if (!iso) return null;
  const key = iso.slice(0, 10);
  const [y, m, d] = key.split('-');
  if (!y || !m || !d) return null;
  return `${d}/${m}/${y}`;
}

const STATUS_BADGE: Record<StatusGrupo, { label: string; cls: string }> = {
  ATIVO: {
    label: 'Ativo',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  EM_PAUSA: {
    label: 'Em pausa',
    cls: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  ENCERRADO: {
    label: 'Encerrado',
    cls: 'bg-gray-100 text-gray-600 border-gray-200',
  },
};

function getWeeklyBadge(
  status: StatusRelatorioSemanalGrupo,
  t: ReturnType<typeof useTranslations<'groups'>>,
) {
  switch (status) {
    case 'ENTREGUE':
      return {
        label: t('reportDelivered'),
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'AGUARDANDO_DIA':
      return {
        label: t('reportWaitingDay'),
        cls: 'bg-sky-50 text-sky-700 border-sky-200',
      };
    case 'PENDENTE':
      return {
        label: t('reportPending'),
        cls: 'bg-red-50 text-red-700 border-red-200',
      };
    default:
      return {
        label: t('reportNotApplicable'),
        cls: 'bg-gray-100 text-gray-500 border-gray-200',
      };
  }
}

export default function GruposPage() {
  const { user } = useAuthUser();
  const locale = useLocale();
  const t = useTranslations('groups');

  const isPlanEnabled = user?.tenant?.planCapabilities?.gruposCrescimento !== false;
  const isAdminOrStaff = user?.role === 'ADMIN' || user?.role === 'STAFF';
  const groupLabels = getGroupTerminologyLabels(
    user?.tenant?.groupTerminology,
    locale,
  );

  const [appliedFilters, setAppliedFilters] = useState<GrupoFilterState>(EMPTY_FILTERS);
  const { formState, setFormState, handleClear } = useFilterState<GrupoFilterState>({
    initialState: EMPTY_FILTERS,
    onApply: setAppliedFilters,
    debounceFields: ['search'],
  });

  const { items, loading, error, refetch } = useGrupos(
    {
      search: appliedFilters.search,
      status: appliedFilters.status,
      perfil: appliedFilters.perfil,
      diaSemana: appliedFilters.diaSemana === '' ? '' : Number(appliedFilters.diaSemana),
    },
    isPlanEnabled,
  );
  const {
    metrics,
    loading: loadingMetrics,
    error: metricsError,
    refetch: refetchMetrics,
  } = useGruposMetrics(isPlanEnabled);

  const [formOpen, setFormOpen] = useState(false);
  const [editingGrupo, setEditingGrupo] = useState<GrupoListItem | null>(null);
  const [membersTarget, setMembersTarget] = useState<GrupoListItem | null>(null);
  const [attendanceTarget, setAttendanceTarget] = useState<GrupoListItem | null>(null);
  const [editingEncontro, setEditingEncontro] = useState<GrupoEncontroItem | null>(null);
  const [historyTarget, setHistoryTarget] = useState<GrupoListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GrupoListItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [unassignedModalOpen, setUnassignedModalOpen] = useState(false);

  if (!isPlanEnabled) {
    return (
      <div className="p-6 space-y-6">
        <PageHeader
          title={groupLabels.plural}
          description={t('subtitle')}
        />
        <PlanRestrictedNotice
          title={`${groupLabels.plural} disponível a partir do plano Básico`}
          description={`Faça o upgrade do plano da sua igreja para cadastrar ${groupLabels.plural.toLowerCase()}, registrar chamadas em 30 segundos e acompanhar alertas pastorais.`}
        />
      </div>
    );
  }

  function refreshAll() {
    void refetch();
    void refetchMetrics();
  }

  async function handleDeleteConfirmed() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteGrupo(deleteTarget.id);
      setDeleteTarget(null);
      refreshAll();
    } finally {
      setDeleting(false);
    }
  }

  const summaryCards = buildGruposSummaryCards({ metrics, isAdminOrStaff });
  const summaryCardMeta: Record<
    GruposSummaryCardKey,
    {
      title: string;
      description: string;
      icon: React.ReactNode;
      action?: React.ReactNode;
    }
  > = {
    gruposAtivos: {
      title: groupLabels.activePlural,
      description: isAdminOrStaff
        ? t('kpiActiveGroupsDesc')
        : t('kpiActiveGroupsLedDesc'),
      icon: <Users2 className="h-5 w-5" />,
    },
    mediaPresencaSemana: {
      title: t('kpiAvgAttendance'),
      description: t('kpiAvgAttendanceDesc'),
      icon: <ClipboardCheck className="h-5 w-5" />,
    },
    visitantesSemana: {
      title: t('kpiVisitorsWeek'),
      description: t('kpiVisitorsWeekDesc'),
      icon: <UserPlus className="h-5 w-5" />,
    },
    relatoriosPendentes: {
      title: t('kpiPendingReports'),
      description: t('kpiPendingReportsDesc'),
      icon: <Clock className="h-5 w-5" />,
    },
    membrosSemGrupo: {
      title: groupLabels.unassignedLabel,
      description: t('kpiUnassignedMembersDesc'),
      icon: <Users className="h-5 w-5" />,
      action: (
        <button
          type="button"
          onClick={() => setUnassignedModalOpen(true)}
          className="inline-flex items-center gap-1 rounded text-xs font-semibold text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
        >
          {t('viewUnassignedMembers')}
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      ),
    },
  };

  const combinedError = error || metricsError;

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title={groupLabels.plural}
        description={t('subtitle')}
        action={
          isAdminOrStaff ? (
            <button
              type="button"
              onClick={() => {
                setEditingGrupo(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:opacity-95 transition"
            >
              <Plus className="h-4 w-4" />
              {groupLabels.createCta}
            </button>
          ) : undefined
        }
      />

      {/* KPIs pastorais (padrão ODS StatCard) */}
      <div
        className={
          isAdminOrStaff
            ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5'
            : 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'
        }
      >
        {summaryCards.map((card) => {
          const meta = summaryCardMeta[card.key];
          return (
            <StatCard
              key={card.key}
              compact
              title={meta.title}
              value={card.value}
              description={meta.description}
              icon={meta.icon}
              color={card.color}
              loading={loadingMetrics}
              action={meta.action}
            />
          );
        })}
      </div>

      {/* Alertas de Cuidado Pastoral (3+ faltas seguidas) */}
      {(metrics?.alertasAusencia.length ?? 0) > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            {t('absenceAlertsTitle')} ({metrics!.alertasAusencia.length})
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {metrics!.alertasAusencia.map((alert) => {
              const waUrl = buildWhatsappUrl(alert.membroWhatsapp);
              return (
                <div
                  key={`${alert.grupoId}-${alert.membroId}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-white px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-gray-900">
                      {alert.membroNome}
                    </p>
                    <p className="truncate text-gray-500">
                      {alert.grupoNome} · {alert.faltasSeguidas} faltas seguidas
                    </p>
                  </div>
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-shrink-0 rounded-lg bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 hover:bg-emerald-100"
                    >
                      WhatsApp
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filtros */}
      <FilterShell
        actions={<FilterActions onClear={handleClear} onReload={refreshAll} loading={loading} />}
      >
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <FilterInput
            type="search"
            label={groupLabels.searchNameLabel}
            value={formState.search}
            onChange={(e) => setFormState((prev) => ({ ...prev, search: e.target.value }))}
            placeholder={t('searchPlaceholder')}
          />
          <FilterSelect
            label="Status"
            value={formState.status}
            onChange={(e) =>
              setFormState((prev) => ({ ...prev, status: e.target.value as '' | StatusGrupo }))
            }
          >
            <option value="">{t('allStatuses')}</option>
            <option value="ATIVO">Ativo</option>
            <option value="EM_PAUSA">Em pausa</option>
            <option value="ENCERRADO">Encerrado</option>
          </FilterSelect>
          <FilterSelect
            label="Dia da semana"
            value={formState.diaSemana}
            onChange={(e) =>
              setFormState((prev) => ({ ...prev, diaSemana: e.target.value }))
            }
          >
            <option value="">{t('allDays')}</option>
            {Object.entries(WEEKDAY_NAMES).map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </FilterSelect>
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
        </div>
      </FilterShell>

      {combinedError && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{combinedError}</span>
          <button
            type="button"
            onClick={refreshAll}
            className="shrink-0 font-semibold underline underline-offset-2"
          >
            {t('retry')}
          </button>
        </div>
      )}

      {/* Listagem */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-52 rounded-2xl border border-gray-200 bg-white p-5 animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title={t('emptyTitle')}
          description={t('emptyDescription')}
          action={
            isAdminOrStaff ? (
              <button
                type="button"
                onClick={() => {
                  setEditingGrupo(null);
                  setFormOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-medium text-brand-foreground"
              >
                <Plus className="h-4 w-4" />
                {groupLabels.createCta}
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((grupo) => {
            const st = STATUS_BADGE[grupo.status];
            const weekly = getWeeklyBadge(grupo.weeklyReportStatus, t);
            const scheduleLabel =
              grupo.diaSemana !== null && grupo.diaSemana !== undefined
                ? `${WEEKDAY_NAMES[grupo.diaSemana] ?? ''}${grupo.horario ? ` às ${grupo.horario}` : ''}`
                : grupo.horario || 'Horário flexível';
            const locationLabel = [grupo.bairro, grupo.cidade]
              .filter(Boolean)
              .join(' · ');

            return (
              <div
                key={grupo.id}
                className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-gray-300"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-gray-900">
                        {grupo.nome}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${st.cls}`}
                        >
                          {st.label}
                        </span>
                        {(grupo.perfis ?? []).filter((p) => p !== 'MISTO').map((p) => (
                          <span
                            key={p}
                            className="rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-600"
                          >
                            {PERFIL_LABELS[p]}
                          </span>
                        ))}
                        <span className="rounded-full border border-gray-200 bg-white px-2 py-0.5 text-[11px] font-medium text-gray-500">
                          {FREQUENCIA_LABELS[grupo.frequencia ?? 'SEMANAL']}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${weekly.cls}`}
                    >
                      {weekly.label}
                    </span>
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
                    <p className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-gray-400" />
                      {grupo.activeMembersCount ?? grupo.membros?.length ?? 0}{' '}
                      {(grupo.activeMembersCount ?? grupo.membros?.length ?? 0) === 1
                        ? 'membro'
                        : 'membros'}
                    </p>
                    {formatLastMeeting(grupo.lastMeetingDate) && (
                      <p className="flex items-center gap-1.5 text-gray-500">
                        <History className="h-3.5 w-3.5 text-gray-400" />
                        Último encontro: {formatLastMeeting(grupo.lastMeetingDate)}
                      </p>
                    )}
                  </div>

                  {(() => {
                    const lideres = (grupo.membros ?? []).filter(
                      (m) => m.role === 'LEADER' || m.role === 'CO_LEADER',
                    );
                    if (lideres.length === 0) return null;
                    return (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {lideres.slice(0, 2).map((l) => (
                          <span
                            key={l.id}
                            className="rounded-lg bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700"
                          >
                            {l.role === 'LEADER' ? 'Líder: ' : 'Co-líder: '}
                            {l.membro.nomeExibicao || l.membro.nome}
                          </span>
                        ))}
                        {lideres.length > 2 && (
                          <span
                            title={lideres
                              .slice(2)
                              .map(
                                (l) =>
                                  `${l.role === 'LEADER' ? 'Líder' : 'Co-líder'}: ${l.membro.nomeExibicao || l.membro.nome}`,
                              )
                              .join(', ')}
                            className="rounded-lg bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600"
                          >
                            +{lideres.length - 2}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEncontro(null);
                      setAttendanceTarget(grupo);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-semibold text-brand-foreground hover:opacity-95 transition"
                  >
                    <CalendarCheck2 className="h-3.5 w-3.5" />
                    {t('recordAttendance')}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setHistoryTarget(grupo)}
                      title="Histórico de encontros"
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      <History className="h-3.5 w-3.5" />
                      Histórico
                    </button>
                    <button
                      type="button"
                      onClick={() => setMembersTarget(grupo)}
                      title="Gerenciar membros e líderes"
                      className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      Gerenciar
                    </button>
                    {isAdminOrStaff && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGrupo(grupo);
                          setFormOpen(true);
                        }}
                        title={t('editGroup')}
                        className="p-2 border border-gray-200 hover:border-blue-200 rounded-xl bg-white hover:bg-blue-50 text-blue-600 transition-all flex items-center justify-center"
                        aria-label={`Editar ${grupo.nome}`}
                      >
                        <Pencil className="w-4 h-4 text-blue-600" />
                      </button>
                    )}
                    {isAdminOrStaff && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(grupo)}
                        title="Excluir"
                        className="p-2 border border-gray-200 hover:border-red-200 rounded-xl bg-white hover:bg-red-50 text-red-500 transition-all flex items-center justify-center"
                        aria-label={`Excluir ${grupo.nome}`}
                      >
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isAdminOrStaff && (
        <GrupoFormModal
          open={formOpen}
          onClose={() => setFormOpen(false)}
          onSaved={refreshAll}
          grupo={editingGrupo}
          singularLabel={groupLabels.singular}
          createTitle={groupLabels.createCta}
        />
      )}

      <GrupoMembersModal
        open={Boolean(membersTarget)}
        grupoId={membersTarget?.id ?? null}
        grupoNome={membersTarget?.nome}
        onClose={() => setMembersTarget(null)}
        onUpdated={refreshAll}
      />

      <GrupoMeetingAttendanceModal
        open={Boolean(attendanceTarget)}
        grupoId={attendanceTarget?.id ?? null}
        grupoNome={attendanceTarget?.nome}
        initialEncontro={editingEncontro}
        onClose={() => {
          setAttendanceTarget(null);
          setEditingEncontro(null);
        }}
        onSaved={refreshAll}
      />

      <GrupoHistoryModal
        open={Boolean(historyTarget)}
        grupoId={historyTarget?.id ?? null}
        grupoNome={historyTarget?.nome}
        onClose={() => setHistoryTarget(null)}
        onEditEncontro={(enc) => {
          const target = historyTarget;
          setHistoryTarget(null);
          setEditingEncontro(enc);
          setAttendanceTarget(target);
        }}
        onChanged={refreshAll}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title={`Excluir ${groupLabels.singular}`}
        description={`Deseja realmente excluir "${deleteTarget?.nome ?? ''}"? Esta ação remove os encontros e vínculos deste grupo.`}
        confirmLabel={deleting ? 'Excluindo...' : 'Excluir'}
        onConfirm={() => void handleDeleteConfirmed()}
        onCancel={() => setDeleteTarget(null)}
      />

      {isAdminOrStaff && (
        <GrupoUnassignedMembersModal
          open={unassignedModalOpen}
          onClose={() => setUnassignedModalOpen(false)}
        />
      )}
    </div>
  );
}
