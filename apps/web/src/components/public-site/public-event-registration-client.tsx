'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Download,
  ExternalLink,
  MapPin,
  Printer,
  QrCode,
  Search,
  Share2,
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
import { ChurchBrandMark } from '@/components/public-site/church-brand-mark';
import { mapEventoToCalendarEvent } from '@/lib/calendar-url-builder';
import {
  downloadEventTicketPng,
  formatConfirmationCode,
  printEventTicketPdf,
} from '@/lib/event-ticket-export';

interface PublicEventRegistrationClientProps {
  tenant: PublicSiteTenant;
  evento: PublicSiteEvent;
  basePath?: string;
  homeHref?: string;
}

export function PublicEventRegistrationClient({
  tenant,
  evento,
  basePath,
  homeHref,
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
  const [copiedShare, setCopiedShare] = useState(false);

  // Lookup state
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
  const resolvedHomeHref =
    homeHref ?? (basePath !== undefined ? basePath || '/' : `/${tenant.slug}`);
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

  const deadlineLabel = evento.inscricoesEncerramEm
    ? new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Sao_Paulo',
      }).format(new Date(evento.inscricoesEncerramEm))
    : null;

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
        organizationLogoUrl: tenant.logoUrl,
        eventTitle: evento.titulo,
        eventDateLabel: `${dateLabel} · ${timeLabel}`,
        eventLocation: evento.local,
        participantName: createdTicket.nome,
        confirmationCode: formatConfirmationCode(createdTicket.codigoConfirmacao),
        qrPayload:
          ticketFullUrl ||
          `oneelo:checkin:${evento.id}:${createdTicket.codigoConfirmacao}`,
        accentColor: tenant.primaryColor,
        showQrCode: evento.exigirCheckin ?? true,
      });
    } finally {
      setDownloadingPng(false);
    }
  }

  async function handlePrintPdf() {
    if (!createdTicket) return;
    await printEventTicketPdf({
      organizationName: tenant.nome,
      organizationLogoUrl: tenant.logoUrl,
      eventTitle: evento.titulo,
      eventDateLabel: `${dateLabel} · ${timeLabel}`,
      eventLocation: evento.local,
      participantName: createdTicket.nome,
      confirmationCode: formatConfirmationCode(createdTicket.codigoConfirmacao),
      qrPayload:
        ticketFullUrl ||
        `oneelo:checkin:${evento.id}:${createdTicket.codigoConfirmacao}`,
      accentColor: tenant.primaryColor,
      showQrCode: evento.exigirCheckin ?? true,
    });
  }

  async function handleShare() {
    if (typeof window === 'undefined') return;
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${evento.titulo} | ${tenant.nome}`,
          url,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="bg-zinc-50 pb-24 lg:pb-14">
      {/* ─── Hero Imersivo Estilo Sympla (Desktop escuro 2 colunas / Mobile limpo full-bleed) ─── */}
      <section className="relative overflow-hidden border-b border-zinc-200 bg-white text-zinc-900 lg:border-zinc-800 lg:bg-zinc-950 lg:text-white print:hidden">
        {evento.bannerUrl ? (
          <img
            src={evento.bannerUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden h-full w-full scale-125 object-cover opacity-80 saturate-150 blur-3xl lg:block"
          />
        ) : null}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-black/75 via-black/50 to-black/30 lg:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden bg-gradient-to-t from-black/55 via-transparent to-black/35 lg:block"
        />

        <div className="relative mx-auto max-w-6xl lg:px-8 lg:py-10">
          <div className="hidden items-center justify-between gap-3 px-4 pt-4 sm:px-6 lg:mb-5 lg:flex lg:px-0 lg:pt-0">
            <Link
              href={resolvedHomeHref}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300 transition hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar para {tenant.nome}
            </Link>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-xs transition hover:bg-white/20"
            >
              {copiedShare ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Link copiado!
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" />
                  Compartilhar
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 items-center gap-0 lg:grid-cols-12 lg:gap-10">
            {/* Banner em destaque (full-width no mobile, direita justo na arte no desktop como o Sympla) */}
            {evento.bannerUrl ? (
              <div className="order-1 flex flex-col items-center lg:order-2 lg:col-span-6">
                <div className="relative flex w-full items-center justify-center overflow-hidden bg-zinc-100 lg:w-fit lg:max-w-full lg:rounded-2xl lg:border lg:border-white/20 lg:bg-black/20 lg:shadow-2xl">
                  <img
                    src={evento.bannerUrl}
                    alt={evento.titulo}
                    className="h-auto w-full object-cover lg:max-h-[420px] lg:w-auto lg:object-contain"
                  />
                </div>
              </div>
            ) : null}

            {/* Informações principais do evento */}
            <div
              className={`order-2 space-y-3 px-4 py-5 sm:px-6 lg:order-1 lg:space-y-4 lg:px-0 lg:py-0 ${
                evento.bannerUrl ? 'lg:col-span-6' : 'lg:col-span-12'
              }`}
            >
              <div className="flex items-center justify-between gap-2 lg:hidden">
                <Link
                  href={resolvedHomeHref}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-zinc-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {tenant.nome}
                </Link>
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-700"
                >
                  {copiedShare ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      Copiado!
                    </>
                  ) : (
                    <>
                      <Share2 className="h-3 w-3" />
                      Compartilhar
                    </>
                  )}
                </button>
              </div>

              <h1 className="text-xl font-extrabold tracking-tight text-zinc-900 sm:text-2xl lg:text-4xl lg:text-white">
                {evento.titulo}
              </h1>

              <div className="space-y-2 text-sm text-zinc-600 lg:space-y-2.5 lg:text-zinc-200">
                <div className="flex items-start gap-2.5">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[var(--theme-accent-ink)] lg:text-[var(--site-accent-text)]" />
                  <span>
                    <span className="capitalize font-medium text-zinc-900 lg:text-white">
                      {dateLabel}
                    </span>{' '}
                    às{' '}
                    <span className="font-medium text-zinc-900 lg:text-white">
                      {timeLabel}
                    </span>
                  </span>
                </div>

                {evento.local ? (
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--theme-accent-ink)] lg:text-[var(--site-accent-text)]" />
                    <span>{evento.local}</span>
                  </div>
                ) : null}

                {deadlineLabel ? (
                  <div className="flex items-start gap-2.5 text-xs text-zinc-500 lg:text-zinc-300">
                    <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                    <span>Inscrições abertas até {deadlineLabel}</span>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--theme-accent-soft-border)] bg-[var(--theme-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--theme-accent-ink)] lg:border-[var(--site-accent-border)] lg:bg-[var(--site-accent-tint)] lg:text-white">
                  <Ticket className="h-3.5 w-3.5" />
                  Inscrição Gratuita
                </span>
                {vagasRestantes !== null ? (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${
                      isFull
                        ? 'border-rose-200 bg-rose-50 text-rose-700 lg:border-rose-400/30 lg:bg-rose-500/20 lg:text-rose-200'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 lg:border-emerald-400/30 lg:bg-emerald-500/20 lg:text-emerald-200'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    {isFull
                      ? 'Vagas esgotadas'
                      : `${vagasRestantes} ${vagasRestantes === 1 ? 'vaga restante' : 'vagas restantes'}`}
                  </span>
                ) : null}
              </div>

              <div className="hidden items-center gap-3 border-t border-white/10 pt-4 lg:flex">
                <ChurchBrandMark
                  logoUrl={tenant.logoUrl}
                  churchName={tenant.nome}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                    Organizado por
                  </p>
                  <p className="truncate text-sm font-semibold text-white">
                    {tenant.nome}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Conteúdo 2 Colunas (Descrição à esquerda + Box Inscrição sticky à direita) ─ */}
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Coluna Direita Sticky no Desktop (aparece primeiro no mobile) */}
          <div id="inscricao-box" className="order-1 scroll-mt-20 lg:order-2 lg:col-span-5 lg:sticky lg:top-20">
            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-md">
              <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-900 px-5 py-3.5 text-white">
                <div className="flex items-center gap-2">
                  <Ticket className="h-4 w-4 text-[var(--site-accent-text)]" />
                  <span className="text-sm font-bold">Ingresso do Evento</span>
                </div>
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                  Gratuito
                </span>
              </div>

              <div className="p-5 sm:p-6">
                {createdTicket ? (
                  <div className="print-area print-document space-y-4 text-center print:mx-auto print:max-w-md print:rounded-2xl print:border print:border-zinc-200 print:p-6">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="h-4 w-4" />
                      Inscrição confirmada!
                    </div>

                    <div>
                      <h2 className="text-lg font-bold text-zinc-900">
                        {createdTicket.nome}
                      </h2>
                      <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        Código de confirmação
                      </p>
                      <p className="font-mono text-2xl font-bold text-[var(--theme-accent-ink)]">
                        {formatConfirmationCode(createdTicket.codigoConfirmacao)}
                      </p>
                    </div>

                    {(evento.exigirCheckin ?? true) && qrDataUrl ? (
                      <div className="flex justify-center">
                        <img
                          src={qrDataUrl}
                          alt={`QR Code ${createdTicket.codigoConfirmacao}`}
                          className="h-44 w-44 rounded-xl border border-zinc-200 bg-white p-2 shadow-xs"
                        />
                      </div>
                    ) : null}

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 print:hidden">
                      <button
                        type="button"
                        onClick={() => void handleDownloadPng()}
                        disabled={downloadingPng}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        Salvar PNG
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePrintPdf()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                      >
                        <Printer className="h-3.5 w-3.5 shrink-0" />
                        Imprimir / PDF
                      </button>
                    </div>

                    <div className="flex justify-center print:hidden">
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

                    <div className="flex flex-col items-center gap-2 border-t border-zinc-100 pt-3 text-xs print:hidden">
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
                        className="inline-flex items-center gap-1 font-semibold text-zinc-600 hover:text-zinc-900 hover:underline"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Inscrever outro familiar
                      </button>
                    </div>
                  </div>
                ) : isClosed ? (
                  <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-center">
                    <p className="text-sm font-bold text-amber-900">
                      {evento.status === 'CANCELADO'
                        ? 'Este evento foi cancelado.'
                        : isFull
                          ? 'Vagas esgotadas'
                          : 'Inscrições encerradas'}
                    </p>
                    <p className="text-xs leading-relaxed text-amber-800">
                      {evento.status === 'CANCELADO'
                        ? 'Entre em contato com a igreja para mais informações.'
                        : isFull
                          ? 'Todas as vagas disponíveis já foram preenchidas. Caso já tenha se inscrito, consulte seu ingresso abaixo.'
                          : 'O prazo de inscrições para este evento foi encerrado. Caso já tenha se inscrito, consulte seu ingresso abaixo.'}
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-3.5">
                    <div>
                      <h2 className="text-base font-bold text-zinc-900">
                        Garanta sua vaga
                      </h2>
                      <p className="text-xs text-zinc-500">
                        {evento.exigirCheckin
                          ? 'Preencha seus dados para gerar seu ingresso com QR Code.'
                          : 'Preencha seus dados para confirmar sua inscrição.'}
                      </p>
                    </div>

                    {error ? (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                        <div className="flex items-start gap-2">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <div>
                            <p className="font-medium">{error}</p>
                            {duplicateTicket ? (
                              <Link
                                href={`${eventBasePath}/ingresso/${duplicateTicket.ticketToken}`}
                                className="mt-1.5 inline-flex items-center gap-1 font-bold text-rose-900 underline"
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

                    <div className="min-w-0">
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
            </div>
          </div>

          {/* Coluna Esquerda: Sobre o Evento + Resgate de Ingresso + Organizador */}
          <div className="order-2 space-y-6 lg:order-1 lg:col-span-7">
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs sm:p-7">
              <h2 className="text-lg font-bold text-zinc-900">
                Sobre o evento
              </h2>

              {evento.descricao ? (
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-zinc-700">
                  {evento.descricao}
                </p>
              ) : (
                <p className="mt-3 text-sm text-zinc-500">
                  Participe deste encontro promovido por {tenant.nome}. Confirme sua presença para garantir sua vaga.
                </p>
              )}

              <div className="mt-6 grid gap-3 rounded-xl border border-zinc-100 bg-zinc-50/80 p-4 text-xs text-zinc-600 sm:grid-cols-2">
                <div className="flex items-start gap-2.5">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[var(--theme-accent-ink)]" />
                  <div>
                    <p className="font-semibold text-zinc-900">Data e horário</p>
                    <p className="capitalize">
                      {dateLabel} às {timeLabel}
                    </p>
                  </div>
                </div>
                {evento.local ? (
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--theme-accent-ink)]" />
                    <div>
                      <p className="font-semibold text-zinc-900">Local</p>
                      <p>{evento.local}</p>
                    </div>
                  </div>
                ) : null}
                {evento.exigirCheckin ? (
                  <div className="flex items-start gap-2.5 sm:col-span-2">
                    <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-[var(--theme-accent-ink)]" />
                    <div>
                      <p className="font-semibold text-zinc-900">
                        Entrada com QR Code
                      </p>
                      <p>
                        Após confirmar sua inscrição, apresente o QR Code ou código curto na recepção do evento.
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>
            </section>

            {/* Resgate de Ingresso (sempre visível estilo "Já se inscreveu?") */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs sm:p-7 print:hidden">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-[var(--theme-accent-ink)]" />
                <h2 className="text-base font-bold text-zinc-900">
                  Já se inscreveu? Ver meu ingresso
                </h2>
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                Informe o WhatsApp usado na inscrição e seu primeiro nome ou código do ingresso para acessar seus comprovantes.
              </p>

              <form onSubmit={handleLookup} className="mt-4 space-y-3">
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
                  className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50"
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
                        className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm transition hover:border-zinc-400 hover:bg-white"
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
            </section>
          </div>
        </div>
      </div>

      {/* Barra fixa inferior no mobile (estilo Sympla) quando inscrição está aberta */}
      {!isClosed && !createdTicket ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 px-4 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] backdrop-blur-md lg:hidden print:hidden">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-900">
                Inscrição Gratuita
              </p>
              {vagasRestantes !== null ? (
                <p className="truncate text-[11px] text-emerald-700 font-medium">
                  {vagasRestantes} {vagasRestantes === 1 ? 'vaga restante' : 'vagas restantes'}
                </p>
              ) : (
                <p className="truncate text-[11px] text-zinc-500">
                  Garanta sua vaga
                </p>
              )}
            </div>
            <a
              href="#inscricao-box"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--site-accent)] px-4 py-2.5 text-xs font-bold text-[var(--site-accent-foreground)] shadow-sm"
            >
              <Ticket className="h-3.5 w-3.5" />
              Inscrever-se agora
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
