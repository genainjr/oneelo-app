'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import QRCode from 'qrcode';
import {
  CalendarDays,
  CheckCircle2,
  Download,
  MapPin,
  Printer,
  QrCode,
  XCircle,
} from 'lucide-react';
import { ModalError, ModalShell } from '@/components/app/modal-shell';
import { AddToCalendarButton } from '@/components/app/add-to-calendar-button';
import {
  buildEventCheckinQrPayload,
  downloadEventTicketPng,
  formatConfirmationCode,
  printEventTicketPdf,
} from '@/lib/event-ticket-export';
import { mapEventoToCalendarEvent } from '@/lib/calendar-url-builder';
import { formatDate } from '@/lib/utils';

export interface TicketModalEventoInfo {
  id: string;
  titulo: string;
  descricao?: string | null;
  dataInicio: string;
  dataFim?: string | null;
  local?: string | null;
  tipo: 'GERAL' | 'MINISTERIO' | 'REUNIAO_INTERNA';
  status: 'AGENDADO' | 'CANCELADO' | 'REALIZADO';
  exigirCheckin?: boolean;
  ministerios?: Array<{ ministerioId: string; ministerio?: { id: string; nome: string } }>;
}

export interface TicketModalInscricaoInfo {
  id: string;
  codigoConfirmacao: string;
  ticketToken: string;
  nome?: string;
  origem?: 'MEMBRO' | 'PUBLICO';
  status: 'CONFIRMADA' | 'PRESENTE' | 'CANCELADA';
  checkedInAt?: string | null;
}

interface EventoTicketModalProps {
  open: boolean;
  onClose: () => void;
  organizationName: string;
  organizationLogoUrl?: string | null;
  tenantSlug?: string | null;
  participantFallbackName?: string | null;
  evento: TicketModalEventoInfo | null;
  inscricao: TicketModalInscricaoInfo | null;
  onCancelRegistration?: (eventoId: string) => Promise<void>;
}

