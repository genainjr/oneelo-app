'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useEscalas } from '@/hooks/use-escalas';
import { useTranslations } from 'next-intl';
import { PageHeader } from '@/components/app/page-header';
import { Skeleton } from '@/components/app/skeleton';
import { EmptyState } from '@/components/app/empty-state';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { FilterShell, FilterActions } from '@/components/app/filter-shell';
import { FilterSelect } from '@/components/app/filter-field';
import { useFilterState } from '@/hooks/use-filter-state';
import { ModalShell, ModalFooter, ModalError } from '@/components/app/modal-shell';
import { SelectField, TextareaField } from '@/components/app/form-field';
import { useAuthUser } from '@/contexts/auth-user-context';
import { api, HttpError } from '@/lib/api';
import {
  Escala,
  EscalaItem,
  EventoElegivelEscala,
  Ministerio,
  MinisterioMembro,
  ModoCriacaoEscala,
  AuthUser,
  StatusEscala,
} from '@/types';
import { MONTH_KEYS } from '@/components/app/escala-shared';
import { WeekdaySelector } from '@/components/app/weekday-selector';
import { CreationModeSelector } from '@/components/app/creation-mode-selector';
import { StatusBadge } from '@/components/app/status-badge';
import { EscalaGrid } from '@/components/app/escala-grid';
import { LiturgiaEscalasSettings } from '@/components/app/liturgia-escalas-settings';
import { AgendamentoExportacaoTab } from '@/components/escalas/agendamento-exportacao-tab';

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function normalizeScheduleConflictMessage(message: string) {
  if (!message.toLowerCase().includes('membro ja esta escalado neste dia')) {
    return message;
  }

  const match = message.match(/em\s+(.+?)\s+\((.+?)\)\./i);
  const context = match ? ` em ${match[1]} (${match[2]})` : '';

  return `Este membro já está escalado neste dia${context}. Escolha outro membro ou entre em contato com a liderança desse ministério.`;
}

