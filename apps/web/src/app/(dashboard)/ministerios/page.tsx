'use client';

import { useState, useEffect, useRef } from 'react';
import { useMinisterios } from '@/hooks/use-ministerios';
import { useTranslations } from 'next-intl';

import { PageHeader } from '@/components/app/page-header';
import { NovoParamTrigger } from '@/components/app/novo-param-trigger';
import { PlanUpgradeGate } from '@/components/app/plan-upgrade-gate';
import { SkeletonList } from '@/components/app/skeleton';
import { EmptyState } from '@/components/app/empty-state';
import { EntityCard } from '@/components/app/entity-card';
import { FilterActions, FilterShell } from '@/components/app/filter-shell';
import { FilterInput, FilterSelect } from '@/components/app/filter-field';
import { useFilterState } from '@/hooks/use-filter-state';
import { includesNormalizedText } from '@/lib/utils';
import { getMembroPrintName } from '@/components/app/membro-search-combobox';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { ModalShell, ModalError, ModalFooter } from '@/components/app/modal-shell';
import { TabsShell, TabPanel } from '@/components/app/tabs-shell';
import { InputField, TextareaField, CheckboxField } from '@/components/app/form-field';
import { getMemberDisplayName } from '@/components/app/escala-shared';
import { Pencil, Trash2, MapPin, Users, ListChecks, Search, UserPlus, X, Check } from 'lucide-react';
import { useAuthUser } from '@/contexts/auth-user-context';
import { api } from '@/lib/api';
import { isPlanRestrictionError } from '@/lib/plans-catalog';
import {
  Ministerio,
  Membro,
  MinistryRole,
  SegmentoCulto,
  MinisterioFuncaoConfig,
  Plano,
} from '@/types';

function getErrorMessage(err: unknown, fallback = 'Ocorreu um erro.'): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

type FeedbackMessage = {
  type: 'error';
  message: string;
} | null;

type FuncaoDraft = {
  id?: string;
  nome: string;
};

