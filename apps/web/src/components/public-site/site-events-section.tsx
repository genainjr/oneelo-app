import Link from 'next/link';
import { ArrowRight, CalendarDays, MapPin, Ticket, Users } from 'lucide-react';
import type { PublicSiteEvent } from '@/lib/api-website';

interface SiteEventsSectionProps {
  slug: string;
  events: PublicSiteEvent[];
  basePath?: string;
}

export function SiteEventsSection({
  slug,
  events,
  basePath,
}: SiteEventsSectionProps) {
  if (!events || events.length === 0) {
    return null;
  }

  return (
    <section
      id="eventos"
      aria-labelledby="eventos-heading"
      className="border-b border-zinc-200 bg-zinc-50/70 py-14 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--theme-accent-soft-border)] bg-[var(--theme-accent-soft)] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[var(--theme-accent-ink)]">
            <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
            Inscrições Abertas
          </span>
          <h2
            id="eventos-heading"
            className="mt-3 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl"
          >
            Próximos Eventos
          </h2>
          <p className="mt-2 text-sm text-zinc-600 sm:text-base">
            Confira os eventos e encontros especiais da igreja e garanta sua vaga gratuitamente.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((evento) => {
            const eventHref =
              basePath !== undefined
                ? `${basePath}/eventos/${evento.id}`
                : `/${slug}/eventos/${evento.id}`;
            const start = new Date(evento.dataInicio);
            const dateStr = new Intl.DateTimeFormat('pt-BR', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              timeZone: 'America/Sao_Paulo',
            }).format(start);
            const timeStr = new Intl.DateTimeFormat('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'America/Sao_Paulo',
            }).format(start);
            const isFull =
              evento.vagasRestantes !== null && evento.vagasRestantes <= 0;

            return (
              <article
                key={evento.id}
                className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                {evento.bannerUrl ? (
                  <div className="aspect-[16/9] w-full overflow-hidden bg-zinc-100">
                    <img
                      src={evento.bannerUrl}
                      alt={evento.titulo}
                      className="h-full w-full object-cover object-top transition duration-300 group-hover:scale-105"
                    />
                  </div>
                ) : null}

                <div className="flex flex-1 flex-col p-5">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
                      <CalendarDays className="h-3.5 w-3.5 text-[var(--theme-accent-ink)]" />
                      {dateStr} · {timeStr}
                    </span>
                    {evento.vagasRestantes !== null ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                          isFull
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        <Users className="h-3 w-3" />
                        {isFull
                          ? 'Vagas esgotadas'
                          : `${evento.vagasRestantes} vagas`}
                      </span>
                    ) : null}
                  </div>

                  <h3 className="text-lg font-bold text-zinc-900">
                    {evento.titulo}
                  </h3>

                  {evento.descricao ? (
                    <p className="mt-1.5 line-clamp-2 text-sm text-zinc-600">
                      {evento.descricao}
                    </p>
                  ) : null}

                  {evento.local ? (
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-zinc-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{evento.local}</span>
                    </p>
                  ) : null}

                  <div className="mt-auto pt-4">
                    <Link
                      href={eventHref}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--site-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--site-accent-foreground)] transition hover:opacity-90"
                    >
                      <span>
                        {isFull || !evento.inscricoesAbertas
                          ? 'Ver detalhes / Meu ingresso'
                          : 'Inscrever-se gratuitamente'}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
