'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  CalendarDays,
  CheckCircle2,
  Download,
  MapPin,
  Printer,
  XCircle,
} from 'lucide-react';
import {
  cancelPublicEventTicket,
  type PublicEventTicketDetailResponse,
} from '@/lib/api-website';
import { InternationalPhoneInput } from '@/components/app/international-phone-input';
import { AddToCalendarButton } from '@/components/app/add-to-calendar-button';
import { mapEventoToCalendarEvent } from '@/lib/calendar-url-builder';
import {
  downloadEventTicketPng,
  formatConfirmationCode,
  printEventTicketPdf,
} from '@/lib/event-ticket-export';

interface PublicTicketClientProps {
  data: PublicEventTicketDetailResponse;
  basePath?: string;
}

export function PublicTicketClient({ data, basePath }: PublicTicketClientProps) {
  const { tenant, evento, ticket } = data;
  const [status, setStatus] = useState(ticket.status);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [downloadingPng, setDownloadingPng] = useState(false);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelWhatsapp, setCancelWhatsapp] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const eventPath =
    basePath !== undefined
      ? `${basePath}/eventos/${evento.id}`
      : `/${tenant.slug}/eventos/${evento.id}`;
  const ticketUrl = origin
    ? `${origin}${eventPath}/ingresso/${ticket.ticketToken}`
    : `${eventPath}/ingresso/${ticket.ticketToken}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(ticketUrl, {
      width: 280,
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
  }, [ticketUrl]);

  const start = new Date(evento.dataInicio);
  const dateLabel = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  }).format(start);
  const timeLabel = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(start);

  async function handleDownloadPng() {
    setDownloadingPng(true);
    try {
      await downloadEventTicketPng({
        organizationName: tenant.nome,
        organizationLogoUrl: tenant.logoUrl,
        eventTitle: evento.titulo,
        eventDateLabel: `${dateLabel} às ${timeLabel}`,
        eventLocation: evento.local,
        participantName: ticket.nome,
        confirmationCode: formatConfirmationCode(ticket.codigoConfirmacao),
        qrPayload: ticketUrl,
        accentColor: tenant.primaryColor,
        showQrCode: evento.exigirCheckin ?? true,
      });
    } finally {
      setDownloadingPng(false);
    }
  }

  async function handlePrintPdf() {
    await printEventTicketPdf({
      organizationName: tenant.nome,
      organizationLogoUrl: tenant.logoUrl,
      eventTitle: evento.titulo,
      eventDateLabel: `${dateLabel} às ${timeLabel}`,
      eventLocation: evento.local,
      participantName: ticket.nome,
      confirmationCode: formatConfirmationCode(ticket.codigoConfirmacao),
      qrPayload: ticketUrl,
      accentColor: tenant.primaryColor,
      showQrCode: evento.exigirCheckin ?? true,
    });
  }

  async function handleSelfCancel(e: React.FormEvent) {
    e.preventDefault();
    setCancelError(null);
    setCancelling(true);
    try {
      await cancelPublicEventTicket(tenant.slug, evento.id, ticket.ticketToken, {
        whatsapp: cancelWhatsapp,
      });
      setStatus('CANCELADA');
      setCancelOpen(false);
    } catch (err) {
      setCancelError(
        err instanceof Error
          ? err.message
          : 'Não foi possível cancelar o ingresso.',
      );
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10 sm:px-6 print:p-0">
      <div className="print-area print-document overflow-hidden rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-sm sm:p-8 print:mx-auto print:max-w-md print:border print:shadow-none">
        <div className="mb-3 flex justify-center">
          {status === 'PRESENTE' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              Check-in realizado
            </span>
          ) : status === 'CANCELADA' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-800">
              <XCircle className="h-4 w-4" />
              Inscrição cancelada
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">
              <CheckCircle2 className="h-4 w-4" />
              Inscrição confirmada
            </span>
          )}
        </div>

        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          {tenant.nome}
        </p>
        <h1 className="mt-1 text-2xl font-bold text-zinc-900">{evento.titulo}</h1>
        <p className="mt-2 text-base font-semibold text-zinc-800">{ticket.nome}</p>

        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-zinc-500">
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="h-3.5 w-3.5" />
            {dateLabel} às {timeLabel}
          </span>
          {evento.local ? (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {evento.local}
            </span>
          ) : null}
        </div>

        {(evento.exigirCheckin ?? true) && qrDataUrl ? (
          <div className="my-6 flex justify-center">
            <img
              src={qrDataUrl}
              alt={`QR Code ${ticket.codigoConfirmacao}`}
              className="h-52 w-52 rounded-2xl border border-zinc-200 bg-white p-2.5 shadow-xs"
            />
          </div>
        ) : null}

        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Código do ingresso
        </p>
        <p className="mt-0.5 font-mono text-3xl font-bold tracking-wider text-[var(--theme-accent-ink)]">
          {formatConfirmationCode(ticket.codigoConfirmacao)}
        </p>

        <div className="mt-6 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:flex-wrap sm:items-center print:hidden">
          <button
            type="button"
            onClick={() => void handleDownloadPng()}
            disabled={downloadingPng}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Salvar Comprovante (PNG)
          </button>
          <button
            type="button"
            onClick={() => void handlePrintPdf()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir / PDF
          </button>
          {status !== 'CANCELADA' ? (
            <AddToCalendarButton
              event={mapEventoToCalendarEvent(
                {
                  id: evento.id,
                  titulo: evento.titulo,
                  descricao: evento.descricao ?? undefined,
                  local: evento.local ?? undefined,
                  dataInicio: evento.dataInicio,
                  dataFim: evento.dataFim ?? undefined,
                  tipo: 'GERAL',
                  ministerios: [],
                },
                origin,
                {
                  ticketUrl,
                  confirmationCode: ticket.codigoConfirmacao,
                },
              )}
              variant="secondary"
              label="Adicionar à Agenda"
            />
          ) : null}
        </div>

        {status === 'CONFIRMADA' && ticket.canSelfCancel ? (
          <div className="mt-6 border-t border-zinc-200 pt-5 print:hidden">
            {!cancelOpen ? (
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Não poderei comparecer — Cancelar minha inscrição
              </button>
            ) : (
              <form
                onSubmit={handleSelfCancel}
                className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50/50 p-4 text-left"
              >
                <p className="text-xs font-semibold text-rose-900">
                  Para cancelar, confirme o WhatsApp usado na inscrição:
                </p>
                <InternationalPhoneInput
                  id="pub-cancel-whatsapp"
                  label="WhatsApp"
                  countryLabel="País"
                  required
                  value={cancelWhatsapp}
                  onChange={setCancelWhatsapp}
                />
                {cancelError ? (
                  <p className="text-xs font-medium text-rose-700">{cancelError}</p>
                ) : null}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCancelOpen(false)}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100"
                  >
                    Voltar
                  </button>
                  <button
                    type="submit"
                    disabled={cancelling}
                    className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {cancelling ? 'Cancelando...' : 'Confirmar cancelamento'}
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : null}

        <div className="mt-6 print:hidden">
          <Link
            href={eventPath}
            className="text-xs font-semibold text-zinc-600 hover:text-zinc-900 hover:underline"
          >
            Voltar para a página do evento
          </Link>
        </div>
      </div>
    </div>
  );
}
