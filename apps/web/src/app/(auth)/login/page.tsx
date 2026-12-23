import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { getPublicTenantInfoServer } from '@/components/public-site/join/tenant-public';
import {
  buildTenantPwaHeadMetadata,
  getTenantAppleTouchIconHref,
  getTenantManifestHref,
} from '@/lib/pwa-branding';
import { isReservedSlug, normalizeSlug } from '@/lib/reserved-slugs';
import { LoginClient } from './login-client';

interface LoginPageProps {
  searchParams: Promise<{
    igreja?: string | string[];
    church?: string | string[];
  }>;
}

function resolveRequestedSlug(raw?: string | string[]): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  const cleanSlug = normalizeSlug(value);
  if (!cleanSlug || isReservedSlug(cleanSlug)) return null;
  return cleanSlug;
}

export async function generateMetadata({ searchParams }: LoginPageProps): Promise<Metadata> {
  const headersList = await headers();
  if (headersList.get('x-oneelo-custom-domain')) {
    return {};
  }

  const params = await searchParams;
  const churchSlug = resolveRequestedSlug(params.igreja ?? params.church);
  if (!churchSlug) {
    return {
      manifest: '/manifest.webmanifest',
    };
  }

  const church = await getPublicTenantInfoServer(churchSlug);
  if (!church) {
    return {
      manifest: '/manifest.webmanifest',
    };
  }

  const pwaMeta = buildTenantPwaHeadMetadata(church);
  const appTitle = pwaMeta.isCustomPwa
    ? pwaMeta.appTitle
    : church.pwaShortName?.trim() || church.nome;
  const iconUrl = pwaMeta.isCustomPwa
    ? pwaMeta.iconUrl
    : church.pwaIconUrl || church.logoUrl || '/apple-touch-icon.png';
  const appleIconUrl = getTenantAppleTouchIconHref(church.pwaIconUrl, iconUrl);

  return {
    applicationName: appTitle,
    title: {
      absolute: `Área de Membros · ${church.nome}`,
    },
    description: `Acesse o portal de membros de ${church.nome}.`,
    manifest: pwaMeta.isCustomPwa
      ? pwaMeta.manifest
      : getTenantManifestHref(church.slug),
    appleWebApp: {
      capable: true,
      title: appTitle,
      statusBarStyle: 'default',
    },
    icons: {
      shortcut: iconUrl,
      icon: [{ url: iconUrl, type: 'image/png' }],
      apple: [{ url: appleIconUrl, sizes: '180x180', type: 'image/png' }],
    },
  };
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const churchSlug = resolveRequestedSlug(params.igreja ?? params.church);
  const initialChurch = churchSlug
    ? await getPublicTenantInfoServer(churchSlug)
    : null;

  return <LoginClient initialChurch={initialChurch} churchSlug={churchSlug} />;
}