export default function MinisteriosPage() {
  const t = useTranslations('ministries');
  const tCommon = useTranslations('common');
  const {
    ministerios,
    loading,
    error,
    refetch,
    syncMinisterio,
    createMinisterio,
    updateMinisterio,
    deleteMinisterio,
    addMembro,
    removeMembro,
    updateMembroRole,
  } = useMinisterios();

  const { user: currentUser, refreshUser } = useAuthUser();
  const [selectedMinisterio, setSelectedMinisterio] = useState<Ministerio | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage>(null);
  const [pendingArchiveMinisterio, setPendingArchiveMinisterio] = useState<Ministerio | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [ministryLimitGate, setMinistryLimitGate] = useState<{
    currentCount?: number;
    maxCount?: number;
    requiredPlan?: Plano;
  } | null>(null);

  const canManage = currentUser?.role === 'ADMIN' || currentUser?.role === 'STAFF';
  const canManageSelectedMinisterio =
    canManage || (currentUser?.role === 'BASIC' && !!selectedMinisterio);

  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [usaEscalas, setUsaEscalas] = useState(true);

  type MinisterioFilterState = {
    search: string;
    status: '' | 'ATIVO' | 'ARQUIVADO';
    escalas: '' | 'SIM' | 'NAO';
  };
  const EMPTY_MINISTERIO_FILTERS: MinisterioFilterState = {
    search: '',
    status: '',
    escalas: '',
  };
  const [appliedFilters, setAppliedFilters] = useState<MinisterioFilterState>(
    EMPTY_MINISTERIO_FILTERS,
  );
  const { formState: filterForm, setFormState: setFilterForm, handleClear: handleClearFilters } =
    useFilterState<MinisterioFilterState>({
      initialState: EMPTY_MINISTERIO_FILTERS,
      onApply: setAppliedFilters,
      debounceFields: ['search'],
    });

  const filteredMinisterios = ministerios.filter((m) => {
    if (appliedFilters.status === 'ATIVO' && !m.ativo) return false;
    if (appliedFilters.status === 'ARQUIVADO' && m.ativo) return false;
    if (appliedFilters.escalas === 'SIM' && !m.usaEscalas) return false;
    if (appliedFilters.escalas === 'NAO' && m.usaEscalas) return false;
    if (appliedFilters.search.trim()) {
      const matchNome = includesNormalizedText(m.nome, appliedFilters.search);
      const matchDesc = includesNormalizedText(m.descricao ?? '', appliedFilters.search);
      if (!matchNome && !matchDesc) return false;
    }
    return true;
  });
  const [modalTab, setModalTab] = useState<'info' | 'membros' | 'funcoes'>('info');

  const [funcoes, setFuncoes] = useState<FuncaoDraft[]>([]);
  const [novaFuncao, setNovaFuncao] = useState('');
  const [savingFuncoes, setSavingFuncoes] = useState(false);
  const [editingFuncaoIdx, setEditingFuncaoIdx] = useState<number | null>(null);
  const [editingFuncaoNome, setEditingFuncaoNome] = useState('');

  const [detailedInfo, setDetailedInfo] = useState<Ministerio | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [expandedMembro, setExpandedMembro] = useState<string | null>(null);
  const [funcoesPorMembro, setFuncoesPorMembro] = useState<Record<string, string[]>>({});
  const [elegibilidadePorMembro, setElegibilidadePorMembro] = useState<Record<string, boolean>>({});
  const [savingFuncoesMembro, setSavingFuncoesMembro] = useState<string | null>(null);

  const [allMembros, setAllMembros] = useState<Membro[]>([]);
  const [selectedMembroIds, setSelectedMembroIds] = useState<string[]>([]);
  const [membroSearchToAdd, setMembroSearchToAdd] = useState('');
  const [selectedRoleToAdd, setSelectedRoleToAdd] = useState<MinistryRole>('MEMBER');
  const [podeSerEscaladoToAdd, setPodeSerEscaladoToAdd] = useState(true);
  const [submittingMembros, setSubmittingMembros] = useState(false);

  const [funcoesConfig, setFuncoesConfig] = useState<MinisterioFuncaoConfig[]>([]);
  const [churchSegments, setChurchSegments] = useState<SegmentoCulto[]>([]);
  const [configuringFuncao, setConfiguringFuncao] = useState<MinisterioFuncaoConfig | null>(null);
  const [configuringNome, setConfiguringNome] = useState('');
  const [configuringSegmentIds, setConfiguringSegmentIds] = useState<string[]>([]);
  const [configuringLocation, setConfiguringLocation] = useState('');
  const [savingConfiguringFuncao, setSavingConfiguringFuncao] = useState(false);
  const [pendingDeleteFuncao, setPendingDeleteFuncao] = useState<FuncaoDraft | null>(null);
  const [deletingFuncaoLoading, setDeletingFuncaoLoading] = useState(false);
  const [pendingRemoveMembro, setPendingRemoveMembro] = useState<{ membroId: string; nome: string } | null>(null);
  const [removingMembroLoading, setRemovingMembroLoading] = useState(false);

  const loadedTenantMembrosRef = useRef(false);
  const loadedSegmentsRef = useRef(false);

  async function refreshMinisterioDetails(id: string) {
    const data = await api.get<Ministerio>(`/api/ministerios/${id}`);
    setDetailedInfo(data);
    syncMinisterio(data);
    return data;
  }

  async function fetchDetails(id: string) {
    setLoadingDetails(true);
    try {
      const [data, fConfigs, segs] = await Promise.all([
        api.get<Ministerio>(`/api/ministerios/${id}`),
        api.get<MinisterioFuncaoConfig[]>(`/api/escalas/configuracao/funcoes?ministerioId=${id}`).catch(() => []),
        loadedSegmentsRef.current
          ? Promise.resolve(null)
          : api.get<SegmentoCulto[]>('/api/escalas/configuracao/segmentos').catch(() => []),
      ]);
      setDetailedInfo(data);
      syncMinisterio(data);
      setFuncoesConfig(Array.isArray(fConfigs) ? fConfigs : []);
      if (segs !== null) {
        loadedSegmentsRef.current = true;
        setChurchSegments(Array.isArray(segs) ? segs : []);
      }
    } catch (e) {
      console.error('Erro ao buscar detalhes:', e);
    } finally {
      setLoadingDetails(false);
    }
  }

  function handleOpenConfigureFuncao(fConfig: MinisterioFuncaoConfig) {
    setConfiguringFuncao(fConfig);
    setConfiguringNome(fConfig.nome);
    setConfiguringSegmentIds(fConfig.segmentos?.map((s) => s.segmento.id) ?? []);
    setConfiguringLocation(fConfig.localAtuacao ?? '');
  }

  function toggleConfiguringSegment(segmentId: string) {
    setConfiguringSegmentIds((prev) =>
      prev.includes(segmentId) ? prev.filter((id) => id !== segmentId) : [...prev, segmentId],
    );
  }

  async function handleSaveConfiguringFuncao(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!configuringFuncao || !selectedMinisterio) return;
    const trimmedNome = configuringNome.trim();
    if (!trimmedNome) return;
    setSavingConfiguringFuncao(true);
    try {
      await api.put(`/api/escalas/configuracao/funcoes/${configuringFuncao.id}`, {
        nome: trimmedNome,
        segmentoIds: configuringSegmentIds,
        localAtuacao: configuringLocation.trim() || null,
      });
      const oldNome = configuringFuncao.nome;
      if (oldNome !== trimmedNome) {
        setFuncoes((prev) =>
          prev.map((f) =>
            (f.id ? f.id === configuringFuncao.id : f.nome === oldNome)
              ? { ...f, nome: trimmedNome }
              : f,
          ),
        );
      }
      setConfiguringFuncao(null);
      await fetchDetails(selectedMinisterio.id);
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSavingConfiguringFuncao(false);
    }
  }

  async function loadOptions(ministerioId?: string) {
    if (!canManage && !ministerioId) {
      setAllMembros([]);
      return;
    }

    if (canManage && loadedTenantMembrosRef.current) {
      return;
    }

    try {
      const url = canManage
        ? '/api/membros?status=ATIVO'
        : `/api/ministerios/${ministerioId}/membros-disponiveis`;
      const membrosData = await api.get<Membro[]>(url);
      setAllMembros(Array.isArray(membrosData) ? membrosData : []);
      if (canManage) {
        loadedTenantMembrosRef.current = true;
      }
    } catch (e) {
      console.error('Erro ao carregar opções para ministérios:', e);
    }
  }

  const selectedMinisterioId = selectedMinisterio?.id;
  const currentUserRole = currentUser?.role;

  useEffect(() => {
    if (!isModalOpen) return;
    queueMicrotask(() => {
      if (canManage || (currentUserRole === 'BASIC' && selectedMinisterio)) {
        void loadOptions(selectedMinisterio?.id);
      } else {
        setAllMembros([]);
      }
      if (selectedMinisterio) {
        setNome(selectedMinisterio.nome);
        setDescricao(selectedMinisterio.descricao || '');
        setUsaEscalas(selectedMinisterio.usaEscalas);
        setEditingFuncaoIdx(null);
        setEditingFuncaoNome('');
        void fetchDetails(selectedMinisterio.id);
      } else {
        setNome('');
        setDescricao('');
        setUsaEscalas(true);
        setFuncoes([]);
        setEditingFuncaoIdx(null);
        setEditingFuncaoNome('');
        setModalTab('info');
        setDetailedInfo(null);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isModalOpen, selectedMinisterioId, currentUserRole]);

  useEffect(() => {
    queueMicrotask(() => {
      if (detailedInfo?.funcoes) {
        setFuncoes(detailedInfo.funcoes.map((f) => ({ id: f.id, nome: f.nome })));
      }
      if (detailedInfo?.membros) {
        const map: Record<string, string[]> = {};
        const eligibilityMap: Record<string, boolean> = {};
        for (const m of detailedInfo.membros) {
          map[m.membroId] = (m.funcoesDisponiveis ?? []).map((fd) => fd.funcaoId);
          eligibilityMap[m.membroId] = m.podeSerEscalado;
        }
        setFuncoesPorMembro(map);
        setElegibilidadePorMembro(eligibilityMap);
      }
    });
  }, [detailedInfo]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return;
    setFeedback(null);
    try {
      if (selectedMinisterio) {
        const usaEscalasChanged = usaEscalas !== selectedMinisterio.usaEscalas;
        await updateMinisterio(selectedMinisterio.id, { nome, descricao, usaEscalas });
        if (usaEscalasChanged) {
          void refreshUser();
        }
      } else {
        await createMinisterio({
          nome,
          descricao,
          funcoes: funcoes.map((f) => f.nome.trim()).filter(Boolean),
          usaEscalas,
        });
        void refreshUser();
      }
      setIsModalOpen(false);
      setSelectedMinisterio(null);
    } catch (err: unknown) {
      if (isPlanRestrictionError(err) && currentUser?.role === 'ADMIN') {
        setIsModalOpen(false);
        setMinistryLimitGate({
          currentCount: err.data.current,
          maxCount: err.data.max,
          requiredPlan: err.data.requiredPlan,
        });
        return;
      }
      setFeedback({ type: 'error', message: getErrorMessage(err) });
    }
  }

  async function handleSaveFuncoes() {
    if (!selectedMinisterio) return;
    setSavingFuncoes(true);
    setFeedback(null);
    try {
      await updateMinisterio(selectedMinisterio.id, {
        funcoesDetalhadas: funcoes
          .map((f) => ({ ...(f.id ? { id: f.id } : {}), nome: f.nome.trim() }))
          .filter((f) => f.nome.length > 0),
      });
      setIsModalOpen(false);
      setSelectedMinisterio(null);
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSavingFuncoes(false);
    }
  }

  function handleAddFuncao() {
    const trimmed = novaFuncao.trim();
    if (!trimmed || funcoes.some((f) => f.nome.toLowerCase() === trimmed.toLowerCase())) return;
    setFuncoes([...funcoes, { nome: trimmed }]);
    setNovaFuncao('');
  }

  function handleRemoveFuncao(index: number) {
    setFuncoes(funcoes.filter((_, idx) => idx !== index));
    if (editingFuncaoIdx === index) {
      setEditingFuncaoIdx(null);
      setEditingFuncaoNome('');
    }
  }

  function handleStartInlineEditFuncao(index: number, currentName: string) {
    setEditingFuncaoIdx(index);
    setEditingFuncaoNome(currentName);
  }

  function handleCancelInlineEditFuncao() {
    setEditingFuncaoIdx(null);
    setEditingFuncaoNome('');
  }

  function handleConfirmInlineEditFuncao(index: number) {
    const trimmed = editingFuncaoNome.trim();
    if (!trimmed) return;
    const isDuplicate = funcoes.some(
      (f, i) => i !== index && f.nome.toLowerCase() === trimmed.toLowerCase(),
    );
    if (isDuplicate) {
      setFeedback({ type: 'error', message: `Já existe uma função com o nome "${trimmed}".` });
      return;
    }
    setFuncoes((prev) => prev.map((f, i) => (i === index ? { ...f, nome: trimmed } : f)));
    setEditingFuncaoIdx(null);
    setEditingFuncaoNome('');
  }

  async function confirmDeleteFuncao() {
    if (!pendingDeleteFuncao || !selectedMinisterio) return;
    const target = pendingDeleteFuncao;
    const nextFuncoes = funcoes.filter((f) =>
      target.id ? f.id !== target.id : f.nome !== target.nome,
    );
    setDeletingFuncaoLoading(true);
    setFeedback(null);
    try {
      const updated = await updateMinisterio(selectedMinisterio.id, {
        funcoesDetalhadas: nextFuncoes
          .map((f) => ({ ...(f.id ? { id: f.id } : {}), nome: f.nome.trim() }))
          .filter((f) => f.nome.length > 0),
      });
      setDetailedInfo(updated);
      setPendingDeleteFuncao(null);
      if (
        updated.funcoes?.some((f) =>
          target.id ? f.id === target.id : f.nome === target.nome,
        )
      ) {
        setFeedback({
          type: 'error',
          message: 'Esta função está vinculada a escalas existentes e foi mantida.',
        });
      }
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setDeletingFuncaoLoading(false);
    }
  }

  function handleDelete(m: Ministerio) {
    setPendingArchiveMinisterio(m);
  }

  async function confirmArchiveMinisterio() {
    if (!pendingArchiveMinisterio) return;
    setConfirmLoading(true);
    setFeedback(null);
    try {
      await deleteMinisterio(pendingArchiveMinisterio.id);
      void refreshUser();
      setPendingArchiveMinisterio(null);
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setConfirmLoading(false);
    }
  }

  async function handleAddMembro() {
    if (selectedMembroIds.length === 0 || !selectedMinisterio) return;
    const addedIds = [...selectedMembroIds];
    setSubmittingMembros(true);
    setFeedback(null);
    try {
      const roleToAdd = canManage || selectedRoleToAdd !== 'LEADER'
        ? selectedRoleToAdd
        : 'MEMBER';

      for (const membroId of addedIds) {
        await addMembro(
          selectedMinisterio.id,
          membroId,
          roleToAdd,
          detailedInfo?.usaEscalas ? podeSerEscaladoToAdd : true,
          { refetch: false },
        );
      }
      setSelectedMembroIds([]);
      setMembroSearchToAdd('');
      setSelectedRoleToAdd('MEMBER');
      setPodeSerEscaladoToAdd(true);
      await refreshMinisterioDetails(selectedMinisterio.id);
      if (!canManage) {
        const addedSet = new Set(addedIds);
        setAllMembros((prev) => prev.filter((m) => !addedSet.has(m.id)));
      }
      if (currentUser?.membro?.id && addedIds.includes(currentUser.membro.id)) {
        void refreshUser();
      }
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSubmittingMembros(false);
    }
  }

  async function handleRemoveMembro(membroId: string) {
    if (!selectedMinisterio) return;
    const removedItem = detailedInfo?.membros?.find((m) => m.membroId === membroId);
    setFeedback(null);
    setRemovingMembroLoading(true);
    try {
      await removeMembro(selectedMinisterio.id, membroId, { refetch: false });
      await refreshMinisterioDetails(selectedMinisterio.id);
      if (!canManage && removedItem?.membro) {
        const restoredMember = removedItem.membro as Membro;
        setAllMembros((prev) => {
          if (prev.some((m) => m.id === restoredMember.id)) return prev;
          return [...prev, restoredMember].sort((a, b) =>
            (a.nome ?? '').localeCompare(b.nome ?? '', 'pt-BR'),
          );
        });
      }
      if (membroId === currentUser?.membro?.id) {
        void refreshUser();
      }
      setPendingRemoveMembro(null);
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setRemovingMembroLoading(false);
    }
  }

  async function handleChangeRole(membroId: string, role: MinistryRole) {
    if (!selectedMinisterio) return;
    setFeedback(null);
    try {
      await updateMembroRole(selectedMinisterio.id, membroId, role, undefined, undefined, {
        refetch: false,
      });
      await refreshMinisterioDetails(selectedMinisterio.id);
      if (membroId === currentUser?.membro?.id) {
        void refreshUser();
      }
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: getErrorMessage(err) });
    }
  }

  async function handleSaveFuncoesMembro(membroId: string) {
    if (!selectedMinisterio) return;
    const nextFuncaoIds = funcoesPorMembro[membroId] ?? [];
    const nextEligible = elegibilidadePorMembro[membroId];
    setSavingFuncoesMembro(membroId);
    setFeedback(null);
    try {
      await updateMembroRole(
        selectedMinisterio.id,
        membroId,
        undefined,
        nextFuncaoIds,
        nextEligible,
        { refetch: false },
      );
      setDetailedInfo((prev) => {
        if (!prev?.membros) return prev;
        return {
          ...prev,
          membros: (prev.membros ?? []).map((m) =>
            m.membroId === membroId
              ? {
                  ...m,
                  ...(nextEligible !== undefined ? { podeSerEscalado: nextEligible } : {}),
                  funcoesDisponiveis: nextFuncaoIds.map((funcaoId) => {
                    const funcaoObj = prev.funcoes?.find((f) => f.id === funcaoId);
                    return {
                      funcaoId,
                      funcao: funcaoObj ? { id: funcaoObj.id, nome: funcaoObj.nome } : { id: funcaoId, nome: '' },
                    };
                  }),
                }
              : m,
          ),
        };
      });
      setExpandedMembro(null);
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSavingFuncoesMembro(null);
    }
  }

  function toggleFuncaoMembro(membroId: string, funcaoId: string) {
    setFuncoesPorMembro((prev) => {
      const current = prev[membroId] ?? [];
      const has = current.includes(funcaoId);
      return { ...prev, [membroId]: has ? current.filter((id) => id !== funcaoId) : [...current, funcaoId] };
    });
  }

  const availableMembers = allMembros
    .filter((m) => !detailedInfo?.membros?.some((dm) => dm.membroId === m.id))
    .sort((a, b) =>
      getMembroPrintName(a).localeCompare(getMembroPrintName(b), 'pt-BR', {
        sensitivity: 'base',
      }),
    );
  const filteredAvailableMembers = membroSearchToAdd.trim()
    ? availableMembers.filter(
        (m) =>
          includesNormalizedText(m.nome, membroSearchToAdd) ||
          includesNormalizedText(m.nomeExibicao, membroSearchToAdd) ||
          includesNormalizedText(getMembroPrintName(m), membroSearchToAdd),
      )
    : availableMembers;
  const selectedIdSet = new Set(selectedMembroIds);

  function toggleMembroSelection(id: string) {
    setSelectedMembroIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function selectAllFiltered() {
    const filteredIds = filteredAvailableMembers.map((m) => m.id);
    setSelectedMembroIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  }

  const MINISTRY_ROLE_ORDER: Record<MinistryRole, number> = {
    LEADER: 0,
    ASSISTANT_LEADER: 1,
    MEMBER: 2,
  };
  const sortedMinisterioMembers = [...(detailedInfo?.membros ?? [])].sort((a, b) => {
    const roleDiff = (MINISTRY_ROLE_ORDER[a.role] ?? 9) - (MINISTRY_ROLE_ORDER[b.role] ?? 9);
    if (roleDiff !== 0) return roleDiff;
    return (a.membro?.nome ?? '').localeCompare(b.membro?.nome ?? '', 'pt-BR', {
      sensitivity: 'base',
    });
  });

  return (
    <div className="p-6 space-y-6">
      <NovoParamTrigger
        enabled={canManage}
        onTrigger={() => {
          setSelectedMinisterio(null);
          setIsModalOpen(true);
        }}
      />
      <PageHeader
        title={t('title')}
        description={t('description')}
        stackActionsOnMobile
        action={
          canManage ? (
            <button
              onClick={() => { setSelectedMinisterio(null); setIsModalOpen(true); }}
              className="flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground shadow-sm transition-all hover:bg-brand-hover max-sm:w-full"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              {t('new')}
            </button>
          ) : undefined
        }
      />

      <FilterShell
        actions={
          <FilterActions
            onClear={handleClearFilters}
            onReload={() => void refetch()}
            loading={loading}
          />
        }
      >
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-3 items-end">
          <FilterInput
            type="search"
            label={t('view.filter.nameLabel')}
            value={filterForm.search}
            onChange={(e) =>
              setFilterForm((prev) => ({ ...prev, search: e.target.value }))
            }
            placeholder="Buscar por nome ou descrição..."
          />
          <FilterSelect
            label="Status"
            value={filterForm.status}
            onChange={(e) =>
              setFilterForm((prev) => ({
                ...prev,
                status: e.target.value as MinisterioFilterState['status'],
              }))
            }
          >
            <option value="">Todos os status</option>
            <option value="ATIVO">Ativo</option>
            <option value="ARQUIVADO">Arquivado</option>
          </FilterSelect>
          <FilterSelect
            label="Escalas"
            value={filterForm.escalas}
            onChange={(e) =>
              setFilterForm((prev) => ({
                ...prev,
                escalas: e.target.value as MinisterioFilterState['escalas'],
              }))
            }
          >
            <option value="">Todos</option>
            <option value="SIM">Usa escalas</option>
            <option value="NAO">Sem escalas</option>
          </FilterSelect>
        </div>
      </FilterShell>

      {error && (
        <div className="p-4 text-sm text-red-700 bg-red-50 border border-red-100 rounded-2xl flex items-center justify-between">
          <span>{t('errorLoading')}</span>
          <button onClick={() => refetch()} className="underline font-semibold hover:text-red-800">Recarregar</button>
        </div>
      )}

      {feedback && !isModalOpen && !configuringFuncao && feedback.type === 'error' && (
        <div className="p-4 text-sm border border-red-100 rounded-2xl flex items-center justify-between text-red-700 bg-red-50">
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-semibold opacity-70 hover:opacity-100"
          >
            Fechar
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <EntityCard key={i} loading />
          ))}
        </div>
      ) : filteredMinisterios.length === 0 ? (
        <EmptyState title={t('noMinistries')} description={t('noMinistriesDesc')} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredMinisterios.map((m) => {
            const numMembros = m._count?.membros ?? 0;
            const isAtivo = m.ativo;
            const cardLeaders = (m.membros ?? [])
              .filter((mm) => mm.role === 'LEADER' || mm.role === 'ASSISTANT_LEADER')
              .map((mm) => ({
                nome: getMemberDisplayName(mm.membro),
                role: mm.role,
              }))
              .filter((item): item is { nome: string; role: MinistryRole } => Boolean(item.nome))
              .sort((a, b) => {
                const roleOrder: Record<MinistryRole, number> = {
                  LEADER: 0,
                  ASSISTANT_LEADER: 1,
                  MEMBER: 2,
                };
                return roleOrder[a.role] - roleOrder[b.role] || a.nome.localeCompare(b.nome, 'pt-BR');
              });

            return (
              <div
                key={m.id}
                className={`flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-gray-300 ${!isAtivo ? 'opacity-65' : ''}`}
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-gray-900">
                        {m.nome}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            isAtivo
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-gray-100 text-gray-600 border-gray-200'
                          }`}
                        >
                          {isAtivo ? t('status.active') : t('status.archived')}
                        </span>
                        <span className="rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                          {m.usaEscalas ? 'Usa escalas' : 'Sem escalas'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {m.descricao && (
                    <p className="mt-3 text-xs text-gray-500 line-clamp-2">
                      {m.descricao}
                    </p>
                  )}

                  <div className="mt-4 space-y-1.5 text-xs text-gray-600">
                    <p className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-gray-400" />
                      {numMembros}{' '}
                      {numMembros === 1
                        ? t('view.membersSingular')
                        : t('view.membersPlural')}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <ListChecks className="h-3.5 w-3.5 text-gray-400" />
                      {(m.funcoes || []).length}{' '}
                      {(m.funcoes || []).length === 1 ? 'função' : 'funções'}
                    </p>
                  </div>

                  {cardLeaders.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {cardLeaders.map((leader) => (
                        <span
                          key={`${leader.role}-${leader.nome}`}
                          className="rounded-lg bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700"
                        >
                          {leader.role === 'LEADER' ? 'Líder: ' : 'Co-líder: '}
                          {leader.nome}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-1.5 border-t border-gray-100 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMinisterio(m);
                      setModalTab('membros');
                      setIsModalOpen(true);
                    }}
                    className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    {t('modal.titleEdit') === 'Editar ministério' ? 'Gerenciar' : 'Manage'}
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMinisterio(m);
                        setModalTab('info');
                        setIsModalOpen(true);
                      }}
                      title={t('modal.titleEdit')}
                      aria-label={t('modal.titleEdit')}
                      className="p-2 border border-gray-200 hover:border-blue-200 rounded-xl bg-white hover:bg-blue-50 text-blue-600 transition-all flex items-center justify-center"
                    >
                      <Pencil className="w-4 h-4 text-blue-600" />
                    </button>
                  )}
                  {canManage && isAtivo && (
                    <button
                      type="button"
                      onClick={() => handleDelete(m)}
                      className="p-2 border border-gray-200 hover:border-red-200 rounded-xl bg-white hover:bg-red-50 text-red-500 transition-all flex items-center justify-center"
                      title={t('modal.archiveConfirm', { name: m.nome })}
                    >
                      <Trash2 className="w-4 h-4 text-red-500" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Criação / Edição de Ministério */}
      <ModalShell
        isOpen={isModalOpen}
        title={selectedMinisterio ? selectedMinisterio.nome : t('modal.titleNew')}
        description={selectedMinisterio ? t('modal.subtitleEdit') : undefined}
        onClose={() => { setIsModalOpen(false); setSelectedMinisterio(null); }}
        size={selectedMinisterio ? 'lg' : 'md'}
        height={!selectedMinisterio ? 'viewport' : 'auto'}
        bodyClassName="p-0"
        footer={
          (modalTab === 'info' || !selectedMinisterio) && canManage ? (
            <ModalFooter
              form="ministerio-form"
              onCancel={() => { setIsModalOpen(false); setSelectedMinisterio(null); }}
              secondaryAction={
                selectedMinisterio ? (
                  <button
                    type="button"
                    onClick={() => { handleDelete(selectedMinisterio); }}
                    className="px-4 py-2 text-sm font-semibold text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                  >
                    {t('modal.archiveAction')}
                  </button>
                ) : undefined
              }
            />
          ) : selectedMinisterio && modalTab === 'info' && !canManage ? (
            <ModalFooter
              onCancel={() => { setIsModalOpen(false); setSelectedMinisterio(null); }}
              form="ministerio-form"
            />
          ) : selectedMinisterio && modalTab === 'funcoes' && canManage ? (
            <ModalFooter
              primaryLabel={tCommon('save')}
              onCancel={() => { setIsModalOpen(false); setSelectedMinisterio(null); }}
              onClick={handleSaveFuncoes}
              type="button"
              loading={savingFuncoes}
            />
          ) : undefined
        }
      >
        {/* Feedback de erro dentro do modal */}
        <ModalError message={feedback?.type === 'error' ? feedback.message : null} />

        {/* Abas — apenas quando editando */}
        {selectedMinisterio ? (
          <TabsShell
            tabs={[
              { id: 'info', label: t('modal.tabs.info') },
              { id: 'membros', label: t('modal.tabs.members') },
              ...(usaEscalas ? [{ id: 'funcoes', label: t('modal.tabs.functions') }] : []),
            ]}
            activeTab={modalTab}
            onTabChange={(id) => setModalTab(id as 'info' | 'membros' | 'funcoes')}
          >
            {/* ─── Tab Info ─── */}
            <TabPanel id="info" activeId={modalTab}>
              <form id="ministerio-form" onSubmit={handleSave} className="space-y-4">
                <InputField
                  id="min-nome"
                  label={t('modal.fields.name')}
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder={t('modal.fields.namePlaceholder')}
                />
                <TextareaField
                  id="min-descricao"
                  label={t('modal.fields.description')}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder={t('modal.fields.descriptionPlaceholder')}
                  rows={3}
                />
                {canManage && (
                  <>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
                      <input type="checkbox" checked={usaEscalas} onChange={(event) => setUsaEscalas(event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-accent-ring text-accent-ink focus:ring-accent-ring" />
                      <span>
                        <span className="block text-sm font-semibold text-gray-800">{t('scheduleEligibility.ministryLabel')}</span>
                        <span className="mt-0.5 block text-xs leading-5 text-gray-500">{t('scheduleEligibility.ministryHelp')}</span>
                      </span>
                    </label>
                    {!usaEscalas && (detailedInfo?._count?.escalas ?? 0) > 0 && (
                      <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium leading-5 text-amber-800">{t('scheduleEligibility.historyWarning', { count: detailedInfo?._count?.escalas ?? 0 })}</p>
                    )}
                  </>
                )}
              </form>
            </TabPanel>

            {/* ─── Tab Membros ─── */}
            <TabPanel id="membros" activeId={modalTab}>
              <div className="space-y-4">
                {canManageSelectedMinisterio && (
                  <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-700">
                        {t('members.add')}
                      </p>
                      <div className="flex items-center gap-2 text-xs">
                        {selectedMembroIds.length > 0 && (
                          <span className="rounded-full bg-brand/10 px-2.5 py-0.5 font-semibold text-brand">
                            {selectedMembroIds.length}{' '}
                            {selectedMembroIds.length === 1 ? 'selecionado' : 'selecionados'}
                          </span>
                        )}
                        {filteredAvailableMembers.length > 0 && (
                          <button
                            type="button"
                            onClick={selectAllFiltered}
                            className="font-medium text-brand hover:underline"
                          >
                            Selecionar visíveis
                          </button>
                        )}
                        {selectedMembroIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedMembroIds([])}
                            className="font-medium text-gray-500 hover:text-gray-700 hover:underline"
                          >
                            Limpar
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      <input
                        type="text"
                        value={membroSearchToAdd}
                        onChange={(e) => setMembroSearchToAdd(e.target.value)}
                        placeholder={loadingDetails ? 'Carregando membros...' : 'Buscar membro pelo nome...'}
                        disabled={loadingDetails}
                        className="w-full rounded-xl border border-gray-200 bg-white py-2 pl-9 pr-8 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-gray-100"
                      />
                      {membroSearchToAdd && (
                        <button
                          type="button"
                          onClick={() => setMembroSearchToAdd('')}
                          aria-label="Limpar busca"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-gray-400 hover:text-gray-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="max-h-44 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200 bg-white">
                      {loadingDetails ? (
                        <div className="p-3">
                          <SkeletonList count={3} className="h-8 rounded-lg" gap="space-y-1.5" />
                        </div>
                      ) : filteredAvailableMembers.length === 0 ? (
                        <p className="px-3 py-4 text-center text-xs text-gray-500">
                          Nenhum membro disponível encontrado.
                        </p>
                      ) : (
                        filteredAvailableMembers.map((m) => {
                          const checked = selectedIdSet.has(m.id);
                          return (
                            <label
                              key={m.id}
                              className={`flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-gray-50 ${
                                checked ? 'bg-brand/5' : ''
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleMembroSelection(m.id)}
                                className="h-4 w-4 rounded border-gray-300 text-brand focus:ring-brand"
                              />
                              <div className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-gray-800">
                                  {getMembroPrintName(m)}
                                </span>
                                {m.nome && m.nome.trim() !== getMembroPrintName(m).trim() && (
                                  <span className="block truncate text-xs text-gray-400">
                                    {m.nome}
                                  </span>
                                )}
                              </div>
                            </label>
                          );
                        })
                      )}
                    </div>

                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="w-40 space-y-1">
                          <label htmlFor="add-role" className="block text-[11px] font-semibold uppercase tracking-wider text-gray-600">
                            {t('members.role')}
                          </label>
                          <select
                            id="add-role"
                            value={selectedRoleToAdd}
                            onChange={(e) => setSelectedRoleToAdd(e.target.value as MinistryRole)}
                            className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none"
                          >
                            <option value="MEMBER">{t('members.roles.MEMBER')}</option>
                            <option value="ASSISTANT_LEADER">{t('members.roles.ASSISTANT_LEADER')}</option>
                            {canManage && <option value="LEADER">{t('members.roles.LEADER')}</option>}
                          </select>
                        </div>

                        {detailedInfo?.usaEscalas && (
                          <label className="mt-4 inline-flex items-center gap-2 text-xs text-gray-600">
                            <input
                              type="checkbox"
                              checked={podeSerEscaladoToAdd}
                              onChange={(event) => setPodeSerEscaladoToAdd(event.target.checked)}
                              className="rounded border-gray-300 text-brand focus:ring-brand"
                            />
                            {t('scheduleEligibility.memberShortLabel')}
                          </label>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleAddMembro()}
                        disabled={selectedMembroIds.length === 0 || submittingMembros}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:opacity-95 disabled:opacity-50"
                      >
                        <UserPlus className="h-4 w-4" />
                        {selectedMembroIds.length > 0
                          ? `${t('functions.add')} (${selectedMembroIds.length})`
                          : t('functions.add')}
                      </button>
                    </div>
                  </div>
                )}

                {loadingDetails ? (
                  <SkeletonList count={3} className="h-12 rounded-xl" gap="space-y-2" />
                ) : sortedMinisterioMembers.length === 0 ? (
                  <p className="py-6 text-center text-sm text-gray-500">{t('members.noMembers')}</p>
                ) : (
                  <div className="max-h-[45vh] divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200">
                    {sortedMinisterioMembers.map((item) => {
                      const isExpanded = expandedMembro === item.membroId;
                      const ministerioFuncoes = detailedInfo?.funcoes ?? [];
                      const selectedFuncoes = funcoesPorMembro[item.membroId] ?? [];
                      const canChangeMemberRole =
                        canManage ||
                        (canManageSelectedMinisterio && item.role !== 'LEADER' && item.membroId !== currentUser?.memberId);
                      return (
                        <div key={item.membroId} className="divide-y divide-gray-50">
                          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-gray-900">
                                {item.membro?.nome}
                              </p>
                              <p className="text-xs text-gray-500">
                                {t(`members.roles.${item.role}` as Parameters<typeof t>[0]) ?? item.role}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {canChangeMemberRole && (
                                <select
                                  value={item.role}
                                  onChange={(e) => handleChangeRole(item.membroId, e.target.value as MinistryRole)}
                                  className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs focus:border-brand focus:outline-none"
                                >
                                  <option value="MEMBER">{t('members.roles.MEMBER')}</option>
                                  <option value="ASSISTANT_LEADER">{t('members.roles.ASSISTANT_LEADER')}</option>
                                  {canManage && <option value="LEADER">{t('members.roles.LEADER')}</option>}
                                </select>
                              )}
                              {detailedInfo?.usaEscalas && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedMembro(isExpanded ? null : item.membroId)}
                                  className={`rounded-lg p-1.5 transition-colors ${isExpanded ? 'bg-accent-soft text-accent-ink' : 'text-gray-400 hover:bg-gray-100 hover:text-gray-600'}`}
                                  title={t('members.availableFunctions')}
                                >
                                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                  </svg>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingRemoveMembro({
                                    membroId: item.membroId,
                                    nome: item.membro?.nome ?? 'este membro',
                                  })
                                }
                                className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                                title="Remover"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                          {isExpanded && (
                            <div className="px-4 py-3 bg-accent-soft/40">
                              {detailedInfo?.usaEscalas && (
                                <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-xl border border-accent-soft-border bg-white p-3">
                                  <input
                                    type="checkbox"
                                    checked={elegibilidadePorMembro[item.membroId] ?? true}
                                    onChange={(event) => setElegibilidadePorMembro((current) => ({ ...current, [item.membroId]: event.target.checked }))}
                                    disabled={!canManageSelectedMinisterio}
                                    className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-accent-ring text-accent-ink focus:ring-accent-ring"
                                  />
                                  <span>
                                    <span className="block text-xs font-bold text-gray-700">{t('scheduleEligibility.memberLabel')}</span>
                                    <span className="mt-0.5 block text-xs leading-5 text-gray-500">{t('scheduleEligibility.memberHelp')}</span>
                                  </span>
                                </label>
                              )}
                              <p className="text-xs font-bold text-gray-500 uppercase mb-2">{t('members.availableFunctions')}</p>
                              <div className="flex flex-wrap gap-2 mb-3">
                                {ministerioFuncoes.map((f) => {
                                  const checked = selectedFuncoes.includes(f.id);
                                  return (
                                    <label key={f.id} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-all select-none ${checked ? 'bg-brand text-brand-foreground border-brand' : 'bg-white text-gray-600 border-gray-200 hover:border-accent-soft-border'}`}>
                                      <input type="checkbox" className="sr-only" checked={checked} onChange={() => toggleFuncaoMembro(item.membroId, f.id)} disabled={!canManageSelectedMinisterio} />
                                      {checked && <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>}
                                      {f.nome}
                                    </label>
                                  );
                                })}
                              </div>
                              {canManageSelectedMinisterio && (
                                <div className="flex justify-end">
                                  <button
                                    onClick={() => handleSaveFuncoesMembro(item.membroId)}
                                    disabled={savingFuncoesMembro === item.membroId}
                                    className="px-4 py-1.5 text-xs font-semibold text-brand-foreground bg-brand hover:bg-brand-hover rounded-lg disabled:opacity-50 transition-colors"
                                  >
                                    {savingFuncoesMembro === item.membroId ? t('members.saving') : t('members.saveFunctions')}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </TabPanel>

            {/* ─── Tab Funções ─── */}
            <TabPanel id="funcoes" activeId={modalTab}>
              <div className="space-y-5">
                <p className="text-xs text-gray-500">{t('functions.description')}</p>
                {canManage && (
                  <div className="bg-gray-50 border border-gray-150 p-4 rounded-2xl flex gap-3 items-end">
                    <div className="flex-1 space-y-1">
                      <label htmlFor="nova-funcao" className="text-xs font-bold text-gray-500 uppercase">{t('functions.newFunction')}</label>
                      <input
                        id="nova-funcao"
                        type="text"
                        value={novaFuncao}
                        onChange={(e) => setNovaFuncao(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddFuncao(); } }}
                        placeholder={t('functions.functionPlaceholder')}
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-accent-ring focus:bg-white transition-all"
                      />
                    </div>
                    <button type="button" onClick={handleAddFuncao} disabled={!novaFuncao.trim()} className="px-4 py-2.5 bg-brand hover:bg-brand-hover disabled:opacity-50 text-brand-foreground font-semibold rounded-xl text-sm">{t('functions.add')}</button>
                  </div>
                )}
                {funcoes.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-6">{t('functions.noFunctions')}</p>
                ) : (
                  <div className="border border-gray-100 rounded-2xl divide-y divide-gray-100 overflow-hidden">
                    {funcoes.map((f, idx) => {
                      const fConfig = funcoesConfig.find((fc) =>
                        f.id ? fc.id === f.id : fc.nome === f.nome,
                      );
                      const isInlineEditing = editingFuncaoIdx === idx;
                      return (
                        <div key={f.id ?? `draft-${idx}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50/50">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1 flex-wrap">
                            <span className="text-xs font-bold text-gray-400 w-5 text-right shrink-0">{idx + 1}</span>
                            {isInlineEditing ? (
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <input
                                  type="text"
                                  value={editingFuncaoNome}
                                  onChange={(e) => setEditingFuncaoNome(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleConfirmInlineEditFuncao(idx);
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      handleCancelInlineEditFuncao();
                                    }
                                  }}
                                  autoFocus
                                  className="flex-1 min-w-0 px-3 py-1.5 bg-white border border-accent-ring rounded-lg text-sm focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleConfirmInlineEditFuncao(idx)}
                                  disabled={!editingFuncaoNome.trim()}
                                  title={tCommon('save')}
                                  aria-label={tCommon('save')}
                                  className="p-1.5 rounded-lg bg-brand text-brand-foreground hover:bg-brand-hover disabled:opacity-50"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={handleCancelInlineEditFuncao}
                                  title={tCommon('cancel')}
                                  aria-label={tCommon('cancel')}
                                  className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <span className="text-sm font-semibold text-gray-800">{f.nome}</span>
                                {fConfig && (
                                  <>
                                    {fConfig.segmentos && fConfig.segmentos.length > 0 ? (
                                      <div className="flex flex-wrap gap-1">
                                        {fConfig.segmentos.map((s) => (
                                          <span
                                            key={s.segmento.id}
                                            className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-accent-soft text-accent-ink border border-accent-soft-border"
                                          >
                                            {s.segmento.nome}
                                          </span>
                                        ))}
                                      </div>
                                    ) : (
                                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                                        {t('functions.allSegmentsDefault')}
                                      </span>
                                    )}
                                    {fConfig.localAtuacao && (
                                      <span className="inline-flex items-center gap-1 text-[11px] text-gray-500 font-medium">
                                        <MapPin className="w-3 h-3 text-gray-400" />
                                        {fConfig.localAtuacao}
                                      </span>
                                    )}
                                  </>
                                )}
                              </>
                            )}
                          </div>
                          {!isInlineEditing && (
                            <div className="flex items-center gap-2 shrink-0">
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    fConfig
                                      ? handleOpenConfigureFuncao(fConfig)
                                      : handleStartInlineEditFuncao(idx, f.nome)
                                  }
                                  title={t('functions.editTitle')}
                                  aria-label={t('functions.editTitle')}
                                  className="p-2 border border-gray-200 hover:border-blue-200 rounded-xl bg-white hover:bg-blue-50 text-blue-600 transition-all flex items-center justify-center"
                                >
                                  <Pencil className="w-4 h-4 text-blue-600" />
                                </button>
                              )}
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteFuncao(f)}
                                  className="p-2 border border-red-100 hover:bg-red-50 rounded-xl text-red-500 bg-white transition-all flex items-center justify-center"
                                  title={tCommon('delete')}
                                  aria-label={tCommon('delete')}
                                >
                                  <Trash2 className="w-4 h-4 text-red-500" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </TabPanel>
          </TabsShell>
        ) : (
          /* ─── Modo Criação (sem abas) ─── */
          <form id="ministerio-form" onSubmit={handleSave}>
            <div className="space-y-4 p-6">
              <InputField
                id="min-nome"
                label={t('modal.fields.name')}
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder={t('modal.fields.namePlaceholder')}
              />
              <TextareaField
                id="min-descricao"
                label={t('modal.fields.description')}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder={t('modal.fields.descriptionPlaceholder')}
                rows={3}
              />
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
                <input type="checkbox" checked={usaEscalas} onChange={(event) => setUsaEscalas(event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-accent-ring text-accent-ink focus:ring-accent-ring" />
                <span>
                  <span className="block text-sm font-semibold text-gray-800">{t('scheduleEligibility.ministryLabel')}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-gray-500">{t('scheduleEligibility.ministryHelp')}</span>
                </span>
              </label>
              <div className="space-y-2">
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <InputField
                      id="new-ministry-function"
                      label={t('functions.newFunction')}
                      type="text"
                      value={novaFuncao}
                      onChange={(e) => setNovaFuncao(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddFuncao(); } }}
                      placeholder={t('functions.functionPlaceholder')}
                    />
                  </div>
                  <button type="button" onClick={handleAddFuncao} disabled={!novaFuncao.trim()} className="shrink-0 px-3 py-2.5 bg-brand text-brand-foreground text-sm font-semibold rounded-xl hover:bg-brand-hover disabled:opacity-50">{t('functions.add')}</button>
                </div>
                <p className="text-xs text-gray-400">{t('functions.description')}</p>
                {funcoes.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {funcoes.map((f, idx) =>
                      editingFuncaoIdx === idx ? (
                        <span key={`edit-pill-${idx}`} className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-accent-ring rounded-lg">
                          <input
                            type="text"
                            value={editingFuncaoNome}
                            onChange={(e) => setEditingFuncaoNome(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleConfirmInlineEditFuncao(idx);
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                handleCancelInlineEditFuncao();
                              }
                            }}
                            autoFocus
                            className="w-28 text-xs font-semibold text-gray-800 focus:outline-none"
                          />
                          <button type="button" onClick={() => handleConfirmInlineEditFuncao(idx)} className="text-brand hover:opacity-80" title={tCommon('save')} aria-label={tCommon('save')}>
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={handleCancelInlineEditFuncao} className="text-gray-400 hover:text-gray-600" title={tCommon('cancel')} aria-label={tCommon('cancel')}>
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ) : (
                        <span key={`pill-${idx}-${f.nome}`} className="inline-flex items-center gap-1.5 px-3 py-1 bg-accent-soft text-accent-ink text-xs font-semibold rounded-lg border border-accent-soft-border">
                          {f.nome}
                          <button type="button" onClick={() => handleStartInlineEditFuncao(idx, f.nome)} className="hover:text-blue-600" title={t('functions.editTitle')} aria-label={t('functions.editTitle')}>
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button type="button" onClick={() => handleRemoveFuncao(idx)} className="hover:text-red-500">×</button>
                        </span>
                      ),
                    )}
                  </div>
                )}
              </div>
            </div>
          </form>
        )}

      </ModalShell>

      {/* Modal: Editar Função (Nome + Segmentos + Local) */}
      <ModalShell
        isOpen={!!configuringFuncao}
        title={t('functions.editTitle')}
        description={t('functions.editDesc')}
        onClose={() => setConfiguringFuncao(null)}
        size="md"
        footer={
          <ModalFooter
            primaryLabel={tCommon('save')}
            onCancel={() => setConfiguringFuncao(null)}
            form="configurar-funcao-form"
            loading={savingConfiguringFuncao}
            disabled={!configuringNome.trim()}
          />
        }
      >
        {configuringFuncao && (
          <form id="configurar-funcao-form" onSubmit={handleSaveConfiguringFuncao} className="space-y-5 p-4 sm:p-6">
            <div className="space-y-1">
              <span className="text-xs uppercase font-semibold text-gray-500 block">
                {selectedMinisterio?.nome}
              </span>
              <InputField
                id="config-funcao-nome"
                label={t('functions.nameLabel')}
                value={configuringNome}
                onChange={(e) => setConfiguringNome(e.target.value)}
                placeholder={t('functions.functionPlaceholder')}
                required
              />
            </div>

            {/* Segmentos de Atuação */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider block">
                {t('functions.segments')}
              </label>
              <p className="text-xs text-gray-500">
                {t('functions.selectSegmentsHelp')}
              </p>

              {churchSegments.length === 0 ? (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
                  Nenhum momento litúrgico cadastrado na igreja. Você pode cadastrar em Configurações → Liturgia e Escalas.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {churchSegments.map((seg) => {
                    const isChecked = configuringSegmentIds.includes(seg.id);
                    return (
                      <CheckboxField
                        key={seg.id}
                        id={`funcao-seg-${seg.id}`}
                        label={seg.nome}
                        checked={isChecked}
                        onChange={() => toggleConfiguringSegment(seg.id)}
                      />
                    );
                  })}
                </div>
              )}
            </div>

            {/* Local de Atuação */}
            <div>
              <InputField
                id="config-work-location"
                label={t('functions.location')}
                value={configuringLocation}
                onChange={(e) => setConfiguringLocation(e.target.value)}
                placeholder={t('functions.locationPlaceholder')}
              />
            </div>
          </form>
        )}
      </ModalShell>

      <ConfirmDialog
        isOpen={!!pendingRemoveMembro}
        title="Remover membro do ministério"
        description={
          pendingRemoveMembro ? (
            <>
              Tem certeza que deseja remover <strong>{pendingRemoveMembro.nome}</strong> deste ministério?
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Remover"
        variant="danger"
        loading={removingMembroLoading}
        onConfirm={() => {
          if (pendingRemoveMembro) {
            void handleRemoveMembro(pendingRemoveMembro.membroId);
          }
        }}
        onCancel={() => setPendingRemoveMembro(null)}
      />

      <ConfirmDialog
        isOpen={!!pendingDeleteFuncao}
        title={t('functions.deleteTitle')}
        description={pendingDeleteFuncao ? t('functions.deleteConfirm', { name: pendingDeleteFuncao.nome }) : ''}
        confirmLabel={tCommon('delete')}
        variant="danger"
        loading={deletingFuncaoLoading}
        onConfirm={confirmDeleteFuncao}
        onCancel={() => setPendingDeleteFuncao(null)}
      />

      <ConfirmDialog
        isOpen={!!pendingArchiveMinisterio}
        title={t('modal.archiveTitle')}
        description={pendingArchiveMinisterio ? t('modal.archiveConfirm', { name: pendingArchiveMinisterio.nome }) : ''}
        confirmLabel={t('modal.archiveAction')}
        variant="warning"
        loading={confirmLoading}
        onConfirm={confirmArchiveMinisterio}
        onCancel={() => setPendingArchiveMinisterio(null)}
      />

      <PlanUpgradeGate
        variant="modal"
        open={Boolean(ministryLimitGate)}
        onClose={() => setMinistryLimitGate(null)}
        limit="maxActiveMinistries"
        currentCount={ministryLimitGate?.currentCount}
        maxCount={ministryLimitGate?.maxCount}
        requiredPlan={ministryLimitGate?.requiredPlan}
        currentPlan={currentUser?.tenant?.plano}
        tenantName={currentUser?.tenant?.nome}
      />
    </div>
  );
}
