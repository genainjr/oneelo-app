'use client';

import { Suspense, useState, useEffect, useMemo, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMembros } from '@/hooks/use-membros';
import { PageHeader } from '@/components/app/page-header';
import { NovoParamTrigger } from '@/components/app/novo-param-trigger';
import { DataTable, Column } from '@/components/app/data-table';
import { MembroModal } from '@/components/app/membro-modal';
import { CarteirinhaModal } from '@/components/app/carteirinha-modal';
import { MemberImportModal } from '@/components/app/member-import-modal';
import { MemberImportHistory } from '@/components/app/member-import-history';
import { PlanUpgradeGate } from '@/components/app/plan-upgrade-gate';
import { SolicitacoesTriagemTab } from '@/components/app/solicitacoes-triagem-tab';
import { JoinLinkCard } from '@/components/app/join-link-card';
import { PromoteVisitanteModal } from '@/components/app/promote-visitante-modal';
import { CreateMembroUserModal } from '@/components/app/create-membro-user-modal';
import { WelcomeActivationModal } from '@/components/app/welcome-activation-modal';
import { PasswordRecoveryModal } from '@/components/app/password-recovery-modal';
import { Users, Inbox, UserCheck, UserPlus, Link2, Loader2, Lock, KeyRound, FileSpreadsheet } from 'lucide-react';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { FilterShell, FilterActions } from '@/components/app/filter-shell';
import { FilterInput, FilterSelect } from '@/components/app/filter-field';
import { useFilterState } from '@/hooks/use-filter-state';
import { ModalShell, ModalFooter } from '@/components/app/modal-shell';
import { InputField } from '@/components/app/form-field';
import { StatusBadge } from '@/components/app/status-badge';
import { ContactCell } from '@/components/app/contact-cell';
import { EntityCard } from '@/components/app/entity-card';
import { InitialsAvatar } from '@/components/app/initials-avatar';
import { getMemberDisplayName } from '@/components/app/escala-shared';
import { Membro, MembroSavePayload, MembroUpdateResult, Tag, AuthUser, DocumentJob, PlanFeatureKey, PlanLimitKey, Plano } from '@/types';
import { api } from '@/lib/api';
import { isPlanRestrictionError } from '@/lib/plans-catalog';
import { formatDate, formatPhone, MINISTRY_ROLE_LABEL, STATUS_MEMBRO_COLOR, STATUS_MEMBRO_LABEL } from '@/lib/utils';
import { useAuthUser } from '@/contexts/auth-user-context';

type FeedbackMessage = {
  type: 'success' | 'error';
  message: string;
} | null;

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function getReadableTextColor(hexColor?: string | null) {
  const hex = (hexColor || '').replace('#', '').trim();
  if (hex.length !== 6) return '#111827';

  const r = Number.parseInt(hex.slice(0, 2), 16);
  const g = Number.parseInt(hex.slice(2, 4), 16);
  const b = Number.parseInt(hex.slice(4, 6), 16);
  if ([r, g, b].some((value) => Number.isNaN(value))) return '#111827';

  const luminance = (0.299 * r) + (0.587 * g) + (0.114 * b);
  return luminance > 170 ? '#111827' : '#ffffff';
}

