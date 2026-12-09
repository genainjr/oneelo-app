'use client';

import { useCallback, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CheckCircle2,
  Download,
  HeartHandshake,
  Loader2,
  QrCode,
  Search,
  Ticket,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ModalError, ModalShell } from '@/components/app/modal-shell';
import { EventoQrScannerModal } from '@/components/app/evento-qr-scanner-modal';
import { EventoTicketModal } from '@/components/app/evento-ticket-modal';
import { useAuthUser } from '@/contexts/auth-user-context';
import { useEventoInscricoes } from '@/hooks/use-eventos';
import { downloadCsv } from '@/lib/csv';
import { HttpError } from '@/lib/api';
import { includesNormalizedText } from '@/lib/utils';
import type { EventoInscricao, EventoMembroDisponivelOption } from '@/types';

interface EventoInscricoesModalProps {
  open: boolean;
  onClose: () => void;
  eventoId: string | null;
  eventoTitulo: string;
  onChanged?: () => void;
}

export function EventoInscricoesModal({
  open,
  onClose,
  eventoId,
  eventoTitulo,
  onChanged,
}: EventoInscricoesModalProps) {
  const t = useTranslations('eventRegistrations');
  const { user: currentUser } = useAuthUser();
  const {
    data,
    loading,
    error,
    filters,
    setFilters,
    realizarCheckin,
    converterVisitante,
    listarMembrosDisponiveis,
    inscreverMembroAssistido,
  } = useEventoInscricoes(open ? eventoId : null);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [assistOpen, setAssistOpen] = useState(false);
  const [assistSearch, setAssistSearch] = useState('');
  const [assistMembers, setAssistMembers] = useState<EventoMembroDisponivelOption[]>([]);
  const [assistLoading, setAssistLoading] = useState(false);
  const [assistSubmittingId, setAssistSubmittingId] = useState<string | null>(null);
  const [lastAssistedInscricao, setLastAssistedInscricao] = useState<EventoInscricao | null>(null);
  const [ticketPreviewInscricao, setTicketPreviewInscricao] = useState<EventoInscricao | null>(null);

  const handleClose = useCallback(() => {
    setAssistOpen(false);
    setAssistSearch('');
    setAssistMembers([]);
    setActionFeedback(null);
    setActionError(null);
    setLastAssistedInscricao(null);
    setTicketPreviewInscricao(null);
    onClose();
  }, [onClose]);

  const loadAvailableMembers = useCallback(async () => {
    setAssistLoading(true);
    setActionError(null);
    try {
      const list = await listarMembrosDisponiveis();
      setAssistMembers(Array.isArray(list) ? list : []);
    } catch (err) {
      setActionError(
        err instanceof HttpError ? err.message : t('assistLoadError'),
      );
    } finally {
      setAssistLoading(false);
    }
  }, [listarMembrosDisponiveis, t]);

  const filteredAssistMembers = useMemo(() => {
    if (!assistSearch.trim()) return assistMembers;
    return assistMembers.filter(
      (m) =>
        includesNormalizedText(m.nome, assistSearch) ||
        includesNormalizedText(m.nomeExibicao, assistSearch),
    );
  }, [assistMembers, assistSearch]);

  if (!open) return null;

  const isEventCancelled = data?.evento.status === 'CANCELADO';
  const isEventScheduled = data?.evento.status === 'AGENDADO';
  const isCapacityFull = data?.resumo.vagasRestantes === 0;

  async function handleToggleAssistPanel() {
    if (assistOpen) {
      setAssistOpen(false);
      return;
    }
    setAssistOpen(true);
    setAssistSearch('');
    await loadAvailableMembers();
  }

  async function handleAssistRegister(membro: EventoMembroDisponivelOption) {
    setAssistSubmittingId(membro.id);
    setActionError(null);
    setActionFeedback(null);
    setLastAssistedInscricao(null);
    try {
      const res = await inscreverMembroAssistido(membro.id);
      setAssistMembers((prev) => prev.filter((item) => item.id !== membro.id));
      setLastAssistedInscricao(res.inscricao);
      setActionFeedback(
        t('assistSuccess', {
          name: res.inscricao.nome,
          code: res.inscricao.codigoConfirmacao,
        }),
      );
      onChanged?.();
    } catch (err) {
      setActionError(
        err instanceof HttpError ? err.message : t('assistError'),
      );
    } finally {
      setAssistSubmittingId(null);
    }
  }

  async function handleQuickCheckin(inscricaoId: string) {
    setBusyId(inscricaoId);
    setActionError(null);
    setActionFeedback(null);
    try {
      const res = await realizarCheckin({ inscricaoId });
      setActionFeedback(res.message);
      onChanged?.();
    } catch (err) {
      setActionError(
        err instanceof HttpError ? err.message : 'Falha ao realizar check-in.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleConvertVisitor(inscricaoId: string) {
    setBusyId(inscricaoId);
    setActionError(null);
    setActionFeedback(null);
    try {
      const res = await converterVisitante(inscricaoId);
      setActionFeedback(
        res.createdNewVisitor
          ? 'Participante cadastrado como visitante com sucesso.'
          : 'Participante vinculado a um cadastro existente.',
      );
      onChanged?.();
    } catch (err) {
      setActionError(
        err instanceof HttpError
          ? err.message
          : 'Falha ao converter participante em visitante.',
      );
    } finally {
      setBusyId(null);
    }
  }

  function handleExportCsv() {
    if (!data) return;
    const headers = [
      'Código',
      'Nome',
      'Origem',
      'Status',
      'WhatsApp',
      'E-mail',
      'Quer contato pastoral',
      'Check-in em',
    ];
    const rows = data.inscricoes.map((item) => [
      item.codigoConfirmacao,
      item.nome,
      item.origem,
      item.status,
      item.whatsapp ?? '',
      item.email ?? '',
      item.desejaContatoPastoral ? 'Sim' : 'Não',
      item.checkedInAt ? new Date(item.checkedInAt).toLocaleString('pt-BR') : '',
    ]);
    downloadCsv(`inscricoes-${eventoId}.csv`, headers, rows);
  }

  return (
    <>
      <ModalShell
        isOpen={open}
        onClose={handleClose}
        title={t('manageRegistrations')}
        description={data?.evento.titulo || eventoTitulo}
        size="xl"
        bodyClassName="p-4 sm:p-6"
        footer={
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Fechar
          </button>
        }
      >
        <div className="space-y-4">
          <ModalError message={error || actionError} className="mx-0 mt-0" />

          {actionFeedback ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              <span>{actionFeedback}</span>
              {lastAssistedInscricao &&
              data?.canManagePastoralConversion &&
              lastAssistedInscricao.ticketToken ? (
                <button
                  type="button"
                  onClick={() => setTicketPreviewInscricao(lastAssistedInscricao)}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <Ticket className="h-3.5 w-3.5" />
                  {t('assistViewTicket')}
                </button>
              ) : null}
            </div>
          ) : null}

          {data?.contactsMasked ? (
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
              Por privacidade (LGPD), telefone e e-mail dos inscritos são exibidos parcialmente para a equipe de recepção.
            </div>
          ) : null}

          {data ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium leading-tight text-slate-500">
                    {t('statsConfirmed')}
                  </span>
                  <span className="rounded-lg bg-blue-50 p-1.5 text-blue-600 shrink-0">
                    <Users className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-slate-900">
                  {data.resumo.totalConfirmadas}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium leading-tight text-slate-500">
                    {t('statsRemaining')}
                  </span>
                  <span className="rounded-lg bg-accent-soft p-1.5 text-accent-ink shrink-0">
                    <QrCode className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-slate-900">
                  {data.resumo.vagasRestantes !== null
                    ? data.resumo.vagasRestantes
                    : '∞'}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium leading-tight text-slate-500">
                    {t('statsPresent')}
                  </span>
                  <span className="rounded-lg bg-emerald-50 p-1.5 text-emerald-600 shrink-0">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-slate-900">
                  {data.resumo.totalPresentes}
                </p>
              </div>

              {data.canManagePastoralConversion ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium leading-tight text-slate-500">
                      {t('statsPastoral')}
                    </span>
                    <span className="rounded-lg bg-amber-50 p-1.5 text-amber-600 shrink-0">
                      <HeartHandshake className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <p className="mt-1.5 text-xl font-bold tabular-nums text-slate-900">
                    {data.resumo.interessadosContato ?? 0}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-1 sm:flex-wrap sm:items-center">
              <div className="relative w-full sm:min-w-[200px] sm:flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={filters.search ?? ''}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, search: e.target.value }))
                  }
                  placeholder={t('filterSearchPlaceholder')}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 focus:border-brand focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                <select
                  value={filters.origem ?? ''}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      origem: e.target.value as '' | 'MEMBRO' | 'PUBLICO',
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 sm:w-auto"
                >
                  <option value="">Todas origens</option>
                  <option value="MEMBRO">{t('originMember')}</option>
                  <option value="PUBLICO">{t('originPublic')}</option>
                </select>
                <select
                  value={filters.status ?? ''}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      status: e.target.value as
                        | ''
                        | 'CONFIRMADA'
                        | 'PRESENTE'
                        | 'CANCELADA',
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 sm:w-auto"
                >
                  <option value="">Todos status</option>
                  <option value="CONFIRMADA">Confirmada</option>
                  <option value="PRESENTE">Presente</option>
                  <option value="CANCELADA">Cancelada</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {data?.canAssistRegister && isEventScheduled ? (
                <button
                  type="button"
                  onClick={() => void handleToggleAssistPanel()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-accent-soft-border bg-accent-soft px-3 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-soft-hover sm:flex-initial"
                >
                  <UserPlus className="h-4 w-4 shrink-0" />
                  {t('assistButton')}
                </button>
              ) : null}
              <button
                type="button"
                disabled={isEventCancelled}
                onClick={() => setScannerOpen(true)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-brand-foreground shadow-sm hover:bg-brand-hover disabled:opacity-50 sm:flex-initial"
              >
                <QrCode className="h-4 w-4 shrink-0" />
                Check-in QR
              </button>
              {data?.canExport ? (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:flex-initial"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  {t('exportCsv')}
                </button>
              ) : null}
            </div>
          </div>

          {assistOpen && data?.canAssistRegister ? (
            <div className="space-y-3 rounded-xl border border-accent-soft-border bg-accent-soft/30 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                    {t('assistPanelTitle')}
                  </h4>
                  <p className="text-xs text-slate-500">
                    {isCapacityFull ? t('spotsFull') : t('assistPanelHint')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAssistOpen(false)}
                  aria-label="Fechar busca de membros"
                  className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={assistSearch}
                  onChange={(e) => setAssistSearch(e.target.value)}
                  placeholder={t('assistSearchPlaceholder')}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-8 text-sm text-slate-800 focus:border-brand focus:outline-none"
                />
                {assistSearch ? (
                  <button
                    type="button"
                    onClick={() => setAssistSearch('')}
                    aria-label="Limpar busca de membro"
                    className="absolute right-2.5 top-2.5 rounded text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>

              <div className="max-h-52 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                {assistLoading ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{t('assistLoadingMembers')}</span>
                  </div>
                ) : filteredAssistMembers.length === 0 ? (
                  <p className="px-3 py-5 text-center text-xs text-slate-500">
                    {t('assistEmptyMembers')}
                  </p>
                ) : (
                  filteredAssistMembers.map((membro) => (
                    <div
                      key={membro.id}
                      className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-slate-50/80"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-slate-800">
                            {membro.nome}
                          </span>
                          {membro.nomeExibicao && membro.nomeExibicao !== membro.nome ? (
                            <span className="text-xs text-slate-400">
                              ({membro.nomeExibicao})
                            </span>
                          ) : null}
                          {!membro.temUsuario ? (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                              {t('assistNoLoginBadge')}
                            </span>
                          ) : null}
                        </div>
                        {(membro.whatsapp || membro.email) ? (
                          <p className="truncate text-xs text-slate-500">
                            {[membro.whatsapp, membro.email].filter(Boolean).join(' · ')}
                          </p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        disabled={isCapacityFull || assistSubmittingId !== null}
                        onClick={() => void handleAssistRegister(membro)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-brand-foreground shadow-xs hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {assistSubmittingId === membro.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <UserPlus className="h-3.5 w-3.5" />
                        )}
                        {t('assistConfirmOneClick')}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Carregando inscritos...
            </div>
          ) : !data || data.inscricoes.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-10 text-center">
              <Users className="mb-2 h-8 w-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-700">
                Nenhuma inscrição encontrada
              </p>
            </div>
          ) : (
            <div className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
              {data.inscricoes.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 p-3.5 hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-600">
                        {item.codigoConfirmacao}
                      </span>
                      <span className="break-words font-semibold text-slate-900">
                        {item.nome}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          item.origem === 'MEMBRO'
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        {item.origem === 'MEMBRO'
                          ? t('originMember')
                          : t('originPublic')}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          item.status === 'PRESENTE'
                            ? 'bg-emerald-50 text-emerald-700'
                            : item.status === 'CANCELADA'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {item.status === 'PRESENTE'
                          ? t('presentBadge')
                          : item.status === 'CANCELADA'
                            ? t('cancelledBadge')
                            : t('confirmedBadge')}
                      </span>
                      {data.canManagePastoralConversion &&
                      item.desejaContatoPastoral ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          <HeartHandshake className="h-3 w-3" />
                          {t('statsPastoral')}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-slate-500">
                      {item.whatsapp ? <span className="break-all">WhatsApp: {item.whatsapp}</span> : null}
                      {item.email ? <span className="break-all">E-mail: {item.email}</span> : null}
                      {item.checkedInAt ? (
                        <span>
                          Check-in:{' '}
                          {new Date(item.checkedInAt).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {data.canManagePastoralConversion &&
                    item.status !== 'CANCELADA' &&
                    item.ticketToken ? (
                      <button
                        type="button"
                        onClick={() => setTicketPreviewInscricao(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        title={t('assistViewTicket')}
                      >
                        <Ticket className="h-3.5 w-3.5" />
                        QR
                      </button>
                    ) : null}

                    {item.status === 'CONFIRMADA' && !isEventCancelled ? (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleQuickCheckin(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Marcar presença
                      </button>
                    ) : null}

                    {data.canManagePastoralConversion &&
                    item.origem === 'PUBLICO' &&
                    !item.membroId ? (
                      item.visitanteMembroId ? (
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-600">
                          {t('convertedVisitorBadge')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleConvertVisitor(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          {t('convertVisitorAction')}
                        </button>
                      )
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </ModalShell>

      <EventoQrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        eventoTitulo={data?.evento.titulo || eventoTitulo}
        onCheckin={async (payload) => {
          const res = await realizarCheckin(payload);
          onChanged?.();
          return res;
        }}
      />

      {data?.evento && ticketPreviewInscricao?.ticketToken ? (
        <EventoTicketModal
          open={Boolean(ticketPreviewInscricao)}
          onClose={() => setTicketPreviewInscricao(null)}
          organizationName={currentUser?.tenant?.nome || 'One Elo'}
          organizationLogoUrl={currentUser?.tenant?.logoUrl}
          tenantSlug={currentUser?.tenant?.slug}
          evento={data.evento}
          inscricao={{
            id: ticketPreviewInscricao.id,
            codigoConfirmacao: ticketPreviewInscricao.codigoConfirmacao,
            ticketToken: ticketPreviewInscricao.ticketToken,
            nome: ticketPreviewInscricao.nome,
            origem: ticketPreviewInscricao.origem,
            status: ticketPreviewInscricao.status,
            checkedInAt: ticketPreviewInscricao.checkedInAt,
          }}
        />
      ) : null}
    </>
  );
}