export default function EscalasPage() {
  const t = useTranslations('schedules');
  const tGrid = useTranslations('schedules.grid');
  const hoje = new Date();

  const {
    escalas,
    loading,
    error,
    refetch,
    applyFilter,
    createEscala,
    getEventosElegiveis,
    updateEscala,
    deleteEscala,
    addDia,
    updateDiaEvento,
    removeDia,
    reorderDias,
    addMembroItem,
    removeMembroItem,
    updateMembroItemStatus,
    toggleCelula,
  } = useEscalas({
    mes: String(hoje.getMonth() + 1),
    ano: String(hoje.getFullYear()),
  });

  const { user: currentUser } = useAuthUser();
  const canManageEscalaSettings =
    currentUser?.role === 'ADMIN' || currentUser?.role === 'STAFF';
  const [activeTab, setActiveTab] = useState<'escalas' | 'regras' | 'agendamento'>('escalas');
  const [ministerios, setMinisterios] = useState<Ministerio[]>([]);
  const [selectedEscala, setSelectedEscala] = useState<Escala | null>(null);
  const [detailedEscala, setDetailedEscala] = useState<Escala | null>(null);
  const [initialEventosElegiveis, setInitialEventosElegiveis] = useState<EventoElegivelEscala[] | undefined>(undefined);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [ministryMembers, setMinistryMembers] = useState<MinisterioMembro[]>([]);

  const {
    formState: filterState,
    setField: setFilterField,
    handleClear: handleClearFilters,
    handleSubmit: handleFilterSubmit,
  } = useFilterState({
    initialState: {
      mes: String(hoje.getMonth() + 1),
      ano: String(hoje.getFullYear()),
      ministerioId: '',
    },
    onApply: (filters) => {
      applyFilter({
        mes: filters.mes,
        ano: filters.ano,
        ministerioId: filters.ministerioId || undefined,
      });
    },
  });

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newMes, setNewMes] = useState(hoje.getMonth() + 1);
  const [newAno, setNewAno] = useState(hoje.getFullYear());
  const [newMinId, setNewMinId] = useState('');
  const [newObs, setNewObs] = useState('');
  const [newModoCriacao, setNewModoCriacao] = useState<ModoCriacaoEscala>('DIAS_SEMANA');
  const [newDiasSemana, setNewDiasSemana] = useState<number[]>([]);
  const [eventosElegiveis, setEventosElegiveis] = useState<EventoElegivelEscala[]>([]);
  const [selectedEventoIds, setSelectedEventoIds] = useState<string[]>([]);
  const [loadingEventos, setLoadingEventos] = useState(false);
  const [eventosError, setEventosError] = useState('');
  const [eventosRetry, setEventosRetry] = useState(0);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [aiToastOpen, setAiToastOpen] = useState(false);
  const [pendingConfirmAction, setPendingConfirmAction] = useState<{
    type: 'deleteEscala' | 'removeDia';
    label: string;
    diaId?: string;
  } | null>(null);
  const [pendingStatusEscala, setPendingStatusEscala] = useState<Escala | null>(null);
  const [pendingWarningConflict, setPendingWarningConflict] = useState<{
    diaId: string;
    membroId: string;
    funcaoId: string;
    message: string;
    conflitos: Array<{ mensagem: string }>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  function showToast(msg: string, type: 'success' | 'error' = 'success') {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }

    const normalizedMsg = type === 'error' ? normalizeScheduleConflictMessage(msg) : msg;

    setToast({ msg: normalizedMsg, type });
    toastTimeoutRef.current = setTimeout(() => setToast(null), type === 'error' ? 12000 : 4000);
  }

  function closeToast() {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    setToast(null);
  }

  useEffect(() => () => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
  }, []);

  useEffect(() => {
    api.get<Ministerio[]>('/api/ministerios').then(d => setMinisterios(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isCreateOpen || newModoCriacao !== 'EVENTOS' || !newMinId) {
      return;
    }

    let active = true;
    getEventosElegiveis({ ministerioId: newMinId, mes: newMes, ano: newAno })
      .then((eventos) => {
        if (active) setEventosElegiveis(Array.isArray(eventos) ? eventos : []);
      })
      .catch((err: unknown) => {
        if (active) {
          setEventosElegiveis([]);
          setEventosError(getErrorMessage(err, t('modal.eventsError')));
        }
      })
      .finally(() => {
        if (active) setLoadingEventos(false);
      });

    return () => {
      active = false;
    };
  }, [eventosRetry, getEventosElegiveis, isCreateOpen, newAno, newMes, newMinId, newModoCriacao, t]);

  async function fetchDetail(escala: Escala) {
    setLoadingDetail(true);
    setDetailedEscala(null);
    setInitialEventosElegiveis(undefined);
    setSelectedEscala(escala);
    const canManageEscala =
      canManageTenant ||
      (currentUser?.role === 'BASIC' &&
        !!escala.ministerioId &&
        ledMinisterioIds.has(escala.ministerioId));
    const shouldLoadEventos =
      canManageEscala && escala.status !== 'ENCERRADA' && !!escala.ministerioId;

    try {
      const [data, min, eventos] = await Promise.all([
        api.get<Escala>(`/api/escalas/${escala.id}`),
        escala.ministerioId
          ? api.get<Ministerio>(`/api/ministerios/${escala.ministerioId}`)
          : Promise.resolve(null),
        shouldLoadEventos
          ? getEventosElegiveis({
              ministerioId: escala.ministerioId,
              mes: escala.mes,
              ano: escala.ano,
            }).catch(() => undefined)
          : Promise.resolve(undefined),
      ]);
      setInitialEventosElegiveis(Array.isArray(eventos) ? eventos : undefined);
      setDetailedEscala(data);
      setMinistryMembers(min?.membros || []);
    } catch {
      showToast(t('errorLoadDetail'), 'error');
    } finally {
      setLoadingDetail(false);
    }
  }

  async function refreshDetail() {
    if (!selectedEscala) return;
    setLoadingDetail(true);
    try {
      const data = await api.get<Escala>(`/api/escalas/${selectedEscala.id}`);
      setDetailedEscala(data);
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newMinId) return;
    setCreateError('');
    setCreating(true);
    try {
      const created = await createEscala({
        mes: newMes,
        ano: newAno,
        ministerioId: newMinId,
        observacoes: newObs || undefined,
        modoCriacao: newModoCriacao,
        diasSemana: newModoCriacao === 'DIAS_SEMANA' ? newDiasSemana : undefined,
        eventoIds: newModoCriacao === 'EVENTOS' ? selectedEventoIds : undefined,
      });
      setIsCreateOpen(false);
      setNewMinId('');
      setNewObs('');
      setNewDiasSemana([]);
      setNewModoCriacao('DIAS_SEMANA');
      setSelectedEventoIds([]);
      setEventosElegiveis([]);
      setCreateError('');
      showToast('Escala mensal criada com sucesso!');
      fetchDetail(created);
    } catch (err: unknown) {
      const message = getErrorMessage(err, 'Erro ao criar escala.');
      setCreateError(message);
      showToast(message, 'error');
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdateStatus(status: StatusEscala) {
    if (!selectedEscala) return;
    setConfirmLoading(true);
    try {
      const updated = await updateEscala(selectedEscala.id, { status });
      setDetailedEscala((prev) => (prev ? { ...prev, status: updated.status } : updated));
      setSelectedEscala((prev) => (prev ? { ...prev, status: updated.status } : updated));
      setPendingStatusEscala(null);
      showToast('Status atualizado!');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Erro ao atualizar status.'), 'error');
    } finally {
      setConfirmLoading(false);
    }
  }

  async function handleDelete() {
    if (!selectedEscala) return;
    const mesNome = t(`months.${selectedEscala.mes}` as never);
    setPendingConfirmAction({
      type: 'deleteEscala',
      label: t('deleteConfirm', { month: mesNome, year: selectedEscala.ano }),
    });
  }

  async function executePendingAction() {
    if (!pendingConfirmAction) return;
    setConfirmLoading(true);
    try {
      if (pendingConfirmAction.type === 'deleteEscala' && selectedEscala) {
        await deleteEscala(selectedEscala.id);
        setSelectedEscala(null);
        setDetailedEscala(null);
        showToast('Escala removida.');
      } else if (pendingConfirmAction.type === 'removeDia' && pendingConfirmAction.diaId) {
        await removeDia(pendingConfirmAction.diaId);
        await refreshDetail();
      }
      setPendingConfirmAction(null);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Erro ao executar ação.'), 'error');
    } finally {
      setConfirmLoading(false);
    }
  }

  async function confirmWarningAllocation() {
    if (!pendingWarningConflict) return;
    const { diaId, membroId, funcaoId } = pendingWarningConflict;
    setConfirmLoading(true);
    try {
      const item = await addMembroItem(diaId, membroId, funcaoId, undefined, true);
      appendEscalaItem(diaId, item);
      setPendingWarningConflict(null);
      showToast('Membro escalado com sucesso!');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Erro ao confirmar alocação.'), 'error');
    } finally {
      setConfirmLoading(false);
    }
  }

  async function handleToggleCelula(diaId: string, funcaoId: string, ocultar: boolean) {
    // Atualização otimista
    setDetailedEscala((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        dias: prev.dias?.map((dia) => {
          if (dia.id !== diaId) return dia;
          const atuais = dia.funcoesOcultas ?? [];
          const novas = ocultar
            ? [...atuais, { funcaoId }]
            : atuais.filter((o) => o.funcaoId !== funcaoId);
          return { ...dia, funcoesOcultas: novas };
        }),
      };
    });

    try {
      await toggleCelula(diaId, funcaoId, ocultar);
    } catch {
      showToast('Erro ao atualizar célula.', 'error');
      await refreshDetail();
    }
  }

  function appendEscalaItem(diaId: string, item: EscalaItem) {
    setDetailedEscala((prev) => {
      if (!prev) return prev;

      return {
        ...prev,
        dias: prev.dias?.map((dia) => {
          if (dia.id !== diaId) return dia;

          const itens = dia.itens ?? [];
          const nextItens = itens.some((current) => current.id === item.id)
            ? itens.map((current) => (current.id === item.id ? item : current))
            : [...itens, item];

          return { ...dia, itens: nextItens };
        }),
      };
    });
  }

  function removeEscalaItem(itemId: string) {
    setDetailedEscala((prev) => {
      if (!prev) return prev;

      return {
        ...prev,
        dias: prev.dias?.map((dia) => ({
          ...dia,
          itens: dia.itens?.filter((item) => item.id !== itemId) ?? [],
        })),
      };
    });
  }

  const canManageTenant = currentUser?.role === 'ADMIN' || currentUser?.role === 'STAFF';
  const ledMinisterioIds = new Set(ministerios.map((m) => m.id));
  const canCreateEscala =
    canManageTenant ||
    (currentUser?.role === 'BASIC' && ledMinisterioIds.size > 0);
  const canManageSelectedEscala =
    canManageTenant ||
    (currentUser?.role === 'BASIC' &&
      !!detailedEscala?.ministerioId &&
      ledMinisterioIds.has(detailedEscala.ministerioId));
  const canEditSelectedEscala =
    canManageSelectedEscala && detailedEscala?.status !== 'ENCERRADA';
  const anos = Array.from({ length: 4 }, (_, i) => hoje.getFullYear() - 1 + i);

  const STATUS_LABELS: Record<string, string> = {
    RASCUNHO: t('status.RASCUNHO'),
    PUBLICADA: t('status.PUBLICADA'),
    ENCERRADA: t('status.ENCERRADA'),
  };
  const STATUS_ESCALA_BADGE_COLOR: Record<StatusEscala, string> = {
    RASCUNHO: 'bg-gray-50 text-gray-700 border-gray-150',
    PUBLICADA: 'bg-blue-50 text-blue-700 border-blue-150',
    ENCERRADA: 'bg-emerald-50 text-emerald-700 border-emerald-150',
  };
  const STATUS_ACTION_ICON_CLASS: Record<StatusEscala, string> = {
    RASCUNHO: 'text-gray-600',
    PUBLICADA: 'text-blue-800',
    ENCERRADA: 'text-emerald-800',
  };
  const statusTransitionOptions: StatusEscala[] = pendingStatusEscala?.status === 'PUBLICADA'
    ? ['RASCUNHO', 'ENCERRADA']
    : pendingStatusEscala?.status === 'ENCERRADA'
      ? ['PUBLICADA']
      : ['PUBLICADA'];
  const statusCardIndicatorClass =
    'inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border px-2.5 py-0.5 text-xs font-bold';

  return (
    <div className="p-6 max-w-full mx-auto space-y-6">
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 flex max-w-md items-start gap-3 rounded-2xl border px-5 py-3.5 text-sm font-medium shadow-xl animate-in slide-in-from-bottom-3 ${
          toast.type === 'success' ? 'bg-green-50 text-green-800 border-green-200' : 'bg-red-50 text-red-800 border-red-200'
        }`}>
          <svg className="mt-0.5 h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            {toast.type === 'success'
              ? <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              : <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
            }
          </svg>
          <span className="flex-1 leading-relaxed">{toast.msg}</span>
          <button
            type="button"
            onClick={closeToast}
            aria-label="Fechar mensagem"
            className={`-mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition ${
              toast.type === 'success'
                ? 'text-green-700 hover:bg-green-100'
                : 'text-red-700 hover:bg-red-100'
            }`}
          >
            ×
          </button>
        </div>
      )}

      <PageHeader
        title={t('title')}
        description={t('description')}
        stackActionsOnMobile
        action={
          <div className="flex items-center gap-2 max-sm:flex-col max-sm:w-full">
            <button
              type="button"
              onClick={() => setAiToastOpen(true)}
              title={t('ai.badge')}
              className="flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground shadow-sm transition-all hover:bg-brand-hover max-sm:w-full"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              {t('generateAI')}
              <span className="rounded-md bg-brand-foreground/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-brand-foreground">
                {t('aiComingSoon')}
              </span>
            </button>
            {canCreateEscala && (
              <button
                id="btn-nova-escala"
                onClick={() => setIsCreateOpen(true)}
                className="flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground shadow-sm transition-all hover:bg-brand-hover max-sm:w-full"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                {t('new')}
              </button>
            )}
          </div>
        }
      />

      <ModalShell
        isOpen={aiToastOpen}
        title={t('ai.title')}
        description={t('ai.badge')}
        icon={
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
        }
        onClose={() => setAiToastOpen(false)}
        size="sm"
        footer={
          <ModalFooter
            onCancel={() => setAiToastOpen(false)}
            type="button"
            onClick={() => setAiToastOpen(false)}
          />
        }
      >
        <div className="px-6 py-5 space-y-3">
          <p className="text-sm text-gray-500 leading-relaxed">{t('ai.description')}</p>
          <div className="space-y-2">
            {[t('ai.feature1'), t('ai.feature2'), t('ai.feature3')].map((item) => (
              <div key={item} className="flex items-center gap-2 text-xs text-gray-600">
                <svg className="w-3.5 h-3.5 text-accent-ink flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                {item}
              </div>
            ))}
          </div>
        </div>
      </ModalShell>

      <div className="border-b border-gray-200 mb-6">
        <div className="flex flex-wrap gap-2 pb-2 sm:gap-6 sm:pb-0">
          <button
            type="button"
            onClick={() => setActiveTab('escalas')}
            className={`min-h-11 justify-center rounded-xl px-3 text-sm font-semibold transition-all flex items-center gap-2 sm:min-h-0 sm:rounded-none sm:border-b-2 sm:px-1 sm:py-3.5 ${
              activeTab === 'escalas'
                ? 'bg-accent-soft text-accent-ink sm:bg-transparent sm:border-accent-ink sm:text-accent-ink'
                : 'text-gray-500 hover:text-gray-700 sm:border-transparent'
            }`}
          >
            Escalas
          </button>
          {canManageEscalaSettings && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('regras')}
                className={`min-h-11 justify-center rounded-xl px-3 text-sm font-semibold transition-all flex items-center gap-2 sm:min-h-0 sm:rounded-none sm:border-b-2 sm:px-1 sm:py-3.5 ${
                  activeTab === 'regras'
                    ? 'bg-accent-soft text-accent-ink sm:bg-transparent sm:border-accent-ink sm:text-accent-ink'
                    : 'text-gray-500 hover:text-gray-700 sm:border-transparent'
                }`}
              >
                Regras de Compatibilidade
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('agendamento')}
                className={`min-h-11 justify-center rounded-xl px-3 text-sm font-semibold transition-all flex items-center gap-2 sm:min-h-0 sm:rounded-none sm:border-b-2 sm:px-1 sm:py-3.5 ${
                  activeTab === 'agendamento'
                    ? 'bg-accent-soft text-accent-ink sm:bg-transparent sm:border-accent-ink sm:text-accent-ink'
                    : 'text-gray-500 hover:text-gray-700 sm:border-transparent'
                }`}
              >
                Exportação Automática
              </button>
            </>
          )}
        </div>
      </div>

      {canManageEscalaSettings && activeTab === 'regras' ? (
        <LiturgiaEscalasSettings mode="compatibilidade" />
      ) : canManageEscalaSettings && activeTab === 'agendamento' ? (
        <AgendamentoExportacaoTab />
      ) : (
        <>
      <FilterShell
        className="mb-6"
        onSubmit={handleFilterSubmit}
        actions={
          <FilterActions
            clearLabel="Limpar"
            reloadLabel="Recarregar"
            onClear={() => handleClearFilters()}
            onReload={refetch}
            loading={loading}
          />
        }
      >
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 items-end">
          <FilterSelect
            id="filter-mes"
            label={t('filter.month')}
            value={filterState.mes}
            onChange={(e) => setFilterField('mes', e.target.value)}
          >
            {MONTH_KEYS.map((m) => <option key={m} value={String(m)}>{t(`months.${m}`)}</option>)}
          </FilterSelect>
          <FilterSelect
            id="filter-ano"
            label={t('filter.year')}
            value={filterState.ano}
            onChange={(e) => setFilterField('ano', e.target.value)}
          >
            {anos.map(a => <option key={a} value={String(a)}>{a}</option>)}
          </FilterSelect>
          <FilterSelect
            id="filter-ministerio"
            label={t('filter.ministry')}
            value={filterState.ministerioId}
            onChange={(e) => setFilterField('ministerioId', e.target.value)}
          >
            <option value="">{t('filter.all')}</option>
            {ministerios.filter((m) => m.ativo && m.usaEscalas).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </FilterSelect>
        </div>
      </FilterShell>

      {error && (
        <div className="p-4 text-sm text-red-700 bg-red-50 border border-red-100 rounded-2xl flex justify-between items-center">
          {t('errorLoading')}
          <button onClick={refetch} className="underline font-semibold hover:text-red-800">Recarregar</button>
        </div>
      )}

      {/* ─── Seletor de escalas (faixa horizontal) ─────────────────────────── */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wide px-1">
          {t(`months.${parseInt(filterState.mes)}` as never)} / {filterState.ano}
        </h2>

        {loading ? (
          <div className="flex gap-3 overflow-x-auto pb-1">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-[88px] w-56 shrink-0 rounded-2xl" />
            ))}
          </div>
        ) : escalas.length === 0 ? (
          <EmptyState
            title={t('noSchedules')}
            description={canCreateEscala ? t('noSchedulesDesc') : undefined}
          />
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
            {escalas.map((e) => (
              <button
                key={e.id}
                id={`escala-card-${e.id}`}
                onClick={() => fetchDetail(e)}
                className={`shrink-0 w-56 text-left p-4 rounded-2xl border transition-all ${
                  selectedEscala?.id === e.id
                    ? 'border-accent-soft-border bg-accent-soft shadow-sm'
                    : 'border-gray-100 bg-white hover:border-gray-200 hover:shadow-sm'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-gray-800 text-sm">{e.ministerio?.nome || '—'}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{t(`months.${e.mes}` as never)} / {e.ano}</p>
                  </div>
                  <StatusBadge
                    label={STATUS_LABELS[e.status]}
                    className={`${statusCardIndicatorClass} ${STATUS_ESCALA_BADGE_COLOR[e.status]}`}
                  />
                </div>
                <div className="mt-2 text-xs text-gray-400">
                  {e._count?.dias ?? 0} {e._count?.dias === 1 ? 'dia' : 'dias'} cadastrado{e._count?.dias === 1 ? '' : 's'}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ─── Grade da Escala (largura total) ───────────────────────────────── */}
      <div>
          {!selectedEscala ? (
            <div className="flex items-center justify-center h-full min-h-[300px] bg-gray-50 rounded-2xl border border-dashed border-gray-200">
              <div className="text-center text-sm text-gray-400 space-y-1">
                <svg className="w-10 h-10 mx-auto text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <p className="font-medium">{t('selectSchedule')}</p>
                <p className="text-xs">{t('selectScheduleDesc')}</p>
              </div>
            </div>
          ) : loadingDetail ? (
            <div className="space-y-4">
              <Skeleton className="h-12 rounded-2xl" />
              <Skeleton className="h-64 rounded-2xl bg-gray-50 border border-gray-100" />
            </div>
          ) : detailedEscala ? (
            <div className="space-y-4">
              <div className="bg-white border border-gray-100 rounded-2xl px-5 py-4 shadow-xs flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="text-base font-bold text-gray-800">
                    {detailedEscala.ministerio?.nome} — {t(`months.${detailedEscala.mes}` as never)} {detailedEscala.ano}
                  </h2>
                  {detailedEscala.observacoes && (
                    <p className="text-xs text-gray-500 mt-0.5">{detailedEscala.observacoes}</p>
                  )}
                </div>
                <div className="ml-auto flex w-full items-center justify-end gap-2 sm:w-auto">
                  {canManageSelectedEscala && (
                    <>
                      <button
                        id="btn-status-escala"
                        type="button"
                        onClick={() => setPendingStatusEscala(detailedEscala)}
                        className="flex items-center justify-center rounded-xl border border-gray-200 bg-white p-2 text-gray-600 transition-all hover:border-gray-300 hover:bg-gray-50"
                        title={t('statusActions.changeStatus')}
                        aria-label={t('statusActions.changeStatus')}
                      >
                        {detailedEscala.status === 'RASCUNHO' ? (
                          <svg className={`h-4 w-4 ${STATUS_ACTION_ICON_CLASS[detailedEscala.status]}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2m5-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                          </svg>
                        ) : detailedEscala.status === 'PUBLICADA' ? (
                          <svg className={`h-4 w-4 ${STATUS_ACTION_ICON_CLASS[detailedEscala.status]}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z" />
                          </svg>
                        ) : (
                          <svg className={`h-4 w-4 ${STATUS_ACTION_ICON_CLASS[detailedEscala.status]}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                          </svg>
                        )}
                      </button>
                      <button
                        onClick={handleDelete}
                        className="flex items-center justify-center rounded-xl border border-red-100 bg-white p-2 text-red-500 transition-all hover:bg-red-50"
                        title={t('deleteTitle')}
                        aria-label={t('deleteTitle')}
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M19 7l-.867 12.142A2 2 0 0 1 16.138 21H7.862a2 2 0 0 1-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v3M4 7h16"
                          />
                        </svg>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <EscalaGrid
                escala={detailedEscala}
                ministryMembers={ministryMembers}
                initialEventosElegiveis={initialEventosElegiveis}
                canManage={canEditSelectedEscala}
                tGrid={tGrid}
                onToggleCelula={handleToggleCelula}
                onAddMembro={async (diaId, membroId, funcaoId) => {
                  try {
                    const item = await addMembroItem(diaId, membroId, funcaoId);
                    appendEscalaItem(diaId, item);
                  } catch (err: unknown) {
                    if (err instanceof HttpError && err.status === 409) {
                      const data = err.data as any;
                      if (data?.requerConfirmacao) {
                        setPendingWarningConflict({
                          diaId,
                          membroId,
                          funcaoId,
                          message: data.message || 'Existem avisos de compatibilidade para este membro.',
                          conflitos: Array.isArray(data.conflitos) ? data.conflitos : [],
                        });
                        return;
                      }
                      const message = data?.message || 'Conflito de escala impede esta alocação.';
                      showToast(message, 'error');
                      throw err;
                    }
                    showToast(getErrorMessage(err, 'Erro ao adicionar membro na escala.'), 'error');
                    throw err;
                  }
                }}
                onRemoveMembro={async (itemId) => {
                  try {
                    await removeMembroItem(itemId);
                    removeEscalaItem(itemId);
                  } catch (err: unknown) {
                    showToast(getErrorMessage(err, 'Erro ao remover membro da escala.'), 'error');
                    throw err;
                  }
                }}
                onUpdateItemStatus={async (itemId, statusConfirmacao) => {
                  try {
                    await updateMembroItemStatus(itemId, statusConfirmacao);
                    await refreshDetail();
                    showToast('Status de confirmação atualizado.');
                  } catch (err: unknown) {
                    showToast(getErrorMessage(err, 'Erro ao atualizar status de confirmação.'), 'error');
                  }
                }}
                onAddDia={async (data, titulo) => {
                  await addDia(detailedEscala.id, data, titulo);
                  await refreshDetail();
                }}
                onUpdateDiaEvento={async (diaId, eventoId) => {
                  try {
                    await updateDiaEvento(diaId, eventoId);
                    await refreshDetail();
                    showToast(tGrid('eventLinkUpdated'));
                  } catch (err: unknown) {
                    showToast(getErrorMessage(err, tGrid('eventLinkError')), 'error');
                    throw err;
                  }
                }}
                getEventosElegiveis={getEventosElegiveis}
                onRemoveDia={async (diaId) => {
                  setPendingConfirmAction({
                    type: 'removeDia',
                    label: tGrid('removeDayConfirm'),
                    diaId,
                  });
                }}
                onReorderDias={async (diaIds) => {
                  await reorderDias(detailedEscala.id, diaIds);
                }}
              />
            </div>
          ) : null}
      </div>

      {/* ─── Modal Criar Escala ───────────────────────────────────────────────── */}
      <ModalShell
        isOpen={isCreateOpen}
        title={t('modal.title')}
        onClose={() => {
          setIsCreateOpen(false);
          setCreateError('');
        }}
        size="md"
        height="viewport"
        footer={
          <ModalFooter
            form="escala-form"
            onCancel={() => {
              setIsCreateOpen(false);
              setCreateError('');
            }}
            loading={creating}
            disabled={
              !newMinId ||
              (newModoCriacao === 'DIAS_SEMANA' && newDiasSemana.length === 0) ||
              (newModoCriacao === 'EVENTOS' && selectedEventoIds.length === 0)
            }
          />
        }
      >
        <form id="escala-form" onSubmit={handleCreate}>
          <div className="space-y-4 p-6">
            {createError && <ModalError message={createError} />}

            <div className="grid grid-cols-2 gap-4">
              <SelectField
                id="create-mes"
                label={t('modal.month')}
                required
                value={newMes}
                onChange={(e) => {
                  setNewMes(parseInt(e.target.value));
                  setSelectedEventoIds([]);
                  setEventosElegiveis([]);
                  setEventosError('');
                  if (newModoCriacao === 'EVENTOS' && newMinId) setLoadingEventos(true);
                }}
              >
                {MONTH_KEYS.map((m) => <option key={m} value={m}>{t(`months.${m}`)}</option>)}
              </SelectField>
              <SelectField
                id="create-ano"
                label={t('modal.year')}
                required
                value={newAno}
                onChange={(e) => {
                  setNewAno(parseInt(e.target.value));
                  setSelectedEventoIds([]);
                  setEventosElegiveis([]);
                  setEventosError('');
                  if (newModoCriacao === 'EVENTOS' && newMinId) setLoadingEventos(true);
                }}
              >
                {anos.map(a => <option key={a} value={a}>{a}</option>)}
              </SelectField>
            </div>

            <SelectField
              id="create-ministerio"
              label={t('modal.ministry')}
              value={newMinId}
              required
              onChange={(e) => {
                const ministerioId = e.target.value;
                setNewMinId(ministerioId);
                setSelectedEventoIds([]);
                setEventosElegiveis([]);
                setEventosError('');
                setLoadingEventos(newModoCriacao === 'EVENTOS' && Boolean(ministerioId));
              }}
            >
              <option value="">{t('modal.ministryPlaceholder')}</option>
              {ministerios.filter(m => m.ativo && m.usaEscalas).map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </SelectField>

            <CreationModeSelector
              legend={t('modal.creationMode')}
              options={(['DIAS_SEMANA', 'EVENTOS', 'VAZIA'] as ModoCriacaoEscala[]).map((modo) => ({
                id: modo,
                title: t(`modal.modes.${modo}.title`),
                description: t(`modal.modes.${modo}.description`),
              }))}
              selected={newModoCriacao}
              columns={3}
              onChange={(modo) => {
                setNewModoCriacao(modo);
                setNewDiasSemana([]);
                setSelectedEventoIds([]);
                setEventosElegiveis([]);
                setEventosError('');
                setLoadingEventos(modo === 'EVENTOS' && Boolean(newMinId));
              }}
            />

            {newModoCriacao === 'DIAS_SEMANA' && <div className="space-y-2">
              <label className="text-xs font-bold text-gray-500 uppercase">{t('modal.weekdays')}</label>
              <p className="text-xs text-gray-400">{t('modal.weekdaysDesc')}</p>
              <WeekdaySelector
                selectedDays={newDiasSemana}
                onToggle={(weekday) => setNewDiasSemana((current) =>
                  current.includes(weekday) ? current.filter((day) => day !== weekday) : [...current, weekday]
                )}
                getLabel={(key) => t(`modal.days.${key}` as never)}
                ariaLabel={t('modal.weekdays')}
              />
              {newDiasSemana.length > 0 && (() => {
                const totalDias = new Date(newAno, newMes, 0).getDate();
                let count = 0;
                for (let d = 1; d <= totalDias; d++) {
                  if (newDiasSemana.includes(new Date(newAno, newMes - 1, d).getDay())) count++;
                }
                return (
                  <p className="text-xs text-accent-ink font-semibold">
                    {count === 1 ? t('modal.dayGenerated', { count }) : t('modal.daysGenerated', { count })}
                  </p>
                );
              })()}
            </div>}

            {newModoCriacao === 'EVENTOS' && (
              <div className="space-y-3" aria-live="polite">
                <div>
                  <p className="text-xs font-bold uppercase text-gray-500">{t('modal.events')}</p>
                  <p className="mt-1 text-xs text-gray-400">{t('modal.eventsDesc')}</p>
                </div>

                {!newMinId ? (
                  <p className="rounded-xl border border-dashed border-gray-200 p-4 text-sm text-gray-500">
                    {t('modal.selectMinistryFirst')}
                  </p>
                ) : loadingEventos ? (
                  <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, index) => (
                      <Skeleton key={index} className="h-20 rounded-xl" />
                    ))}
                  </div>
                ) : eventosError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <p>{eventosError}</p>
                    <button
                      type="button"
                      className="mt-2 font-semibold underline"
                      onClick={() => {
                        setLoadingEventos(true);
                        setEventosError('');
                        setEventosRetry((value) => value + 1);
                      }}
                    >
                      {t('modal.tryAgain')}
                    </button>
                  </div>
                ) : eventosElegiveis.length === 0 ? (
                  <EmptyState title={t('modal.noEvents')} description={t('modal.noEventsDesc')} />
                ) : (
                  <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {eventosElegiveis.map((evento) => {
                      const selected = selectedEventoIds.includes(evento.id);
                      const start = new Date(evento.dataInicio);
                      return (
                        <label
                          key={evento.id}
                          className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors ${
                            selected ? 'border-accent-ring bg-accent-soft' : 'border-gray-200 hover:border-accent-soft-border'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() =>
                              setSelectedEventoIds((current) =>
                                selected
                                  ? current.filter((id) => id !== evento.id)
                                  : [...current, evento.id],
                              )
                            }
                            className="mt-1 h-4 w-4 rounded border-gray-300 accent-accent-ring text-accent-ink focus:ring-accent-ring"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-gray-800">{evento.titulo}</span>
                            <span className="mt-1 block text-xs text-gray-500">
                              {start.toLocaleDateString()} · {start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              {' · '}{t(`modal.eventTypes.${evento.tipo}`)}
                              {evento.local ? ` · ${evento.local}` : ''}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                <p className="text-xs font-semibold text-accent-ink">
                  {t('modal.eventsSelected', { count: selectedEventoIds.length })}
                </p>
              </div>
            )}

            <div className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
              <span className="font-semibold">{t('modal.summary')}:</span>{' '}
              {newModoCriacao === 'DIAS_SEMANA' && t('modal.summaryWeekdays', { count: newDiasSemana.length })}
              {newModoCriacao === 'EVENTOS' && t('modal.summaryEvents', { count: selectedEventoIds.length })}
              {newModoCriacao === 'VAZIA' && t('modal.summaryEmpty')}
            </div>

            <TextareaField
              label={t('modal.notes')}
              value={newObs}
              onChange={(e) => setNewObs(e.target.value)}
              rows={2}
              placeholder={t('modal.notesPlaceholder')}
            />
          </div>
        </form>
      </ModalShell>

      <ModalShell
        isOpen={!!pendingStatusEscala}
        title={t('statusActions.changeStatus')}
        icon={
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
          </svg>
        }
        onClose={() => setPendingStatusEscala(null)}
        size="sm"
        bodyClassName="p-6"
        footer={
          <div className="ml-auto flex w-full flex-row flex-nowrap justify-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setPendingStatusEscala(null)}
              disabled={confirmLoading}
              className="shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold text-gray-600 transition-all hover:bg-gray-150 disabled:opacity-60 sm:px-4"
            >
              {t('modal.cancel')}
            </button>
            {statusTransitionOptions.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => handleUpdateStatus(status)}
                disabled={confirmLoading}
                className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-xl border px-3 py-2 text-sm font-semibold shadow-sm transition-all hover:shadow disabled:opacity-60 sm:px-5 ${
                  status === 'ENCERRADA'
                    ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                    : status === 'PUBLICADA'
                      ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'
                      : 'border-gray-500 bg-gray-500 text-white hover:bg-gray-600'
                }`}
              >
                {confirmLoading ? t('modal.processing') : STATUS_LABELS[status]}
              </button>
            ))}
          </div>
        }
      >
        <div className="text-sm leading-6 text-gray-600">
          {pendingStatusEscala
            ? t('statusActions.changeStatusDescription', {
                ministry: pendingStatusEscala.ministerio?.nome || '-',
                month: t(`months.${pendingStatusEscala.mes}` as never),
                year: pendingStatusEscala.ano,
              })
            : ''}
        </div>
      </ModalShell>

      <ConfirmDialog
        isOpen={!!pendingConfirmAction}
        title={pendingConfirmAction?.type === 'deleteEscala' ? t('deleteTitle') : tGrid('removeDay')}
        description={pendingConfirmAction?.label || ''}
        confirmLabel={pendingConfirmAction?.type === 'deleteEscala' ? 'Excluir' : 'Remover'}
        variant={pendingConfirmAction?.type === 'deleteEscala' ? 'danger' : 'warning'}
        loading={confirmLoading}
        onConfirm={executePendingAction}
        onCancel={() => setPendingConfirmAction(null)}
      />

      <ConfirmDialog
        isOpen={!!pendingWarningConflict}
        title="Aviso de Escala"
        description={
          <div className="space-y-3">
            <p className="font-medium text-gray-800">
              {pendingWarningConflict?.message}
            </p>
            {pendingWarningConflict?.conflitos && pendingWarningConflict.conflitos.length > 1 && (
              <ul className="list-disc pl-5 space-y-1 text-xs text-gray-600">
                {pendingWarningConflict.conflitos.map((c, i) => (
                  <li key={i}>{c.mensagem}</li>
                ))}
              </ul>
            )}
            <p className="text-xs text-gray-500 pt-1">
              Deseja confirmar a alocação deste membro mesmo com os avisos acima?
            </p>
          </div>
        }
        confirmLabel="Confirmar Alocação"
        cancelLabel="Cancelar"
        variant="warning"
        loading={confirmLoading}
        onConfirm={confirmWarningAllocation}
        onCancel={() => setPendingWarningConflict(null)}
      />
        </>
      )}
    </div>
  );
}