function MembrosPageContent() {
  const t = useTranslations('members');
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<'membros' | 'fichas' | 'auto-cadastro' | 'importar'>('membros');
  const [importHistoryRefreshKey, setImportHistoryRefreshKey] = useState(0);
  const [pendentesCount, setPendentesCount] = useState<number>(0);

  async function fetchPendentesCount() {
    try {
      const res = await api.get<{ total: number }>('/api/membros/solicitacoes/count');
      setPendentesCount(res.total || 0);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    fetchPendentesCount();
  }, []);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'fichas' || tab === 'auto-cadastro' || tab === 'importar') {
      setActiveTab(tab);
    }
  }, [searchParams]);
  const { user, loadingUser, setUser: setAuthUser } = useAuthUser();

  function syncAuthenticatedMemberPhoto(memberId: string, member: Membro) {
    setAuthUser((current) => {
      if (!current?.membro || current.memberId !== memberId) return current;

      return {
        ...current,
        membro: {
          ...current.membro,
          fotoUrl: member.fotoUrl ?? null,
          fotoKey: member.fotoKey ?? null,
        },
      };
    });
  }

  useEffect(() => {
    if (loadingUser || !user) return;
    if (user.role === 'BASIC') router.replace('/personal-panel');
  }, [loadingUser, user, router]);

  const {
    membros,
    loading,
    error,
    applyFilter,
    refetch,
    createMembro,
    updateMembro,
    deleteMembro,
    uploadMembroFoto,
    removeMembroFoto,
    bulkTag,
    bulkDeleteMembros,
    promoteVisitante,
    generateActivationLink,
    createUserForMember,
  } = useMembros();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMembro, setEditingMembro] = useState<Membro | null>(null);
  const [carteirinhaMembro, setCarteirinhaMembro] = useState<Membro | null>(null);
  const [upgradeGateState, setUpgradeGateState] = useState<{
    feature?: PlanFeatureKey;
    limit?: PlanLimitKey;
    currentCount?: number;
    maxCount?: number;
    requiredPlan?: Plano;
  } | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);

  const planCaps = user?.tenant?.planCapabilities;
  const isAdmin = user?.role === 'ADMIN';
  const canCreateUser = user?.role === 'ADMIN' || user?.role === 'STAFF';
  const [creatingUserMembro, setCreatingUserMembro] = useState<Membro | null>(null);
  const [recoveryMembro, setRecoveryMembro] = useState<Membro | null>(null);
  const canImportSpreadsheet = planCaps?.memberImportSpreadsheet ?? true;
  const canMemberCardIndividual = planCaps?.memberCardIndividual ?? true;
  const canMemberCardBatchA4 = planCaps?.memberCardBatchA4 ?? true;
  const [isBulkDeleteConfirmOpen, setIsBulkDeleteConfirmOpen] = useState(false);
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [tagsList, setTagsList] = useState<Tag[]>([]);
  const [selectedBulkTags, setSelectedBulkTags] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<'ADD' | 'REMOVE'>('ADD');

  const [showNewTagInput, setShowNewTagInput] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState('#52525b');
  const [feedback, setFeedback] = useState<FeedbackMessage>(null);
  const [pendingDeleteMembro, setPendingDeleteMembro] = useState<Membro | null>(null);
  const [deleteDisableUser, setDeleteDisableUser] = useState(true);
  const [bulkDeleteDisableUsers, setBulkDeleteDisableUsers] = useState(true);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [promotingMembro, setPromotingMembro] = useState<Membro | null>(null);
  const [activationLoadingId, setActivationLoadingId] = useState<string | null>(null);
  const [welcomeModal, setWelcomeModal] = useState<{
    isOpen: boolean;
    membro: Membro | null;
    user: { id: string; nome: string; email: string; activationExpiresAt?: string | null } | null;
    activationLink: string | null;
    title?: string;
    badgeTitle?: string;
    description?: string;
  }>({
    isOpen: false,
    membro: null,
    user: null,
    activationLink: null,
  });
  const membersListTopRef = useRef<HTMLDivElement | null>(null);

  const itemsPerPage = 10;

  async function fetchTags() {
    try {
      const data = await api.get<Tag[]>('/api/tags');
      setTagsList(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Erro ao buscar tags:', e);
    }
  }

  useEffect(() => {
    let mounted = true;

    api.get<Tag[]>('/api/tags')
      .then((data) => {
        if (mounted) setTagsList(Array.isArray(data) ? data : []);
      })
      .catch((e) => {
        console.error('Erro ao buscar tags:', e);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const {
    formState: filterState,
    setField: setFilterField,
    handleClear: handleClearFilters,
    handleSubmit: handleFilterSubmit,
    isDebouncing,
  } = useFilterState({
    initialState: {
      nome: '',
      whatsapp: '',
      status: '',
      tags: [] as string[],
      operacao: 'OR' as 'AND' | 'OR',
    },
    debounceFields: [],
    debounceMs: 350,
    onApply: (filters) => {
      setCurrentPage(1);
      applyFilter({
        nome: filters.nome || undefined,
        whatsapp: filters.whatsapp || undefined,
        status: filters.status || undefined,
        tags: filters.tags.join(',') || undefined,
        operacao: filters.operacao,
      });
    },
  });

  function handleToggleTagFilter(tagNome: string) {
    const nextTags = filterState.tags.includes(tagNome)
      ? filterState.tags.filter(t => t !== tagNome)
      : [...filterState.tags, tagNome];
    
    setFilterField('tags', nextTags);
    applyFilter({
      nome: filterState.nome || undefined,
      whatsapp: filterState.whatsapp || undefined,
      status: filterState.status || undefined,
      tags: nextTags.join(',') || undefined,
      operacao: filterState.operacao,
    });
  }

  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return membros.slice(start, start + itemsPerPage);
  }, [membros, currentPage]);

  function scrollMembersListToTop() {
    if (typeof window === 'undefined') return;

    window.requestAnimationFrame(() => {
      const target = membersListTopRef.current;
      if (!target) return;

      const dashboardScrollContainer = target.closest<HTMLElement>('[data-dashboard-scroll-container]');

      if (dashboardScrollContainer) {
        const containerRect = dashboardScrollContainer.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const top = dashboardScrollContainer.scrollTop + targetRect.top - containerRect.top - 16;

        dashboardScrollContainer.scrollTo({
          top: Math.max(top, 0),
          behavior: 'auto',
        });
        return;
      }

      target.scrollIntoView({ behavior: 'auto', block: 'start' });
    });
  }

  function handleMembersPageChange(page: number) {
    setCurrentPage(page);
    scrollMembersListToTop();
  }

  async function handleSaveMembro(data: MembroSavePayload) {
    let saved: MembroUpdateResult;
    try {
      if (editingMembro) {
        saved = await updateMembro(editingMembro.id, data);
      } else {
        saved = await createMembro(data);
      }
    } catch (err) {
      if (isPlanRestrictionError(err) && isAdmin) {
        setIsModalOpen(false);
        setUpgradeGateState({
          feature: err.data.feature,
          limit: err.data.limit ?? 'maxActiveMembers',
          currentCount: err.data.current,
          maxCount: err.data.max,
          requiredPlan: err.data.requiredPlan,
        });
      }
      throw err;
    }
    fetchTags();
    if (saved.activationLink) {
      setFeedback({
        type: 'success',
        message: `${saved.nome} reativado(a) com novo link de ativação gerado.`,
      });
      setWelcomeModal({
        isOpen: true,
        membro: saved,
        user: saved.user ?? null,
        activationLink: saved.activationLink,
        title: 'Cadastro e Acesso Reativados!',
        badgeTitle: `${saved.nome} reativado(a) com novo link de ativação!`,
        description:
          'Membro reativado e nova senha pendente liberada por 72 horas. Envie o link de ativação abaixo pelo WhatsApp.',
      });
    }
    return saved;
  }

  async function handlePromoteVisitante(
    id: string,
    data: { email?: string; whatsapp?: string; criarAcesso: boolean },
  ) {
    let res;
    try {
      res = await promoteVisitante(id, data);
    } catch (err) {
      if (isPlanRestrictionError(err) && isAdmin) {
        setPromotingMembro(null);
        setUpgradeGateState({
          feature: err.data.feature,
          limit: err.data.limit ?? 'maxActiveMembers',
          currentCount: err.data.current,
          maxCount: err.data.max,
          requiredPlan: err.data.requiredPlan,
        });
      }
      throw err;
    }
    setFeedback({
      type: 'success',
      message: `${res.membro.nome} promovido(a) a Membro Ativo com sucesso.`,
    });
    setWelcomeModal({
      isOpen: true,
      membro: res.membro,
      user: res.user,
      activationLink: res.activationLink,
    });
  }

  async function handleGenerateActivationLink(membro: Membro) {
    if (activationLoadingId) return;
    setActivationLoadingId(membro.id);
    setFeedback(null);
    try {
      const res = await generateActivationLink(membro.id);
      setWelcomeModal({
        isOpen: true,
        membro: res.membro,
        user: res.user,
        activationLink: res.activationLink,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: getErrorMessage(err, 'Não foi possível gerar o link de ativação.'),
      });
      void refetch();
    } finally {
      setActivationLoadingId(null);
    }
  }

  function handleDelete(membro: Membro) {
    setDeleteDisableUser(true);
    setPendingDeleteMembro(membro);
  }

  async function confirmDeleteMembro() {
    if (!pendingDeleteMembro) return;
    setConfirmLoading(true);
    setFeedback(null);
    try {
      await deleteMembro(pendingDeleteMembro.id, deleteDisableUser);
      setSelectedIds(prev => prev.filter(id => id !== pendingDeleteMembro.id));
      setPendingDeleteMembro(null);
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: getErrorMessage(err, t('deleteError')) });
    } finally {
      setConfirmLoading(false);
    }
  }

  async function handleCreateTag(e: React.FormEvent) {
    e.preventDefault();
    if (!newTagName.trim()) return;
    try {
      const newTag = await api.post<Tag>('/api/tags', {
        nome: newTagName.trim(),
        cor: newTagColor,
      });
      setTagsList(prev => [...prev, newTag]);
      setNewTagName('');
      setShowNewTagInput(false);
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: getErrorMessage(err, t('tag.error')) });
    }
  }

  async function handleBulkApply() {
    if (selectedIds.length === 0 || selectedBulkTags.length === 0) return;
    try {
      await bulkTag(selectedIds, selectedBulkTags, bulkAction);
      setSelectedIds([]);
      setSelectedBulkTags([]);
      setFeedback({ type: 'success', message: t('bulk.success') });
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: getErrorMessage(err, t('bulk.error')) });
    }
  }

  function openBulkDeleteConfirm() {
    setBulkDeleteDisableUsers(true);
    setIsBulkDeleteConfirmOpen(true);
  }

  async function handleBulkDeleteConfirm() {
    if (selectedIds.length === 0) return;
    setBulkDeleteLoading(true);
    setFeedback(null);
    try {
      await bulkDeleteMembros(selectedIds, bulkDeleteDisableUsers);
      const count = selectedIds.length;
      setSelectedIds([]);
      setIsBulkDeleteConfirmOpen(false);
      setFeedback({
        type: 'success',
        message: `${count} membro(s) excluído(s) com sucesso.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: getErrorMessage(err, 'Erro ao excluir membros em lote.'),
      });
    } finally {
      setBulkDeleteLoading(false);
    }
  }

  async function handleEmitirCarteirinhas(memberIds?: string[]) {
    try {
      setBatchLoading(true);
      const job = await api.post<DocumentJob>('/api/documents/jobs', {
        tipoDocumento: 'CARTEIRINHAS_LOTE',
        formato: 'PDF',
        parametros: memberIds && memberIds.length > 0 ? { memberIds } : undefined,
      });
      if (job?.status === 'COMPLETED') {
        setFeedback({
          type: 'success',
          message: 'As carteirinhas em lote já estão atualizadas e prontas para download na Central de Documentos!',
        });
      } else {
        setFeedback({
          type: 'success',
          message: 'Solicitação de geração de carteirinhas iniciada com sucesso! Você pode acompanhar e baixar o PDF na Central de Documentos.',
        });
      }
      if (memberIds && memberIds.length > 0) {
        setSelectedIds([]);
      }
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: getErrorMessage(err, 'Falha ao solicitar geração das carteirinhas.'),
      });
    } finally {
      setBatchLoading(false);
    }
  }

  const columns: Column<Membro>[] = [
    {
      key: 'nome',
      header: t('columns.name'),
      className: 'font-medium text-gray-900',
      render: (m) => (
        <div className="flex items-center gap-3">
          <InitialsAvatar name={m.nome} src={m.fotoUrl} alt={m.nome} />
          <span className="font-bold text-gray-900 hover:text-accent-ink cursor-pointer" onClick={() => { setEditingMembro(m); setIsModalOpen(true); }}>
            {m.nome}
          </span>
        </div>
      ),
    },
    {
      key: 'contato',
      header: t('columns.contact'),
      render: (m) => <ContactCell whatsapp={m.whatsapp} email={m.email} />,
    },
    {
      key: 'status',
      header: t('columns.status'),
      render: (m) => (
        <StatusBadge
          label={STATUS_MEMBRO_LABEL[m.status]}
          className={`font-bold ${STATUS_MEMBRO_COLOR[m.status]}`}
        />
      ),
    },
    {
      key: 'dataNascimento',
      header: t('columns.birthDate'),
      render: (m) => (
        <span className="text-gray-600">{formatDate(m.dataNascimento)}</span>
      ),
    },
    {
      key: 'tags',
      header: t('columns.tags'),
      render: (m) => (
        <div className="space-y-1">
          {m.tags && m.tags.length > 0 ? (
            m.tags.slice(0, 3).map((mt) => (
              <p key={mt.tag.id} className="text-xs font-semibold" style={{ color: mt.tag.cor }}>
                {mt.tag.nome}
              </p>
            ))
          ) : (
            <span className="text-xs text-gray-300">-</span>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (m) => (
        <div className="flex items-center justify-end gap-2">
          {!m.user && canCreateUser && (
            <button
              type="button"
              onClick={() => setCreatingUserMembro(m)}
              className="p-2 border border-indigo-200 hover:border-indigo-300 rounded-xl text-indigo-700 bg-indigo-50 transition-all hover:bg-indigo-100 flex items-center justify-center"
              title="Criar Usuário"
            >
              <UserPlus className="w-4 h-4" />
            </button>
          )}
          {m.user && canCreateUser && (
            <button
              type="button"
              onClick={() => setRecoveryMembro(m)}
              className="p-2 border border-blue-200 hover:border-blue-300 rounded-xl text-blue-700 bg-blue-50 transition-all hover:bg-blue-100 flex items-center justify-center"
              title="Recuperação de Acesso / Redefinir Senha"
            >
              <KeyRound className="w-4 h-4" />
            </button>
          )}
          {m.user?.status === 'PENDING' && m.user?.role === 'BASIC' && (
            <button
              type="button"
              onClick={() => handleGenerateActivationLink(m)}
              disabled={activationLoadingId === m.id}
              className="p-2 border border-amber-200 hover:border-amber-300 rounded-xl text-amber-700 bg-amber-50 transition-all hover:bg-amber-100 flex items-center justify-center disabled:opacity-60"
              title="Link de ativação (usuário pendente)"
            >
              {activationLoadingId === m.id ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Link2 className="w-4 h-4" />
              )}
            </button>
          )}
          {m.status === 'VISITANTE' && (
            <button
              type="button"
              onClick={() => setPromotingMembro(m)}
              className="p-2 border border-emerald-200 hover:border-emerald-300 rounded-xl text-emerald-700 bg-emerald-50 transition-all hover:bg-emerald-100 flex items-center justify-center"
              title="Promover a Membro"
            >
              <UserCheck className="w-4 h-4" />
            </button>
          )}
          {(canMemberCardIndividual || isAdmin) && (
            <button
              onClick={() => {
                if (!canMemberCardIndividual) {
                  setUpgradeGateState({ feature: 'memberCardIndividual' });
                  return;
                }
                setCarteirinhaMembro(m);
              }}
              className="p-2 border border-gray-200 hover:border-accent-soft-border rounded-xl text-accent-ink bg-white transition-all hover:bg-accent-soft flex items-center justify-center"
              title={
                canMemberCardIndividual
                  ? 'Carteirinha Digital'
                  : 'Carteirinha Digital (Disponível no plano Essencial)'
              }
            >
              {canMemberCardIndividual ? (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
                </svg>
              ) : (
                <Lock className="w-4 h-4 text-slate-400" />
              )}
            </button>
          )}
          <button
            onClick={() => {
              setEditingMembro(m);
              setIsModalOpen(true);
            }}
            className="p-2 border border-gray-200 hover:border-blue-200 rounded-xl text-blue-600 bg-white transition-all hover:bg-blue-50 flex items-center justify-center"
            title={t('editTooltip')}
          >
            <svg className="w-4 h-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
            </svg>
          </button>
          <button
            onClick={() => handleDelete(m)}
            className="p-2 border border-red-100 hover:bg-red-50 rounded-xl text-red-500 transition-all flex items-center justify-center"
            title={t('deleteTooltip')}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="p-6 space-y-6">
      <NovoParamTrigger
        onTrigger={() => {
          setEditingMembro(null);
          setIsModalOpen(true);
        }}
      />
      <PageHeader
        title={t('pageTitle')}
        description={t('pageDescription')}
        stackActionsOnMobile
        action={
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
            {(canMemberCardBatchA4 || isAdmin) && (
              <button
                type="button"
                onClick={() => {
                  if (!canMemberCardBatchA4) {
                    setUpgradeGateState({ feature: 'memberCardBatchA4' });
                    return;
                  }
                  handleEmitirCarteirinhas();
                }}
                disabled={batchLoading}
                className="flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-2xs transition-all hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                title={
                  canMemberCardBatchA4
                    ? 'Gerar PDF em lote de todos os membros ativos para gráfica (folha A4)'
                    : 'Disponível no plano Profissional'
                }
              >
                {canMemberCardBatchA4 ? (
                  <svg className="w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                  </svg>
                ) : (
                  <Lock className="w-4 h-4 text-slate-400" />
                )}
                {batchLoading ? 'Solicitando...' : 'Emitir Carteirinhas (Lote)'}
              </button>
            )}
            <button
              onClick={() => {
                setEditingMembro(null);
                setIsModalOpen(true);
              }}
              className="flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground shadow-sm transition-all hover:bg-brand-hover"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              {t('new')}
            </button>
          </div>
        }
      />

      {error && (
        <div className="p-4 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => window.location.reload()} className="underline font-semibold hover:text-red-800">
            {t('reload')}
          </button>
        </div>
      )}

      {feedback && (
        <div className={`p-4 text-sm border rounded-lg flex items-center justify-between ${
          feedback.type === 'success'
            ? 'text-emerald-700 bg-emerald-50 border-emerald-100'
            : 'text-red-700 bg-red-50 border-red-100'
        }`}>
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

      <div className="border-b border-gray-200">
        <div className="flex flex-wrap gap-2 pb-2 sm:gap-6 sm:pb-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('membros');
              void refetch();
            }}
            className={`min-h-11 shrink-0 whitespace-nowrap justify-center rounded-xl px-3 text-sm font-semibold transition-all flex items-center gap-2 sm:min-h-0 sm:rounded-none sm:border-b-2 sm:px-1 sm:py-3.5 ${
              activeTab === 'membros'
                ? 'bg-accent-soft text-accent-ink sm:bg-transparent sm:border-accent-ink sm:text-accent-ink'
                : 'text-gray-500 hover:text-gray-700 sm:border-transparent'
            }`}
          >
            <Users className="h-4 w-4 shrink-0" />
            <span>Membros Cadastrados</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('fichas')}
            className={`min-h-11 shrink-0 whitespace-nowrap justify-center rounded-xl px-3 text-sm font-semibold transition-all flex items-center gap-2 sm:min-h-0 sm:rounded-none sm:border-b-2 sm:px-1 sm:py-3.5 ${
              activeTab === 'fichas'
                ? 'bg-accent-soft text-accent-ink sm:bg-transparent sm:border-accent-ink sm:text-accent-ink'
                : 'text-gray-500 hover:text-gray-700 sm:border-transparent'
            }`}
          >
            <Inbox className="h-4 w-4 shrink-0" />
            <span>Fichas Recebidas</span>
            {pendentesCount > 0 && (
              <span className="inline-flex items-center justify-center rounded-full bg-amber-500 px-2 py-0.5 text-xs font-bold text-white shadow-2xs">
                {pendentesCount}
              </span>
            )}
          </button>
          {canCreateUser && (
            <button
              type="button"
              onClick={() => setActiveTab('auto-cadastro')}
              className={`min-h-11 shrink-0 whitespace-nowrap justify-center rounded-xl px-3 text-sm font-semibold transition-all flex items-center gap-2 sm:min-h-0 sm:rounded-none sm:border-b-2 sm:px-1 sm:py-3.5 ${
                activeTab === 'auto-cadastro'
                  ? 'bg-accent-soft text-accent-ink sm:bg-transparent sm:border-accent-ink sm:text-accent-ink'
                  : 'text-gray-500 hover:text-gray-700 sm:border-transparent'
              }`}
            >
              <Link2 className="h-4 w-4 shrink-0" />
              <span>Link de Auto-Cadastro</span>
            </button>
          )}
          {(canImportSpreadsheet || isAdmin) && (
            <button
              type="button"
              onClick={() => {
                if (!canImportSpreadsheet) {
                  setUpgradeGateState({ feature: 'memberImportSpreadsheet' });
                  return;
                }
                setActiveTab('importar');
              }}
              className={`min-h-11 shrink-0 whitespace-nowrap justify-center rounded-xl px-3 text-sm font-semibold transition-all flex items-center gap-2 sm:min-h-0 sm:rounded-none sm:border-b-2 sm:px-1 sm:py-3.5 ${
                activeTab === 'importar'
                  ? 'bg-accent-soft text-accent-ink sm:bg-transparent sm:border-accent-ink sm:text-accent-ink'
                  : 'text-gray-500 hover:text-gray-700 sm:border-transparent'
              }`}
              title={
                canImportSpreadsheet
                  ? 'Importar membros em lote via planilha Excel (.xlsx) ou CSV'
                  : 'Disponível a partir do plano Essencial'
              }
            >
              {canImportSpreadsheet ? (
                <FileSpreadsheet className="h-4 w-4 shrink-0" />
              ) : (
                <Lock className="h-4 w-4 shrink-0 text-slate-400" />
              )}
              <span>Importar Planilha</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === 'fichas' ? (
        <SolicitacoesTriagemTab onCountChanged={fetchPendentesCount} tenantName={user?.tenant?.nome} />
      ) : activeTab === 'auto-cadastro' && canCreateUser ? (
        <JoinLinkCard
          slug={user?.tenant?.slug}
          tenantName={user?.tenant?.nome}
          canUseCustomDomain={planCaps?.customDomain ?? true}
        />
      ) : activeTab === 'importar' && canImportSpreadsheet ? (
        <div className="space-y-6">
          <MemberImportModal
            mode="inline"
            isOpen={true}
            onClose={() => setActiveTab('membros')}
            onImported={() => {
              refetch();
              setImportHistoryRefreshKey((prev) => prev + 1);
            }}
            onSuccess={() => {
              refetch();
              setActiveTab('membros');
              setFeedback({
                type: 'success',
                message: 'Importação de membros concluída com sucesso! Os novos membros já estão visíveis na lista.',
              });
            }}
          />
          <MemberImportHistory key={importHistoryRefreshKey} />
        </div>
      ) : (
        <>
          <div ref={membersListTopRef}>
        {/* Filters */}
        <FilterShell
          onSubmit={handleFilterSubmit}
          actions={
            <FilterActions
              clearLabel={t('filter.clear')}
              reloadLabel={t('reload', { defaultValue: 'Recarregar' }) || 'Recarregar'}
              onClear={() => handleClearFilters()}
              onReload={refetch}
              loading={loading}
              isDebouncing={isDebouncing}
            />
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FilterInput
              id="search-nome"
              type="search"
              label={t('filter.nameLabel')}
              value={filterState.nome}
              onChange={(e) => setFilterField('nome', e.target.value)}
              placeholder={t('filter.namePlaceholder')}
            />

            <FilterInput
              id="search-whatsapp"
              type="text"
              label={t('filter.whatsappLabel')}
              value={filterState.whatsapp}
              onChange={(e) => setFilterField('whatsapp', e.target.value)}
              placeholder={t('filter.whatsappPlaceholder')}
            />

            <FilterSelect
              id="search-status"
              label={t('filter.statusLabel')}
              value={filterState.status}
              onChange={(e) => setFilterField('status', e.target.value)}
            >
              <option value="">{t('filter.allStatuses')}</option>
              <option value="ATIVO">{t('status.ATIVO')}</option>
              <option value="INATIVO">{t('status.INATIVO')}</option>
              <option value="VISITANTE">{t('status.VISITANTE')}</option>
              <option value="TRANSFERIDO">{t('status.TRANSFERIDO')}</option>
            </FilterSelect>
          </div>

          {/* Tags filter */}
          <div className="pt-3 border-t border-gray-100 mt-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex-1">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-2">
                {t('filter.tagsLabel')}
              </span>
              <div className="flex flex-wrap gap-2">
                {tagsList.map((tag) => {
                  const active = filterState.tags.includes(tag.nome);
                  const activeTextColor = getReadableTextColor(tag.cor);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => handleToggleTagFilter(tag.nome)}
                      style={{
                        backgroundColor: active ? tag.cor : 'transparent',
                        color: active ? activeTextColor : tag.cor,
                        borderColor: active ? tag.cor : `${tag.cor}99`,
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border rounded-lg transition-all shadow-2xs hover:shadow-xs ${
                        active ? 'ring-2 ring-offset-1 ring-accent-ring/40' : 'opacity-90'
                      }`}
                    >
                      {active && (
                        <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                      {tag.nome}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setShowNewTagInput(true)}
                  className="px-2 py-1 text-xs font-medium border border-dashed border-gray-300 hover:border-accent-ring rounded-lg text-gray-500 hover:text-accent-ink transition-all flex items-center gap-1"
                >
                  {t('filter.newTag')}
                </button>
              </div>
            </div>

            {filterState.tags.length > 1 && (
              <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 p-1.5 rounded-xl self-start md:self-auto">
                <span className="text-xs font-medium text-gray-500 px-1">{t('filter.compositeFilter')}</span>
                <button
                  type="button"
                  onClick={() => {
                    setFilterField('operacao', 'AND');
                  }}
                  className={`px-2 py-1 text-xs font-semibold rounded-lg transition-all ${filterState.operacao === 'AND' ? 'bg-brand text-brand-foreground shadow-xs' : 'text-gray-600 hover:bg-gray-200'}`}
                >
                  AND (E)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilterField('operacao', 'OR');
                  }}
                  className={`px-2 py-1 text-xs font-semibold rounded-lg transition-all ${filterState.operacao === 'OR' ? 'bg-brand text-brand-foreground shadow-xs' : 'text-gray-600 hover:bg-gray-200'}`}
                >
                  OR (OU)
                </button>
              </div>
            )}
          </div>
        </FilterShell>
      </div>

      {/* New Tag Modal */}
      <ModalShell
        isOpen={showNewTagInput}
        title={t('tag.createTitle')}
        onClose={() => setShowNewTagInput(false)}
        size="sm"
        footer={
          <ModalFooter
            form="new-tag-form"
            onCancel={() => setShowNewTagInput(false)}
          />
        }
      >
        <form id="new-tag-form" onSubmit={handleCreateTag}>
          <div className="space-y-4 p-6">
            <InputField
              label={t('tag.nameLabel')}
              type="text"
              required
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              placeholder={t('tag.namePlaceholder')}
            />
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">{t('tag.colorLabel')}</label>
              <div className="flex gap-2">
                <input
                  type="color"
                  value={newTagColor}
                  onChange={(e) => setNewTagColor(e.target.value)}
                  className="w-10 h-9 p-0 border border-gray-200 rounded-lg cursor-pointer"
                />
                <input
                  type="text"
                  value={newTagColor}
                  onChange={(e) => setNewTagColor(e.target.value)}
                  className="flex-1 px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-mono focus:outline-none focus:border-accent-ring focus:bg-white transition-all"
                />
              </div>
            </div>
          </div>
        </form>
      </ModalShell>

      {/* Members Table */}
      <DataTable
        columns={columns}
        data={paginatedData}
        loading={loading}
        selectedIds={selectedIds}
        onSelectChange={setSelectedIds}
        currentPage={currentPage}
        totalItems={membros.length}
        itemsPerPage={itemsPerPage}
        onPageChange={handleMembersPageChange}
        scrollOnPageChange={false}
        emptyTitle={t('empty.noResults')}
        emptyDescription={t('empty.noResultsDesc')}
        renderMobileCard={(membro) => (
          <EntityCard
            leadingVisual={<InitialsAvatar name={membro.nome} src={membro.fotoUrl} alt={membro.nome} />}
            title={getMemberDisplayName(membro)}
            subtitle={[formatPhone(membro.whatsapp), formatDate(membro.dataNascimento)].filter((value) => value !== '—').join(' • ')}
            badge={
              <StatusBadge
                label={STATUS_MEMBRO_LABEL[membro.status]}
                className={`font-bold ${STATUS_MEMBRO_COLOR[membro.status]}`}
              />
            }
            className={selectedIds.includes(membro.id) ? 'ring-2 ring-accent-ring/40 border-accent-soft-border' : ''}
            meta={(membro.ministerios || [])
              .map((ministerio) => ministerio.ministerio?.nome)
              .filter(Boolean)
              .join(', ') || 'Sem ministério'}
            footer={
              <button
                type="button"
                onClick={() => {
                  if (selectedIds.includes(membro.id)) {
                    setSelectedIds(selectedIds.filter((id) => id !== membro.id));
                  } else {
                    setSelectedIds([...selectedIds, membro.id]);
                  }
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-3 text-xs font-semibold transition-all ${
                  selectedIds.includes(membro.id)
                    ? 'border-accent-soft-border bg-accent-soft text-accent-ink'
                    : 'border-gray-100 bg-gray-50 text-gray-600 hover:bg-gray-100'
                }`}
                aria-pressed={selectedIds.includes(membro.id)}
              >
                <span>{selectedIds.includes(membro.id) ? 'Selecionado' : 'Selecionar para tags'}</span>
                <svg
                  className={`h-4 w-4 ${selectedIds.includes(membro.id) ? 'text-accent-ink' : 'text-gray-400'}`}
                  fill={selectedIds.includes(membro.id) ? 'currentColor' : 'none'}
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  {selectedIds.includes(membro.id) ? (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                  )}
                </svg>
              </button>
            }
            actions={
              <>
                {!membro.user && canCreateUser && (
                  <button
                    type="button"
                    onClick={() => setCreatingUserMembro(membro)}
                    className="p-2 border border-indigo-200 hover:border-indigo-300 rounded-xl text-indigo-700 bg-indigo-50 transition-all hover:bg-indigo-100 flex items-center justify-center"
                    title="Criar Usuário"
                  >
                    <UserPlus className="w-4 h-4" />
                  </button>
                )}
                {membro.user && canCreateUser && (
                  <button
                    type="button"
                    onClick={() => setRecoveryMembro(membro)}
                    className="p-2 border border-blue-200 hover:border-blue-300 rounded-xl text-blue-700 bg-blue-50 transition-all hover:bg-blue-100 flex items-center justify-center"
                    title="Recuperação de Acesso / Redefinir Senha"
                  >
                    <KeyRound className="w-4 h-4" />
                  </button>
                )}
                {membro.user?.status === 'PENDING' && membro.user?.role === 'BASIC' && (
                  <button
                    type="button"
                    onClick={() => handleGenerateActivationLink(membro)}
                    disabled={activationLoadingId === membro.id}
                    className="p-2 border border-amber-200 hover:border-amber-300 rounded-xl text-amber-700 bg-amber-50 transition-all hover:bg-amber-100 flex items-center justify-center disabled:opacity-60"
                    title="Link de ativação (usuário pendente)"
                  >
                    {activationLoadingId === membro.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Link2 className="w-4 h-4" />
                    )}
                  </button>
                )}
                {membro.status === 'VISITANTE' && (
                  <button
                    type="button"
                    onClick={() => setPromotingMembro(membro)}
                    className="p-2 border border-emerald-200 hover:border-emerald-300 rounded-xl text-emerald-700 bg-emerald-50 transition-all hover:bg-emerald-100 flex items-center justify-center"
                    title="Promover a Membro"
                  >
                    <UserCheck className="w-4 h-4" />
                  </button>
                )}
                {(canMemberCardIndividual || isAdmin) && (
                  <button
                    onClick={() => {
                      if (!canMemberCardIndividual) {
                        setUpgradeGateState({ feature: 'memberCardIndividual' });
                        return;
                      }
                      setCarteirinhaMembro(membro);
                    }}
                    className="p-2 border border-gray-200 hover:border-accent-soft-border rounded-xl text-accent-ink bg-white transition-all hover:bg-accent-soft flex items-center justify-center"
                    title={
                      canMemberCardIndividual
                        ? 'Carteirinha Digital'
                        : 'Carteirinha Digital (Disponível no plano Essencial)'
                    }
                  >
                    {canMemberCardIndividual ? (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
                      </svg>
                    ) : (
                      <Lock className="w-4 h-4 text-slate-400" />
                    )}
                  </button>
                )}
                <button
                  onClick={() => {
                    setEditingMembro(membro);
                    setIsModalOpen(true);
                  }}
                  className="p-2 border border-gray-200 hover:border-blue-200 rounded-xl text-blue-600 bg-white transition-all hover:bg-blue-50 flex items-center justify-center"
                  title={t('editTooltip')}
                >
                  <svg className="w-4 h-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                </button>
                <button
                  onClick={() => handleDelete(membro)}
                  className="p-2 border border-red-100 hover:bg-red-50 rounded-xl text-red-500 transition-all flex items-center justify-center"
                  title={t('deleteTooltip')}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </>
            }
          />
        )}
      />
        </>
      )}

      {/* Bulk Action Banner */}
      {selectedIds.length > 0 && (
        <div className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-4xl rounded-2xl border border-gray-200 bg-white p-4 shadow-2xl animate-in slide-in-from-bottom-6 duration-300 sm:bottom-6 sm:px-5 sm:py-4">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex-shrink-0 text-sm font-medium text-gray-700">
                <span className="mr-2 rounded-lg bg-brand px-2.5 py-1 text-xs font-bold text-brand-foreground">
                  {selectedIds.length}
                </span>
                {t('bulk.selected', { count: selectedIds.length })}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openBulkDeleteConfirm}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 hover:border-rose-300 transition-all shadow-2xs"
                  title="Excluir membros selecionados"
                >
                  <svg className="h-4 w-4 text-rose-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  <span>Excluir ({selectedIds.length})</span>
                </button>

                <button
                  onClick={() => setSelectedIds([])}
                  className="p-1 text-gray-400 transition-colors hover:text-gray-700"
                  title={t('bulk.cancelSelection')}
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <select
                value={bulkAction}
                onChange={(e) => setBulkAction(e.target.value as 'ADD' | 'REMOVE')}
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 focus:outline-none sm:w-40"
              >
                <option value="ADD">{t('bulk.addTag')}</option>
                <option value="REMOVE">{t('bulk.removeTag')}</option>
              </select>

              <div className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-gray-50 p-3">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                  {t('bulk.selectTag')}
                </div>
                <div className="max-h-36 overflow-y-auto">
                  <div className="flex flex-wrap gap-2">
                    {tagsList.map((tag) => {
                      const active = selectedBulkTags.includes(tag.id);
                      const activeTextColor = getReadableTextColor(tag.cor);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() => {
                            setSelectedBulkTags((prev) =>
                              prev.includes(tag.id) ? prev.filter((id) => id !== tag.id) : [...prev, tag.id]
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all ${
                            active ? 'ring-2 ring-offset-1 ring-accent-ring/40' : 'opacity-90'
                          }`}
                          style={{
                            backgroundColor: active ? tag.cor : 'transparent',
                            color: active ? activeTextColor : tag.cor,
                            borderColor: active ? tag.cor : `${tag.cor}99`,
                          }}
                        >
                          {active && (
                            <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                          {tag.nome}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                onClick={handleBulkApply}
                disabled={selectedBulkTags.length === 0}
                className="w-full rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground transition-all hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {t('bulk.apply')}
              </button>

              {(canMemberCardBatchA4 || isAdmin) && (
                <button
                  type="button"
                  onClick={() => {
                    if (!canMemberCardBatchA4) {
                      setUpgradeGateState({ feature: 'memberCardBatchA4' });
                      return;
                    }
                    handleEmitirCarteirinhas(selectedIds);
                  }}
                  disabled={batchLoading}
                  className="w-full rounded-xl border border-accent-soft-border bg-accent-soft px-4 py-2 text-sm font-semibold text-accent-ink transition-all hover:bg-accent-soft-hover disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto flex items-center justify-center gap-1.5 shrink-0"
                >
                  {canMemberCardBatchA4 ? (
                    <svg className="w-4 h-4 text-accent-ink" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                    </svg>
                  ) : (
                    <Lock className="w-4 h-4 text-slate-500" />
                  )}
                  {batchLoading ? 'Solicitando...' : `Emitir Carteirinhas (${selectedIds.length})`}
                </button>
              )}

              <button
                type="button"
                onClick={openBulkDeleteConfirm}
                className="w-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 transition-all hover:bg-rose-100 sm:w-auto flex items-center justify-center gap-1.5 shrink-0"
              >
                <svg className="w-4 h-4 text-rose-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                Excluir ({selectedIds.length})
              </button>
            </div>
          </div>
        </div>
      )}

      <MembroModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingMembro(null);
        }}
        onSave={handleSaveMembro}
        onUploadPhoto={async (id, file) => {
          const updated = await uploadMembroFoto(id, file);
          setEditingMembro(updated);
          syncAuthenticatedMemberPhoto(id, updated);
          return updated;
        }}
        onRemovePhoto={async (id) => {
          const updated = await removeMembroFoto(id);
          setEditingMembro(updated);
          syncAuthenticatedMemberPhoto(id, updated);
          return updated;
        }}
        onPromote={(member) => {
          setIsModalOpen(false);
          setEditingMembro(null);
          setPromotingMembro(member);
        }}
        onGenerateActivationLink={(member) => {
          setIsModalOpen(false);
          setEditingMembro(null);
          void handleGenerateActivationLink(member);
        }}
        membro={editingMembro}
      />

      <PromoteVisitanteModal
        isOpen={Boolean(promotingMembro)}
        membro={promotingMembro}
        onClose={() => setPromotingMembro(null)}
        onPromote={handlePromoteVisitante}
      />

      <CreateMembroUserModal
        isOpen={Boolean(creatingUserMembro)}
        onClose={() => setCreatingUserMembro(null)}
        membro={creatingUserMembro}
        onSubmit={createUserForMember}
        onSuccess={(res) => {
          setCreatingUserMembro(null);
          setWelcomeModal({
            isOpen: true,
            membro: res.membro,
            user: res.user,
            activationLink: res.activationLink,
            title: 'Usuário Criado!',
            badgeTitle: `${res.membro.nome} agora possui acesso pendente!`,
            description:
              'Usuário criado e vinculado ao membro. Envie o link de ativação abaixo para definir a senha.',
          });
        }}
      />

      {welcomeModal.membro && (
        <WelcomeActivationModal
          isOpen={welcomeModal.isOpen}
          onClose={() =>
            setWelcomeModal({ isOpen: false, membro: null, user: null, activationLink: null })
          }
          membro={welcomeModal.membro}
          user={welcomeModal.user}
          activationLink={welcomeModal.activationLink}
          tenantName={user?.tenant?.nome}
          title={welcomeModal.title}
          badgeTitle={welcomeModal.badgeTitle}
          description={
            welcomeModal.description ?? 'Visitante promovido a Membro Ativo com sucesso.'
          }
        />
      )}

      {recoveryMembro?.user && (
        <PasswordRecoveryModal
          isOpen={Boolean(recoveryMembro)}
          onClose={() => setRecoveryMembro(null)}
          userId={recoveryMembro.user.id}
          nome={recoveryMembro.nome}
          email={recoveryMembro.user.email}
          whatsapp={recoveryMembro.whatsapp}
        />
      )}

      <ConfirmDialog
        isOpen={!!pendingDeleteMembro}
        title={t('deleteTooltip')}
        description={
          pendingDeleteMembro ? (
            <div className="space-y-3">
              <p>{t('deleteConfirm', { name: pendingDeleteMembro.nome })}</p>
              {pendingDeleteMembro.user &&
                (pendingDeleteMembro.user.role === 'BASIC' ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-950 space-y-2">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={deleteDisableUser}
                        onChange={(e) => setDeleteDisableUser(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-accent-ring text-accent-ink focus:ring-accent-ring"
                      />
                      <span>
                        <strong className="block">
                          Desativar / limpar usuário de acesso vinculado ({pendingDeleteMembro.user.email})
                        </strong>
                        <span className="text-amber-800 block mt-0.5 leading-relaxed">
                          {pendingDeleteMembro.user.status === 'PENDING'
                            ? 'Como este acesso nunca foi ativado, o convite pendente será removido liberando e-mail e telefone para novo uso.'
                            : 'O usuário será desativado e desvinculado mantendo o histórico de auditoria.'}
                        </span>
                      </span>
                    </label>
                    <p className="text-[11px] text-amber-800 border-t border-amber-200/70 pt-1.5">
                      Dica: se a pessoa apenas saiu da igreja, prefira editar o status para{' '}
                      <strong>Inativo</strong> ou <strong>Transferido</strong> em vez de excluir.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3 text-xs text-blue-950">
                    Este cadastro está ligado à conta administrativa (
                    <strong>{pendingDeleteMembro.user.role}</strong> · {pendingDeleteMembro.user.email}
                    ). Somente o cadastro de membro será removido; a conta administrativa
                    permanecerá ativa.
                  </div>
                ))}
            </div>
          ) : (
            ''
          )
        }
        confirmLabel={t('deleteTooltip')}
        loading={confirmLoading}
        onConfirm={confirmDeleteMembro}
        onCancel={() => setPendingDeleteMembro(null)}
      />

      {recoveryMembro?.user && (
        <PasswordRecoveryModal
          isOpen={Boolean(recoveryMembro)}
          onClose={() => setRecoveryMembro(null)}
          userId={recoveryMembro.user.id}
          nome={recoveryMembro.nome}
          email={recoveryMembro.user.email}
          whatsapp={recoveryMembro.whatsapp}
        />
      )}

      <ConfirmDialog
        isOpen={isBulkDeleteConfirmOpen}
        title="Excluir Membros Selecionados"
        description={(() => {
          const selectedWithUsers = membros.filter(
            (m) => selectedIds.includes(m.id) && Boolean(m.user),
          );
          const basicUsersCount = selectedWithUsers.filter(
            (m) => m.user?.role === 'BASIC',
          ).length;
          const adminUsersCount = selectedWithUsers.length - basicUsersCount;

          return (
            <div className="space-y-3">
              <p>
                {`Tem certeza que deseja excluir os ${selectedIds.length} membros selecionados? Esta ação desvinculará esses membros de escalas e ministérios.`}
              </p>
              {basicUsersCount > 0 && (
                <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bulkDeleteDisableUsers}
                    onChange={(e) => setBulkDeleteDisableUsers(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-accent-ring text-accent-ink focus:ring-accent-ring"
                  />
                  <span>
                    <strong className="block">
                      Desativar / limpar usuários de acesso vinculados ({basicUsersCount} membro(s)
                      com acesso)
                    </strong>
                    <span className="text-amber-800 block mt-0.5 leading-relaxed">
                      Contas pendentes sem histórico serão removidas e contas já ativadas serão
                      desativadas e desvinculadas com segurança.
                    </span>
                  </span>
                </label>
              )}
              {adminUsersCount > 0 && (
                <p className="rounded-xl border border-blue-200 bg-blue-50/80 p-3 text-xs text-blue-950">
                  {adminUsersCount} membro(s) selecionado(s) possui(em) conta administrativa
                  (ADMIN/STAFF) e permanecerá(ão) com acesso ativo ao sistema.
                </p>
              )}
            </div>
          );
        })()}
        confirmLabel={`Excluir (${selectedIds.length}) Membros`}
        loading={bulkDeleteLoading}
        onConfirm={handleBulkDeleteConfirm}
        onCancel={() => setIsBulkDeleteConfirmOpen(false)}
      />

      <CarteirinhaModal
        isOpen={Boolean(carteirinhaMembro)}
        onClose={() => setCarteirinhaMembro(null)}
        membro={carteirinhaMembro}
        churchName={user?.tenant?.nome}
        churchLogoUrl={user?.tenant?.logoUrl}
        presidenteNome={user?.tenant?.presidenteNome}
      />

      <PlanUpgradeGate
        variant="modal"
        open={Boolean(upgradeGateState)}
        onClose={() => setUpgradeGateState(null)}
        feature={upgradeGateState?.feature}
        limit={upgradeGateState?.limit}
        currentCount={upgradeGateState?.currentCount}
        maxCount={upgradeGateState?.maxCount}
        requiredPlan={upgradeGateState?.requiredPlan}
        currentPlan={user?.tenant?.plano}
        tenantName={user?.tenant?.nome}
      />
    </div>
  );
}

export default function MembrosPage() {
  return (
    <Suspense fallback={null}>
      <MembrosPageContent />
    </Suspense>
  );
}
