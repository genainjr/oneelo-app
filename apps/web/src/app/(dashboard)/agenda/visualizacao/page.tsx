'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CalendarDays,
  CircleDashed,
  Clock3,
  ListChecks,
  LoaderCircle,
  MapPin,
  QrCode,
  Share2,
  Ticket,
  TriangleAlert,
  Users,
} from 'lucide-react';
import { EventoTicketModal } from '@/components/app/evento-ticket-modal';
import { EventoInscricoesModal } from '@/components/app/evento-inscricoes-modal';
import { EventoQrScannerModal } from '@/components/app/evento-qr-scanner-modal';
import { endOfWeek, startOfWeek } from 'date-fns';
import { useEventos } from '@/hooks/use-eventos';
import { useMinisterios } from '@/hooks/use-ministerios';
import { useFilterState } from '@/hooks/use-filter-state';
import { useDocumentShare } from '@/hooks/use-document-share';
import { buildWeeklyExportOptionsForEventos } from '@/lib/export-calendar-weeks';
import { PageHeader } from '@/components/app/page-header';
import { StatCard } from '@/components/app/stat-card';
import { FilterShell, FilterActions } from '@/components/app/filter-shell';
import { FilterInput, FilterSelect } from '@/components/app/filter-field';
import { EmptyState } from '@/components/app/empty-state';
import { EntityCard } from '@/components/app/entity-card';
import { PrintDocumentHeader, PrintScheduleFooter } from '@/components/app/print-layout';
import {
  ExportShareDialog,
  ExportSharePreparedBanner,
  ExportShareErrorBanner,
} from '@/components/app/export-share-dialog';
import { AddToCalendarButton, CalendarDeepLinkModal } from '@/components/app/add-to-calendar-button';
import { useAuthUser } from '@/contexts/auth-user-context';
import { api } from '@/lib/api';
import { mapEventoToCalendarEvent, type CalendarEventParams } from '@/lib/calendar-url-builder';
import { formatDate, STATUS_EVENTO_LABEL } from '@/lib/utils';
import type { AuthUser, Evento, EventoTipo, StatusEvento } from '@/types';

const STATUS_OPTIONS: Array<{ value: '' | StatusEvento; labelKey: string }> = [
  { value: '', labelKey: 'filter.allStatuses' },
  { value: 'AGENDADO', labelKey: 'status.AGENDADO' },
  { value: 'REALIZADO', labelKey: 'status.REALIZADO' },
  { value: 'CANCELADO', labelKey: 'status.CANCELADO' },
];

const STATUS_VIEW_COLOR: Record<StatusEvento, string> = {
  AGENDADO: 'bg-blue-50 text-blue-700 border-blue-150',
  REALIZADO: 'bg-emerald-50 text-emerald-700 border-emerald-150',
  CANCELADO: 'bg-rose-50 text-rose-700 border-rose-150',
};

const PRINT_EVENTS_PER_PAGE = 28;
const WEEKDAY_LABELS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

function getWeekdayLabel(dateValue: string) {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '-';
  return WEEKDAY_LABELS[date.getDay()] ?? '-';
}

function toDateInputValue(date: Date) {
  const tzOffset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - tzOffset).toISOString().slice(0, 10);
}

