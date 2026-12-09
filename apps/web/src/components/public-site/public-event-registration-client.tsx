'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Download,
  ExternalLink,
  MapPin,
  Printer,
  Search,
  Ticket,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  lookupPublicEventTickets,
  registerPublicEvent,
  type PublicEventTicketSummary,
  type PublicSiteEvent,
  type PublicSiteTenant,
} from '@/lib/api-website';
import { InternationalPhoneInput } from '@/components/app/international-phone-input';
import { TurnstileWidget } from '@/components/public-site/signup/turnstile-widget';
import { AddToCalendarButton } from '@/components/app/add-to-calendar-button';
import { mapEventoToCalendarEvent } from '@/lib/calendar-url-builder';
import {
  downloadEventTicketPng,
  formatConfirmationCode,
} from '@/lib/event-ticket-export';

interface PublicEventRegistrationClientProps {
  tenant: PublicSiteTenant;
  evento: PublicSiteEvent;
  basePath?: string;
}

export function PublicEventRegistrationClient({
  tenant,
  evento,
  basePath,
}: PublicEventRegistrationClientProps) {
  const [nome, setNome] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [observacao, setObservacao] = useState('');
  const [desejaContatoPastoral, setDesejaContatoPastoral] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicateTicket, setDuplicateTicket] =
    useState<PublicEventTicketSummary | null>(null);
  const [createdTicket, setCreatedTicket] =
    useState<PublicEventTicketSummary | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [downloadingPng, setDownloadingPng] = useState(false);

  // Lookup state
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupWhatsapp, setLookupWhatsapp] = useState('');
  const [lookupIdentifier, setLookupIdentifier] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResults, setLookupResults] = useState<
    PublicEventTicketSummary[] | null
  >(null);

  const [vagasRestantes, setVagasRestantes] = useState<number | null>(
    evento.vagasRestantes,
  );

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const eventBasePath =
    basePath !== undefined
      ? `${basePath}/eventos/${evento.id}`
      : `/${tenant.slug}/eventos/${evento.id}`;

  const ticketRelativePath = createdTicket
    ? `${eventBasePath}/ingresso/${createdTicket.ticketToken}`
    : '';
  const ticketFullUrl =
    ticketRelativePath && origin ? `${origin}${ticketRelativePath}` : ticketRelativePath;

  useEffect(() => {
    if (!createdTicket) return;
    const payload =
      ticketFullUrl || `oneelo:checkin:${evento.id}:${createdTicket.codigoConfirmacao}`;
    let active = true;
    QRCode.toDataURL(payload, {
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
  }, [createdTicket, ticketFullUrl, evento.id]);

  const start = new Date(evento.dataInicio);
  const dateLabel = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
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

  const isFull = vagasRestantes !== null && vagasRestantes <= 0;
  const isClosed =
    evento.status === 'CANCELADO' || !evento.inscricoesAbertas || isFull;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDuplicateTicket(null);
    setSubmitting(true);

    try {
      const res = await registerPublicEvent(tenant.slug, evento.id, {
        nome,
        whatsapp,
        email: email.trim() || undefined,
        observacao: observacao.trim() || undefined,
        desejaContatoPastoral,
        website: honeypot || undefined,
        turnstileToken: turnstileToken || undefined,
      });

      if (res.created && res.ticket) {
        setCreatedTicket(res.ticket);
        if (vagasRestantes !== null && vagasRestantes > 0) {
          setVagasRestantes(vagasRestantes - 1);
        }
      }
    } catch (err: unknown) {
      const typed = err as Error & {
        code?: string;
        existingTicket?: PublicEventTicketSummary;
      };
      if (typed.code === 'DUPLICATE_EVENT_REGISTRATION' && typed.existingTicket) {
        setDuplicateTicket(typed.existingTicket);
      }
      setError(typed.message || 'Não foi possível concluir sua inscrição.');
      setTurnstileReset((prev) => prev + 1);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setLookupError(null);
    setLookupResults(null);
    setLookupLoading(true);
    try {
      const res = await lookupPublicEventTickets(tenant.slug, evento.id, {
        whatsapp: lookupWhatsapp,
        identificador: lookupIdentifier,
      });
      setLookupResults(res.tickets);
    } catch (err) {
      setLookupError(
        err instanceof Error ? err.message : 'Nenhuma inscrição encontrada.',
      );
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleDownloadPng() {
    if (!createdTicket) return;
    setDownloadingPng(true);
    try {
      await downloadEventTicketPng({
        organizationName: tenant.nome,
        eventTitle: evento.titulo,
        eventDateLabel: `${dateLabel} · ${timeLabel}`,
        eventLocation: evento.local,
        participantName: createdTicket.nome,
        confirmationCode: formatConfirmationCode(createdTicket.codigoConfirmacao),
        qrPayload:
          ticketFullUrl ||
          `oneelo:checkin:${evento.id}:${createdTicket.codigoConfirmacao}`,
        accentColor: tenant.primaryColor,
      });
    } finally {
      setDownloadingPng(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm sm:rounded-3xl">
        {evento.bannerUrl ? (
          <div className="relative flex w-full items-center justify-center overflow-hidden bg-zinc-900/5">
            {/* Ambient blurred backdrop (padrão Sympla) para harmonizar flyers verticais no desktop */}
            <img
              src={evento.bannerUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-55 blur-2xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/15"
            />
            <img
              src={evento.bannerUrl}
              alt={evento.titulo}
              className="relative z-10 max-h-[480px] w-auto max-w-full object-contain sm:my-2 sm:rounded-xl sm:shadow-lg"
            />
          </div>
        ) : null}

        <div className="p-4 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--theme-accent-soft-border)] bg-[var(--theme-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--theme-accent-ink)]">
              <Ticket className="h-3.5 w-3.5" />
              Inscrição Gratuita
            </span>
            {vagasRestantes !== null ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                  isFull
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                {isFull
                  ? 'Vagas esgotadas'
                  : `${vagasRestantes} ${vagasRestantes === 1 ? 'vaga restante' : 'vagas restantes'}`}
              </span>
            ) : null}
          </div>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            {evento.titulo}
          </h1>

          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-zinc-600">
            <span className="inline-flex items-center gap-2">
              <CalendarDays className="h-4 w-4 shrink-0 text-[var(--theme-accent-ink)]" />
              <span>
                <span className="capitalize">{dateLabel}</span> às {timeLabel}
              </span>
            </span>
            {evento.local ? (
              <span className="inline-flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-[var(--theme-accent-ink)]" />
                {evento.local}
              </span>
            ) : null}
            {evento.inscricoesEncerramEm ? (
              <span className="inline-flex items-center gap-2 text-xs text-zinc-500">
                Inscrições até{' '}
                {new Intl.DateTimeFormat('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: 'America/Sao_Paulo',
                }).format(new Date(evento.inscricoesEncerramEm))}
              </span>
            ) : null}
          </div>

          {evento.descricao ? (
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-zinc-600">
              {evento.descricao}
            </p>
          ) : null}

          <div className="mt-8 border-t border-zinc-200 pt-6">
            {createdTicket ? (
              <div className="space-y-5 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 text-center">
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" />
                  Inscrição confirmada!
                </div>

                <div>
                  <h2 className="text-xl font-bold text-zinc-900">
                    {createdTicket.nome}
                  </h2>
                  <p className="mt-1 text-xs uppercase tracking-wider text-zinc-500">
                    Código de confirmação
                  </p>
                  <p className="font-mono text-2xl font-bold text-[var(--theme-accent-ink)]">
                    {formatConfirmationCode(createdTicket.codigoConfirmacao)}
                  </p>
                </div>

                {qrDataUrl ? (
                  <div className="flex justify-center">
                    <img
                      src={qrDataUrl}
                      alt={`QR Code ${createdTicket.codigoConfirmacao}`}
                      className="h-48 w-48 rounded-xl border border-zinc-200 bg-white p-2 shadow-xs"
                    />
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-center gap-2 print:hidden">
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
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Imprimir / PDF
                  </button>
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
                        ticketUrl: ticketFullUrl,
                        confirmationCode: createdTicket.codigoConfirmacao,
                      },
                    )}
                    variant="secondary"
                    label="Adicionar à Agenda"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-center gap-4 pt-2 text-xs print:hidden">
                  <Link
                    href={ticketRelativePath}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--theme-accent-ink)] hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir link permanente do ingresso
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setCreatedTicket(null);
                      setNome('');
                      setObservacao('');
                      setError(null);
                      setDuplicateTicket(null);
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-zinc-700 hover:underline"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Inscrever outro familiar
                  </button>
                </div>
              </div>
            ) : isClosed ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center">
                <p className="text-sm font-semibold text-amber-900">
                  {evento.status === 'CANCELADO'
                    ? 'Este evento foi cancelado.'
                    : isFull
                      ? 'As vagas para este evento estão esgotadas.'
                      : 'As inscrições para este evento foram encerradas.'}
                </p>
                <p className="mt-1 text-xs text-amber-700">
                  Caso já tenha se inscrito, você pode consultar seu ingresso abaixo.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <h2 className="text-lg font-bold text-zinc-900">
                  Garanta sua vaga
                </h2>

                {error ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <p className="font-medium">{error}</p>
                        {duplicateTicket ? (
                          <Link
                            href={`${eventBasePath}/ingresso/${duplicateTicket.ticketToken}`}
                            className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-rose-900 underline"
                          >
                            Ver meu ingresso ({duplicateTicket.codigoConfirmacao})
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* Honeypot anti-bot */}
                <div className="hidden" aria-hidden="true">
                  <input
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label
                      htmlFor="pub-ev-nome"
                      className="mb-1 block text-xs font-semibold text-zinc-700"
                    >
                      Nome completo *
                    </label>
                    <input
                      id="pub-ev-nome"
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      placeholder="Ex: Maria da Silva"
                      className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                    />
                  </div>

                  <div className="min-w-0">
                    <InternationalPhoneInput
                      id="pub-ev-whatsapp"
                      label="WhatsApp"
                      countryLabel="País"
                      required
                      value={whatsapp}
                      onChange={setWhatsapp}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label
                      htmlFor="pub-ev-email"
                      className="mb-1 block text-xs font-semibold text-zinc-700"
                    >
                      E-mail (opcional)
                    </label>
                    <input
                      id="pub-ev-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="voce@exemplo.com"
                      className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="pub-ev-obs"
                      className="mb-1 block text-xs font-semibold text-zinc-700"
                    >
                      Observação (opcional)
                    </label>
                    <input
                      id="pub-ev-obs"
                      type="text"
                      maxLength={500}
                      value={observacao}
                      onChange={(e) => setObservacao(e.target.value)}
                      placeholder="Ex: Levarei 1 criança / acessibilidade"
                      className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-700">
                  <input
                    type="checkbox"
                    checked={desejaContatoPastoral}
                    onChange={(e) => setDesejaContatoPastoral(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-zinc-300"
                  />
                  <span>
                    Sou visitante / gostaria que a equipe da igreja entrasse em contato comigo após o evento.
                  </span>
                </label>

                <TurnstileWidget
                  onVerify={setTurnstileToken}
                  onExpire={() => setTurnstileToken('')}
                  resetSignal={turnstileReset}
                />

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--site-accent)] px-5 py-3 text-sm font-bold text-[var(--site-accent-foreground)] shadow-sm transition hover:opacity-90 disabled:opacity-50"
                >
                  <Ticket className="h-4 w-4" />
                  {submitting ? 'Confirmando inscrição...' : 'Confirmar Inscrição'}
                </button>
              </form>
            )}
          </div>

          <div className="mt-8 border-t border-zinc-200 pt-6 print:hidden">
            <button
              type="button"
              onClick={() => setLookupOpen((prev) => !prev)}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--theme-accent-ink)] hover:underline"
            >
              <Search className="h-4 w-4" />
              Já se inscreveu? Ver meu ingresso
            </button>

            {lookupOpen ? (
              <form
                onSubmit={handleLookup}
                className="mt-4 space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="min-w-0">
                    <InternationalPhoneInput
                      id="pub-lookup-whatsapp"
                      label="WhatsApp usado na inscrição"
                      countryLabel="País"
                      required
                      value={lookupWhatsapp}
                      onChange={setLookupWhatsapp}
                    />
                  </div>
                  <div className="min-w-0">
                    <label
                      htmlFor="pub-lookup-id"
                      className="mb-1 block text-xs font-semibold text-zinc-700"
                    >
                      Primeiro nome ou código (ex: EVT-1234) *
                    </label>
                    <input
                      id="pub-lookup-id"
                      type="text"
                      required
                      value={lookupIdentifier}
                      onChange={(e) => setLookupIdentifier(e.target.value)}
                      placeholder="Maria ou EVT-1234"
                      className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                    />
                  </div>
                </div>

                {lookupError ? (
                  <p className="text-xs font-medium text-rose-600">{lookupError}</p>
                ) : null}

                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  <Search className="h-3.5 w-3.5" />
                  {lookupLoading ? 'Buscando...' : 'Buscar ingresso'}
                </button>

                {lookupResults && lookupResults.length > 0 ? (
                  <div className="space-y-2 pt-2">
                    {lookupResults.map((item) => (
                      <Link
                        key={item.id}
                        href={`${eventBasePath}/ingresso/${item.ticketToken}`}
                        className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm hover:border-zinc-400"
                      >
                        <div>
                          <span className="font-semibold text-zinc-900">
                            {item.nome}
                          </span>{' '}
                          <span className="font-mono text-xs text-zinc-500">
                            ({item.codigoConfirmacao})
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--theme-accent-ink)]">
                          Abrir ingresso
                          <ExternalLink className="h-3.5 w-3.5" />
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : null}
              </form>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