export function EventoTicketModal({
  open,
  onClose,
  organizationName,
  organizationLogoUrl,
  tenantSlug,
  participantFallbackName,
  evento,
  inscricao,
  onCancelRegistration,
}: EventoTicketModalProps) {
  const t = useTranslations('eventRegistrations');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowTs] = useState(() => Date.now());

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const publicTicketUrl = useMemo(() => {
    if (!evento || !inscricao || !tenantSlug || evento.tipo !== 'GERAL') return undefined;
    return origin ? `${origin}/${tenantSlug}/eventos/${evento.id}/ingresso/${inscricao.ticketToken}` : undefined;
  }, [evento, inscricao, tenantSlug, origin]);

  const qrPayload = useMemo(() => {
    if (!evento || !inscricao) return '';
    return buildEventCheckinQrPayload({
      eventoId: evento.id,
      codigoConfirmacao: inscricao.codigoConfirmacao,
      ticketToken: inscricao.ticketToken,
      publicTicketUrl,
    });
  }, [evento, inscricao, publicTicketUrl]);

  useEffect(() => {
    if (!open || !qrPayload) {
      return;
    }
    let active = true;
    QRCode.toDataURL(qrPayload, {
      width: 260,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [open, qrPayload]);

  if (!open || !evento || !inscricao) return null;

  const canCancel =
    Boolean(onCancelRegistration) &&
    inscricao.status === 'CONFIRMADA' &&
    evento.status === 'AGENDADO' &&
    new Date(evento.dataInicio).getTime() > nowTs;

  const participantName = inscricao.nome || participantFallbackName || organizationName;
  const formattedCode = formatConfirmationCode(inscricao.codigoConfirmacao);
  const formattedDate = `${formatDate(evento.dataInicio)} • ${new Date(evento.dataInicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;

  const calendarEvent = mapEventoToCalendarEvent(
    {
      id: evento.id,
      titulo: evento.titulo,
      descricao: evento.descricao ?? undefined,
      local: evento.local ?? undefined,
      dataInicio: evento.dataInicio,
      dataFim: evento.dataFim ?? undefined,
      tipo: evento.tipo,
      ministerios: (evento.ministerios ?? []).map((m) => ({
        eventoId: evento.id,
        ministerioId: m.ministerioId,
        requerEscala: false,
        ministerio: m.ministerio,
      })),
    },
    origin,
    {
      ticketUrl: publicTicketUrl,
      confirmationCode: formattedCode,
    },
  );

  async function handleDownloadPng() {
    if (!evento || !inscricao) return;
    setDownloadingPng(true);
    setError(null);
    try {
      await downloadEventTicketPng({
        organizationName,
        organizationLogoUrl,
        eventTitle: evento.titulo,
        eventDateLabel: formattedDate,
        eventLocation: evento.local,
        participantName,
        confirmationCode: formattedCode,
        qrPayload,
        showQrCode: evento.exigirCheckin ?? true,
      });
    } catch {
      setError('Não foi possível gerar a imagem do comprovante.');
    } finally {
      setDownloadingPng(false);
    }
  }

  async function handlePrintPdf() {
    if (!evento || !inscricao) return;
    setError(null);
    try {
      await printEventTicketPdf({
        organizationName,
        organizationLogoUrl,
        eventTitle: evento.titulo,
        eventDateLabel: formattedDate,
        eventLocation: evento.local,
        participantName,
        confirmationCode: formattedCode,
        qrPayload,
        showQrCode: evento.exigirCheckin ?? true,
      });
    } catch {
      setError('Não foi possível gerar o PDF do comprovante.');
    }
  }

  async function handleCancel() {
    if (!onCancelRegistration || !evento) return;
    setCancelling(true);
    setError(null);
    try {
      await onCancelRegistration(evento.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cancelar confirmação.');
    } finally {
      setCancelling(false);
    }
  }

  return (
    <>
      <ModalShell
        isOpen={open}
        onClose={onClose}
        title={t('ticketTitle')}
        description={organizationName}
        size="md"
        bodyClassName="p-4 sm:p-6"
        footer={
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 print:hidden"
          >
            Fechar
          </button>
        }
      >
        <div className="space-y-4">
          <ModalError message={error} className="mx-0 mt-0" />

          <div className="print-area print-document rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-center print:mx-auto print:max-w-md print:border print:bg-white print:p-6">
            <div className="mb-2 flex items-center justify-center gap-2">
              {inscricao.status === 'PRESENTE' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t('presentBadge')}
                </span>
              ) : inscricao.status === 'CANCELADA' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                  <XCircle className="h-3.5 w-3.5" />
                  {t('cancelledBadge')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t('confirmedBadge')}
                </span>
              )}
            </div>

            <h3 className="text-lg font-bold text-slate-900">{evento.titulo}</h3>
            <p className="mt-1 text-sm font-medium text-slate-700">{participantName}</p>

            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5" />
                {formattedDate}
              </span>
              {evento.local ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {evento.local}
                </span>
              ) : null}
            </div>

            {(evento.exigirCheckin ?? true) && (
              <div className="my-4 flex justify-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR Code ${formattedCode}`}
                    className="h-48 w-48 rounded-lg border border-slate-200 bg-white p-2 shadow-sm"
                  />
                ) : (
                  <div className="flex h-48 w-48 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-slate-400">
                    <QrCode className="h-10 w-10" />
                  </div>
                )}
              </div>
            )}

            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {t('confirmationCodeLabel')}
            </p>
            <p className="mt-0.5 font-mono text-2xl font-bold tracking-wider text-accent-ink">
              {formattedCode}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 print:hidden">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloadingPng}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              {t('saveReceipt')}
            </button>
            <button
              type="button"
              onClick={() => void handlePrintPdf()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              {t('printPdf')}
            </button>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
            <AddToCalendarButton
              event={calendarEvent}
              variant="secondary"
              label={t('addToCalendar')}
            />
            {canCancel ? (
              <button
                type="button"
                onClick={handleCancel}
                disabled={cancelling}
                className="text-xs font-medium text-rose-600 hover:text-rose-700 hover:underline disabled:opacity-50"
              >
                {cancelling ? 'Cancelando...' : t('cancelConfirmation')}
              </button>
            ) : null}
          </div>
        </div>
      </ModalShell>
    </>
  );
}