export default function AgendaVisualizacaoPage() {
  const t = useTranslations('agenda');
  const [tenantName, setTenantName] = useState('OneElo');
  const [tenantLogoUrl, setTenantLogoUrl] = useState<string | null>(null);
  const [printedAt, setPrintedAt] = useState(() => new Date());

  const weekStart = useMemo(() => startOfWeek(new Date(), { weekStartsOn: 1 }), []);
  const weekEnd = useMemo(() => endOfWeek(new Date(), { weekStartsOn: 1 }), []);
  const initialFilter = useMemo(
    () => ({
      status: '',
      tipo: '',
      ministerioId: '',
      dataInicio: toDateInputValue(weekStart),
      dataFim: toDateInputValue(weekEnd),
    }),
    [weekStart, weekEnd],
  );

  const emptyFilter = useMemo(
    () => ({
      status: '',
      tipo: '',
      ministerioId: '',
      dataInicio: '',
      dataFim: '',
    }),
    [],
  );

  const { eventos, loading, error, filter, applyFilter, refetch, confirmarPresenca, cancelarMinhaInscricao } = useEventos(initialFilter);
  const { ministerios } = useMinisterios();
  const { user } = useAuthUser();
  const tReg = useTranslations('eventRegistrations');
  const [ticketModalEvento, setTicketModalEvento] = useState<Evento | null>(null);
  const [inscricoesModalEvento, setInscricoesModalEvento] = useState<Evento | null>(null);
  const [scannerModalEvento, setScannerModalEvento] = useState<Evento | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [registrationFeedback, setRegistrationFeedback] = useState<string | null>(null);
  const [renderNowTs] = useState(() => Date.now());
  const [highlightedEventoId, setHighlightedEventoId] = useState<string | null>(null);
  const handledEventoIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const targetId = params.get('eventoId');
    if (!targetId || handledEventoIdRef.current === targetId) return;

    handledEventoIdRef.current = targetId;
    params.delete('eventoId');
    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
    window.history.replaceState({}, '', nextUrl);

    setHighlightedEventoId(targetId);
    applyFilter(emptyFilter);
  }, [applyFilter, emptyFilter]);

  useEffect(() => {
    if (!highlightedEventoId || loading) return;
    const el = document.getElementById(`evento-${highlightedEventoId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedEventoId, loading, eventos]);

  useEffect(() => {
    if (user?.tenant?.nome) {
      setTenantName(user.tenant.nome);
    } else {
      setTenantName('OneElo');
    }
    setTenantLogoUrl(user?.tenant?.logoUrl ?? null);
  }, [user]);

  const {
    formState: filterState,
    setField: setFilterField,
    handleClear: handleClearFilters,
    handleSubmit: handleFilterSubmit,
  } = useFilterState({
    initialState: initialFilter,
    onApply: (filters) => {
      applyFilter({
        status: filters.status || undefined,
        tipo: filters.tipo || undefined,
        ministerioId: filters.ministerioId || undefined,
        dataInicio: filters.dataInicio || undefined,
        dataFim: filters.dataFim || undefined,
      });
    },
  });

  const ministeriosAtivos = useMemo(
    () => ministerios.filter((ministerio) => ministerio.ativo),
    [ministerios],
  );

  const sortedEventos = useMemo(() => {
    return [...eventos].sort((a, b) => new Date(a.dataInicio).getTime() - new Date(b.dataInicio).getTime());
  }, [eventos]);

  const weeklyOptions = useMemo(
    () => buildWeeklyExportOptionsForEventos(sortedEventos),
    [sortedEventos],
  );

  const defaultPdfFileName = useMemo(() => {
    if (filter.dataInicio && filter.dataFim) {
      if (filter.dataInicio === filter.dataFim) {
        return `agenda-eventos-${filter.dataInicio}.pdf`;
      }
      const startMatch = filter.dataInicio.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const endMatch = filter.dataFim.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (startMatch && endMatch && startMatch[1] === endMatch[1] && startMatch[2] === endMatch[2]) {
        const lastDay = new Date(Number(startMatch[1]), Number(startMatch[2]), 0).getDate();
        if (Number(startMatch[3]) === 1 && Number(endMatch[3]) === lastDay) {
          return `agenda-eventos-${startMatch[1]}-${startMatch[2]}.pdf`;
        }
      }
      return `agenda-eventos-${filter.dataInicio}-a-${filter.dataFim}.pdf`;
    }
    return 'agenda-eventos.pdf';
  }, [filter.dataInicio, filter.dataFim]);

  const {
    exporting,
    exportChoiceOpen,
    exportDialogStep,
    selectedPngWeek,
    exportError,
    preparedFiles,
    openExportDialog,
    closeExportDialog,
    setExportDialogStep,
    setSelectedPngWeek,
    handleChooseImageOption,
    handleExportPdf,
    handleExportImages,
    handleFallbackShare,
    downloadAllFiles,
    clearPreparedFiles,
  } = useDocumentShare({
    endpoint: '/api/eventos/exportacao',
    filter,
    tenantLogoUrl,
    weeklyOptions,
    documentTitle: 'Agenda de Eventos',
    defaultPdfFileName,
    pngFileNamePrefix: 'agenda',
    resetDependencies: [sortedEventos, filter],
  });

  const printEventPages = useMemo(() => {
    const pages: Evento[][] = [];
    for (let index = 0; index < sortedEventos.length; index += PRINT_EVENTS_PER_PAGE) {
      pages.push(sortedEventos.slice(index, index + PRINT_EVENTS_PER_PAGE));
    }
    return pages;
  }, [sortedEventos]);

  const stats = useMemo(() => {
    const total = sortedEventos.length;
    const agendados = sortedEventos.filter((evento) => evento.status === 'AGENDADO').length;
    const realizados = sortedEventos.filter((evento) => evento.status === 'REALIZADO').length;
    const cancelados = sortedEventos.filter((evento) => evento.status === 'CANCELADO').length;
    return { total, agendados, realizados, cancelados };
  }, [sortedEventos]);

  const agendadosParaCalendario = useMemo(
    () =>
      sortedEventos
        .filter((evento) => evento.status === 'AGENDADO')
        .map((evento) => mapEventoToCalendarEvent(evento)),
    [sortedEventos],
  );

  const [deepLinkCalendarEvent, setDeepLinkCalendarEvent] = useState<CalendarEventParams | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || loading) return;
    const params = new URLSearchParams(window.location.search);
    const addCalendarEventoId = params.get('addCalendarEvento');
    if (!addCalendarEventoId) return;

    params.delete('addCalendarEvento');
    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
    window.history.replaceState({}, '', nextUrl);

    const matched = sortedEventos.find((ev) => ev.id === addCalendarEventoId);
    if (matched) {
      if (matched.status === 'AGENDADO') {
        setDeepLinkCalendarEvent(mapEventoToCalendarEvent(matched));
      }
      return;
    }

    api
      .get<Evento>(`/api/eventos/${addCalendarEventoId}`)
      .then((fetched) => {
        if (fetched && fetched.status === 'AGENDADO') {
          setDeepLinkCalendarEvent(mapEventoToCalendarEvent(fetched));
        }
      })
      .catch(() => {});
  }, [loading, sortedEventos]);

  return (
    <div className="p-6">
      <div className="no-print space-y-6">
        <PageHeader
          title={t('pageTitle')}
          description={t('view.pageDescription')}
          action={(
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openExportDialog}
                disabled={loading || sortedEventos.length === 0 || exporting !== null}
                aria-haspopup="dialog"
                aria-expanded={exportChoiceOpen}
                aria-label="Compartilhar"
                title="Compartilhar"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-brand text-brand-foreground hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {exporting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
              </button>
            </div>
          )}
        />

        <ExportShareDialog
          isOpen={exportChoiceOpen}
          step={exportDialogStep}
          selectedWeek={selectedPngWeek}
          weeklyOptions={weeklyOptions}
          onClose={closeExportDialog}
          onStepChange={setExportDialogStep}
          onSelectWeek={setSelectedPngWeek}
          onExportPdf={handleExportPdf}
          onChooseImageOption={handleChooseImageOption}
          onExportImages={handleExportImages}
        />

        <ExportSharePreparedBanner
          preparedFiles={preparedFiles}
          onShare={handleFallbackShare}
          onDownload={downloadAllFiles}
          onClose={clearPreparedFiles}
        />

        <ExportShareErrorBanner error={exportError} />

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard title={t('view.stats.total')} value={stats.total} icon={<CalendarDays className="w-5 h-5" />} color="brand" />
          <StatCard title={t('view.stats.scheduled')} value={stats.agendados} icon={<CircleDashed className="w-5 h-5" />} color="blue" />
          <StatCard title={t('view.stats.completed')} value={stats.realizados} icon={<ListChecks className="w-5 h-5" />} color="emerald" />
          <StatCard title={t('view.stats.cancelled')} value={stats.cancelados} icon={<TriangleAlert className="w-5 h-5" />} color="rose" />
        </div>

        {error && (
          <div className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700 flex items-center justify-between gap-4">
            <span>{error}</span>
            <button type="button" onClick={() => refetch()} className="font-semibold underline underline-offset-2">
              {t('reload')}
            </button>
          </div>
        )}

        <FilterShell
          onSubmit={handleFilterSubmit}
          actions={
            <FilterActions
              clearLabel={t('filter.clear')}
              reloadLabel="Recarregar"
              onClear={() => handleClearFilters(emptyFilter)}
              onReload={refetch}
              loading={loading}
            />
          }
        >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 items-end">
          <FilterSelect
            label={t('filter.statusLabel')}
            value={filterState.status}
            onChange={(event) => setFilterField('status', event.target.value)}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value || 'all'} value={option.value}>
                {t(option.labelKey as any)}
              </option>
            ))}
          </FilterSelect>

          <FilterSelect
            label={t('filter.tipoLabel')}
            value={filterState.tipo}
            onChange={(event) => setFilterField('tipo', event.target.value)}
          >
            <option value="">{t('filter.allTypes')}</option>
            <option value="GERAL">{t('event.type.GERAL')}</option>
            <option value="MINISTERIO">{t('event.type.MINISTERIO')}</option>
            <option value="REUNIAO_INTERNA">{t('event.type.REUNIAO_INTERNA')}</option>
          </FilterSelect>

          <FilterSelect
            label={t('filter.ministryLabel')}
            value={filterState.ministerioId}
            onChange={(event) => setFilterField('ministerioId', event.target.value)}
          >
            <option value="">{t('filter.allMinisterios')}</option>
            {ministeriosAtivos.map((ministerio) => (
              <option key={ministerio.id} value={ministerio.id}>
                {ministerio.nome}
              </option>
            ))}
          </FilterSelect>

          <FilterInput
            label={t('filter.from')}
            type="date"
            value={filterState.dataInicio}
            onChange={(event) => setFilterField('dataInicio', event.target.value)}
          />

          <FilterInput
            label={t('filter.to')}
            type="date"
            value={filterState.dataFim}
            onChange={(event) => setFilterField('dataFim', event.target.value)}
          />
        </div>
        </FilterShell>

        {loading ? (
          <div className="space-y-3">
            <div className="h-28 rounded-2xl bg-gray-100 animate-pulse" />
            <div className="h-28 rounded-2xl bg-gray-100 animate-pulse" />
            <div className="h-28 rounded-2xl bg-gray-100 animate-pulse" />
          </div>
        ) : sortedEventos.length === 0 ? (
          <EmptyState
            title={t('view.emptyTitle')}
            description={t('view.emptyDescription')}
          />
        ) : (
          <div className="space-y-3">
            {sortedEventos.map((evento) => {
              const statusClass = STATUS_VIEW_COLOR[evento.status] || 'bg-gray-50 text-gray-700 border-gray-150';
              const statusLabel = STATUS_EVENTO_LABEL[evento.status] || evento.status;

              return (
                <div key={evento.id} id={`evento-${evento.id}`}>
                  <EntityCard
                    className={`flex flex-col gap-3 p-4 sm:p-5 ${
                      highlightedEventoId === evento.id ? 'ring-2 ring-brand ring-offset-2' : ''
                    }`}
                  >
                  <div className="min-w-0 space-y-2">
                    <h3 className="break-words text-base font-bold leading-6 tracking-tight text-gray-800 sm:text-lg">
                      {evento.titulo}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex shrink-0 rounded-lg border px-2.5 py-0.5 text-xs font-bold ${statusClass}`}>
                        {statusLabel}
                      </span>
                      <span className="inline-flex shrink-0 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-xs font-semibold text-gray-600">
                        {t(`event.type.${evento.tipo}` as any)}
                      </span>
                      {evento.aceitaInscricao && (
                        evento.vagasRestantes !== null && evento.vagasRestantes !== undefined ? (
                          <span
                            className={`inline-flex shrink-0 rounded-lg border px-2.5 py-0.5 text-xs font-semibold ${
                              evento.vagasRestantes === 0
                                ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {evento.vagasRestantes === 0
                              ? tReg('spotsFull')
                              : tReg('spotsRemaining', { count: evento.vagasRestantes })}
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
                            {tReg('openRegistrations')}
                          </span>
                        )
                      )}
                    </div>
                  </div>

                  {evento.descricao && (
                    <p className="max-w-3xl break-words text-sm leading-6 text-gray-500">{evento.descricao}</p>
                  )}

                  <div className="grid gap-2 text-xs font-medium text-gray-500 sm:grid-cols-2 lg:grid-cols-4">
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <Clock3 className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                      <span className="break-words">{t('event.start')}: {formatDate(evento.dataInicio, 'dd/MM/yyyy HH:mm')}</span>
                    </span>
                    {evento.dataFim && (
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <Clock3 className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                        <span className="break-words">{t('event.end')}: {formatDate(evento.dataFim, 'dd/MM/yyyy HH:mm')}</span>
                      </span>
                    )}
                    {evento.local && (
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                        <span className="break-words">{evento.local}</span>
                      </span>
                    )}
                    {evento.ministerios?.length ? (
                      <span className="inline-flex min-w-0 items-start gap-1.5 sm:col-span-2 lg:col-span-1">
                        <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
                        <span className="min-w-0 break-words">
                          {t('event.ministerios')}: {evento.ministerios.map((item) => item.ministerio?.nome).filter(Boolean).join(', ')}
                        </span>
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-start gap-2 border-t border-gray-100 pt-3">
                    {evento.aceitaInscricao && evento.canManageInscricoes && (
                      <button
                        type="button"
                        onClick={() => setInscricoesModalEvento(evento)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-accent-soft-border bg-accent-soft px-3 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-soft-hover"
                      >
                        <Users className="h-3.5 w-3.5 shrink-0" />
                        {tReg('manageRegistrations')}
                      </button>
                    )}

                    {evento.aceitaInscricao && evento.exigirCheckin && evento.canManageInscricoes && evento.status === 'AGENDADO' && (
                      <button
                        type="button"
                        onClick={() => setScannerModalEvento(evento)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-brand-foreground shadow-xs hover:bg-brand-hover"
                        title="Abrir leitor de QR Code para check-in na portaria"
                      >
                        <QrCode className="h-3.5 w-3.5 shrink-0" />
                        Check-in QR
                      </button>
                    )}

                    {evento.aceitaInscricao && evento.status === 'AGENDADO' && (
                      evento.minhaInscricao ? (
                        <button
                          type="button"
                          onClick={() => setTicketModalEvento(evento)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
                        >
                          <QrCode className="h-3.5 w-3.5 shrink-0" />
                          {tReg('viewTicket')} ({evento.minhaInscricao.codigoConfirmacao})
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={
                            confirmingId === evento.id ||
                            evento.vagasRestantes === 0 ||
                            Boolean(
                              evento.inscricoesEncerramEm &&
                                new Date(evento.inscricoesEncerramEm).getTime() < renderNowTs,
                            )
                          }
                          onClick={async () => {
                            setConfirmingId(evento.id);
                            setRegistrationFeedback(null);
                            try {
                              await confirmarPresenca(evento.id);
                              setRegistrationFeedback('Presença confirmada!');
                            } catch (err) {
                              setRegistrationFeedback(
                                err instanceof Error ? err.message : 'Não foi possível confirmar presença.',
                              );
                            } finally {
                              setConfirmingId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-brand-foreground shadow-sm hover:bg-brand-hover disabled:opacity-50"
                        >
                          <Ticket className="h-3.5 w-3.5 shrink-0" />
                          {confirmingId === evento.id ? 'Confirmando...' : tReg('confirmPresence')}
                        </button>
                      )
                    )}

                    {evento.status === 'AGENDADO' && (
                      <AddToCalendarButton
                        event={mapEventoToCalendarEvent(evento)}
                        variant="secondary"
                      />
                    )}
                  </div>
                </EntityCard>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <CalendarDeepLinkModal
        isOpen={deepLinkCalendarEvent !== null}
        event={deepLinkCalendarEvent}
        onClose={() => setDeepLinkCalendarEvent(null)}
      />

      <EventoTicketModal
        open={Boolean(ticketModalEvento && ticketModalEvento.minhaInscricao)}
        onClose={() => setTicketModalEvento(null)}
        organizationName={tenantName}
        organizationLogoUrl={tenantLogoUrl}
        tenantSlug={user?.tenant?.slug}
        evento={ticketModalEvento}
        inscricao={ticketModalEvento?.minhaInscricao ?? null}
        onCancelRegistration={async (id) => {
          await cancelarMinhaInscricao(id);
        }}
      />

      <EventoInscricoesModal
        open={Boolean(inscricoesModalEvento)}
        onClose={() => setInscricoesModalEvento(null)}
        eventoId={inscricoesModalEvento?.id ?? null}
        eventoTitulo={inscricoesModalEvento?.titulo ?? ''}
        onChanged={() => void refetch()}
      />

      <EventoQrScannerModal
        open={Boolean(scannerModalEvento)}
        onClose={() => setScannerModalEvento(null)}
        eventoTitulo={scannerModalEvento?.titulo ?? ''}
        onCheckin={async (payload) => {
          const res = await api.post<{
            alreadyCheckedIn: boolean;
            checkedInAt: string;
            message: string;
            inscricao: { nome: string; codigoConfirmacao: string };
          }>(`/api/eventos/${scannerModalEvento!.id}/checkin`, payload);
          void refetch();
          return res;
        }}
      />

      {registrationFeedback ? (
        <div className="fixed bottom-4 right-4 z-40 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {registrationFeedback}
        </div>
      ) : null}

      {!loading && sortedEventos.length > 0 && (
        <div className="print-area print-document print-document--agenda hidden" aria-hidden="true">
          {printEventPages.map((eventosPagina, index) => (
            <section key={index} className="print-page">
              <PrintDocumentHeader
                organizationName={tenantName}
                documentTitle="Agenda de Eventos"
                period={`${formatDate(filterState.dataInicio, 'dd/MM/yyyy')} a ${formatDate(filterState.dataFim, 'dd/MM/yyyy')}`}
                logoUrl={tenantLogoUrl}
              />
              <AgendaPrintTable eventos={eventosPagina} t={t} />
              <PrintScheduleFooter printedAt={printedAt} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function AgendaPrintTable({
  eventos,
  t,
}: {
  eventos: Evento[];
  t: any;
}) {
  return (
    <div className="print-table-frame">
    <table className="print-schedule-table print-events-table">
      <thead>
        <tr>
          <th>Dia</th>
          <th>Data</th>
          <th>Evento</th>
          <th>Tipo</th>
          <th>Ministérios</th>
          <th>Status</th>
          <th>Local</th>
          <th>Descrição</th>
        </tr>
      </thead>
      <tbody>
        {eventos.map((evento) => (
          <tr key={evento.id}>
            <td>{getWeekdayLabel(evento.dataInicio)}</td>
            <td>{formatDate(evento.dataInicio, 'dd/MM/yyyy HH:mm')}</td>
            <td>{evento.titulo}</td>
            <td>{t(`event.type.${evento.tipo}` as any)}</td>
            <td>{evento.ministerios?.map((item) => item.ministerio?.nome).filter(Boolean).join(', ') || '-'}</td>
            <td>{STATUS_EVENTO_LABEL[evento.status]}</td>
            <td>{evento.local || '-'}</td>
            <td>{evento.descricao || '-'}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}
