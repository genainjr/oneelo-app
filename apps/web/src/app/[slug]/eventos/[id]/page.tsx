import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getPublicEventDetail, getPublicSiteData } from '@/lib/api-website';
import { buildTenantBrandThemeStyle } from '@/lib/brand-theme';
import { isReservedSlug, normalizeSlug } from '@/lib/reserved-slugs';
import { getCanonicalAppOrigin } from '@/lib/site-host';
import { SiteHeader } from '@/components/public-site/site-header';
import { SiteFooter } from '@/components/public-site/site-footer';
import { hasAboutContent } from '@/components/public-site/site-about-section';
import { hasLocationContent } from '@/components/public-site/site-location-section';
import { PublicEventRegistrationClient } from '@/components/public-site/public-event-registration-client';

export const dynamic = 'force-dynamic';

async function resolveOriginInfo(): Promise<{
  origin: string;
  isCustomDomain: boolean;
}> {
  const headersList = await headers();
  const host =
    headersList.get('x-forwarded-host') ||
    headersList.get('host') ||
    'oneelo.com.br';
  const proto =
    headersList.get('x-forwarded-proto') ||
    (host.includes('localhost') ? 'http' : 'https');
  const isCustomDomain = Boolean(headersList.get('x-oneelo-custom-domain'));
  return { origin: `${proto}://${host}`, isCustomDomain };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}): Promise<Metadata> {
  const { slug, id } = await params;
  const cleanSlug = normalizeSlug(slug || '');
  if (!cleanSlug || !id || isReservedSlug(cleanSlug)) {
    return {};
  }

  const [{ origin, isCustomDomain }, detail] = await Promise.all([
    resolveOriginInfo(),
    getPublicEventDetail(cleanSlug, id),
  ]);

  if (!detail) {
    return {};
  }

  const encodedSlug = encodeURIComponent(detail.tenant.slug);
  const pageUrl = isCustomDomain
    ? `${origin}/eventos/${encodeURIComponent(detail.evento.id)}`
    : `${origin}/${encodedSlug}/eventos/${encodeURIComponent(detail.evento.id)}`;
  const ogFallback = isCustomDomain
    ? `${origin}/og`
    : `${origin}/${encodedSlug}/og`;
  const ogImage = detail.evento.bannerUrl || ogFallback;

  const description =
    detail.evento.descricao?.slice(0, 160) ||
    `Inscreva-se em ${detail.evento.titulo} na ${detail.tenant.nome}.`;

  return {
    title: `${detail.evento.titulo} | ${detail.tenant.nome}`,
    description,
    openGraph: {
      title: detail.evento.titulo,
      description,
      url: pageUrl,
      images: [{ url: ogImage }],
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: detail.evento.titulo,
      description,
      images: [ogImage],
    },
  };
}

export default async function PublicEventDetailPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  const cleanSlug = normalizeSlug(slug || '');

  if (!cleanSlug || !id || isReservedSlug(cleanSlug)) {
    notFound();
  }

  const [{ isCustomDomain }, detail, site] = await Promise.all([
    resolveOriginInfo(),
    getPublicEventDetail(cleanSlug, id),
    getPublicSiteData(cleanSlug),
  ]);

  if (!detail || !site) {
    notFound();
  }

  const basePath = isCustomDomain ? '' : undefined;
  const canonicalAppOrigin = isCustomDomain ? getCanonicalAppOrigin() : '/';
  const loginQuery = `igreja=${encodeURIComponent(site.tenant.slug)}`;
  const membersLoginHref = isCustomDomain
    ? `${canonicalAppOrigin}/login?${loginQuery}`
    : `/login?${loginQuery}`;
  const homeHref = basePath !== undefined ? basePath || '/' : `/${site.tenant.slug}`;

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
        <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6 lg:px-8 print:hidden">
          <Link
            href={homeHref}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-zinc-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para {site.tenant.nome}
          </Link>
        </div>

        <PublicEventRegistrationClient
          tenant={detail.tenant}
          evento={detail.evento}
          basePath={basePath}
        />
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
