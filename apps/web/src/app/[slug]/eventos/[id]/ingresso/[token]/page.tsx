import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { getPublicEventTicket, getPublicSiteData } from '@/lib/api-website';
import { buildTenantBrandThemeStyle } from '@/lib/brand-theme';
import { isReservedSlug, normalizeSlug } from '@/lib/reserved-slugs';
import { getCanonicalAppOrigin } from '@/lib/site-host';
import { SiteHeader } from '@/components/public-site/site-header';
import { SiteFooter } from '@/components/public-site/site-footer';
import { hasAboutContent } from '@/components/public-site/site-about-section';
import { hasLocationContent } from '@/components/public-site/site-location-section';
import { PublicTicketClient } from '@/components/public-site/public-ticket-client';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string; token: string }>;
}): Promise<Metadata> {
  const { slug, id, token } = await params;
  const cleanSlug = normalizeSlug(slug || '');
  if (!cleanSlug || !id || !token || isReservedSlug(cleanSlug)) {
    return {};
  }

  const ticketData = await getPublicEventTicket(cleanSlug, id, token);
  if (!ticketData) {
    return {};
  }

  return {
    title: `Ingresso ${ticketData.ticket.codigoConfirmacao} — ${ticketData.evento.titulo} | ${ticketData.tenant.nome}`,
    robots: { index: false, follow: false },
  };
}

export default async function PublicEventTicketPage({
  params,
}: {
  params: Promise<{ slug: string; id: string; token: string }>;
}) {
  const { slug, id, token } = await params;
  const cleanSlug = normalizeSlug(slug || '');
  if (!cleanSlug || !id || !token || isReservedSlug(cleanSlug)) {
    notFound();
  }

  const [headerStore, ticketData, site] = await Promise.all([
    headers(),
    getPublicEventTicket(cleanSlug, id, token),
    getPublicSiteData(cleanSlug),
  ]);

  if (!ticketData || !site) {
    notFound();
  }

  const isCustomDomain = Boolean(headerStore.get('x-oneelo-custom-domain'));
  const basePath = isCustomDomain ? '' : undefined;
  const canonicalAppOrigin = isCustomDomain ? getCanonicalAppOrigin() : '/';
  const loginQuery = `igreja=${encodeURIComponent(site.tenant.slug)}`;
  const membersLoginHref = isCustomDomain
    ? `${canonicalAppOrigin}/login?${loginQuery}`
    : `/login?${loginQuery}`;

  return (
    <div
      style={buildTenantBrandThemeStyle(site.tenant)}
      className="public-site-root flex min-h-screen flex-col overflow-x-clip bg-zinc-50"
    >
      <SiteHeader
        tenant={site.tenant}
        hasSchedules={site.schedules.length > 0}
        hasNews={site.news.length > 0}
        hasAbout={hasAboutContent(site.config)}
        hasLocation={hasLocationContent(site.tenant, site.config)}
        hasGiving={Boolean(site.pix)}
        hasEvents={(site.events ?? []).length > 0}
        basePath={basePath}
        membersLoginHref={membersLoginHref}
      />

      <main className="flex-1">
        <PublicTicketClient data={ticketData} basePath={basePath} />
      </main>

      <SiteFooter
        tenant={site.tenant}
        config={site.config}
        schedules={site.schedules}
        basePath={basePath}
        membersLoginHref={membersLoginHref}
        canonicalAppOrigin={canonicalAppOrigin}
        hasSchedules={site.schedules.length > 0}
        hasNews={site.news.length > 0}
        hasAbout={hasAboutContent(site.config)}
        hasLocation={hasLocationContent(site.tenant, site.config)}
      />
    </div>
  );
}
