import type { AuthUser } from '@/types';
import {
  TENANT_BRAND_COOKIE,
  buildClearTenantBrandCookieString,
  buildTenantBrandCookieString,
  parseTenantBrandCookie,
} from './tenant-brand-cookie';

export const TENANT_MANIFEST_REVISION = '5';
const TENANT_PWA_CACHE_KEY = 'oneelo:tenant-pwa-meta';
const INSTALLED_BRANDING_KEY_PREFIX = 'oneelo:pwa-installed-branding';

export function getInstalledBrandingVersion(pwaUpdatedAt?: string | null): string | null {
  return pwaUpdatedAt ? `${pwaUpdatedAt}:${TENANT_MANIFEST_REVISION}` : null;
}

export function markInstalledPwaBranding(input: {
  tenantId?: string | null;
  slug?: string | null;
  pwaUpdatedAt?: string | null;
}): void {
  if (typeof window === 'undefined') return;
  const version = getInstalledBrandingVersion(input.pwaUpdatedAt);
  if (!version) return;
  try {
    if (input.tenantId) {
      localStorage.setItem(`${INSTALLED_BRANDING_KEY_PREFIX}:${input.tenantId}`, version);
    }
    if (input.slug) {
      localStorage.setItem(`${INSTALLED_BRANDING_KEY_PREFIX}:slug:${input.slug}`, version);
    }
  } catch {
    // ignore storage errors
  }
}

export function readStoredInstalledPwaBrandingVersion(input: {
  tenantId?: string | null;
  slug?: string | null;
}): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const byTenantId = localStorage.getItem(
      `${INSTALLED_BRANDING_KEY_PREFIX}:${input.tenantId || 'oneelo'}`,
    );
    if (byTenantId !== null) return byTenantId;
    if (input.slug) {
      return localStorage.getItem(`${INSTALLED_BRANDING_KEY_PREFIX}:slug:${input.slug}`);
    }
    return null;
  } catch {
    return null;
  }
}

export function isInstalledPwaBrandingCurrent(input: {
  tenantId?: string | null;
  slug?: string | null;
  pwaUpdatedAt?: string | null;
}): boolean {
  if (typeof window === 'undefined') return false;
  const version = getInstalledBrandingVersion(input.pwaUpdatedAt);
  if (!version) return true;
  const storedVersion = readStoredInstalledPwaBrandingVersion(input);
  if (storedVersion === null) {
    // Em iOS Safari, o PWA instalado na Tela de Início inicia com localStorage isolado e vazio.
    // Registramos silenciosamente a versão atual na primeira abertura e não exibimos o banner.
    markInstalledPwaBranding(input);
    return true;
  }
  return storedVersion === version;
}

export interface LoginTenantFallbackInput {
  querySlug?: string | null;
  sourceParam?: string | null;
  isStandaloneDisplayMode?: boolean;
}

export function isStandalonePwaContext(sourceParam?: string | null): boolean {
  if (sourceParam === 'pwa') return true;
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const isDisplayStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  return Boolean(nav.standalone || isDisplayStandalone);
}

/**
 * Em navegador comum acessando `/login` diretamente (sem `?igreja=`), nao reutiliza o ultimo
 * tenant em cache; o fallback sem query string fica restrito ao contexto de PWA instalado.
 */
export function canUseCachedTenantOnLogin({
  querySlug,
  sourceParam,
  isStandaloneDisplayMode = false,
}: LoginTenantFallbackInput): boolean {
  return Boolean(
    querySlug?.trim() || sourceParam === 'pwa' || isStandaloneDisplayMode,
  );
}

export type TenantPwaBranding = Pick<
  NonNullable<AuthUser['tenant']>,
  | 'nome'
  | 'slug'
  | 'logoUrl'
  | 'pwaShortName'
  | 'pwaIconUrl'
  | 'pwaIconKey'
  | 'pwaUpdatedAt'
  | 'themePalette'
  | 'primaryColor'
>;

export function hasCustomTenantPwa(tenant?: TenantPwaBranding | null): boolean {
  return Boolean(
    tenant?.slug &&
      tenant.pwaShortName &&
      tenant.pwaIconUrl &&
      tenant.pwaIconKey &&
      tenant.pwaUpdatedAt,
  );
}

export function getTenantManifestHref(slug: string): string {
  return `/api/pwa/${encodeURIComponent(slug)}/manifest.webmanifest`;
}

export function getTenantAppleTouchIconHref(
  pwaIconUrl?: string | null,
  fallback = '/apple-touch-icon.png',
): string {
  return pwaIconUrl ? pwaIconUrl.replace(/icon-512\.png$/, 'icon-180.png') : fallback;
}

export function buildTenantPwaHeadMetadata(tenant?: TenantPwaBranding | null): {
  isCustomPwa: boolean;
  manifest: string;
  appTitle: string;
  iconUrl: string;
  appleIconUrl: string;
} {
  const isCustomPwa = hasCustomTenantPwa(tenant);
  const manifest = isCustomPwa
    ? getTenantManifestHref(tenant!.slug)
    : '/manifest.webmanifest';
  const iconUrl = isCustomPwa ? tenant!.pwaIconUrl! : '/icon-512.png';
  const appleIconUrl = isCustomPwa
    ? getTenantAppleTouchIconHref(tenant!.pwaIconUrl)
    : '/apple-touch-icon.png';
  const appTitle = isCustomPwa ? tenant!.pwaShortName!.trim() : 'One Elo';

  return {
    isCustomPwa,
    manifest,
    appTitle,
    iconUrl,
    appleIconUrl,
  };
}

function readTenantBrandCookieClient(): TenantPwaBranding | null {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const prefix = `${TENANT_BRAND_COOKIE}=`;
  const entries = document.cookie.split(';');
  for (const entry of entries) {
    const trimmed = entry.trim();
    if (trimmed.startsWith(prefix)) {
      return parseTenantBrandCookie(trimmed.slice(prefix.length));
    }
  }
  return null;
}

export function saveCachedTenantPwa(tenant?: TenantPwaBranding | null): void {
  if (typeof window === 'undefined' || !tenant?.slug) return;
  try {
    const existing = readCachedTenantPwa();
    const sameSlug = existing?.slug === tenant.slug;
    const resolveOptional = <K extends keyof TenantPwaBranding>(key: K) => {
      if (tenant[key] !== undefined) return tenant[key] ?? null;
      return sameSlug ? (existing?.[key] ?? null) : null;
    };
    const merged: TenantPwaBranding = {
      nome: tenant.nome,
      slug: tenant.slug,
      logoUrl: resolveOptional('logoUrl'),
      pwaShortName: resolveOptional('pwaShortName'),
      pwaIconUrl: resolveOptional('pwaIconUrl'),
      pwaIconKey: resolveOptional('pwaIconKey'),
      pwaUpdatedAt: resolveOptional('pwaUpdatedAt'),
      themePalette: resolveOptional('themePalette'),
      primaryColor: resolveOptional('primaryColor'),
    };
    localStorage.setItem(TENANT_PWA_CACHE_KEY, JSON.stringify(merged));
    if (typeof document !== 'undefined') {
      const cookieStr = buildTenantBrandCookieString(
        merged,
        window.location.protocol === 'https:',
      );
      if (cookieStr) {
        document.cookie = cookieStr;
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function readCachedTenantPwa(): TenantPwaBranding | null {
  if (typeof window === 'undefined') return null;
  const cookieBrand = readTenantBrandCookieClient();
  try {
    const raw = localStorage.getItem(TENANT_PWA_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TenantPwaBranding;
      if (
        cookieBrand &&
        cookieBrand.slug === parsed?.slug &&
        !hasCustomTenantPwa(parsed) &&
        hasCustomTenantPwa(cookieBrand)
      ) {
        return cookieBrand;
      }
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return cookieBrand;
}

export function clearCachedTenantPwa(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(TENANT_PWA_CACHE_KEY);
    if (typeof document !== 'undefined') {
      document.cookie = buildClearTenantBrandCookieString(
        window.location.protocol === 'https:',
      );
    }
  } catch {
    // ignore storage errors
  }
}

export function syncThemeColorMeta(themeColor: string): void {
  if (typeof document === 'undefined') return;

  let themeColorMeta = document.head.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (!themeColorMeta) {
    themeColorMeta = document.createElement('meta');
    themeColorMeta.name = 'theme-color';
    document.head.appendChild(themeColorMeta);
  }
  if (themeColorMeta.content !== themeColor) {
    themeColorMeta.content = themeColor;
  }
}

export function syncTenantPwaHead(tenant?: TenantPwaBranding | null): void {
  if (typeof document === 'undefined') return;

  const {
    isCustomPwa: customPwa,
    manifest: manifestHref,
    appTitle,
    appleIconUrl: appleIconHref,
  } = buildTenantPwaHeadMetadata(tenant);

  let manifestLink = document.head.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (!manifestLink) {
    manifestLink = document.createElement('link');
    manifestLink.rel = 'manifest';
    document.head.appendChild(manifestLink);
  }
  if (manifestLink.getAttribute('href') !== manifestHref) {
    manifestLink.setAttribute('href', manifestHref);
  }

  let appleIconLink = document.head.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (!appleIconLink) {
    appleIconLink = document.createElement('link');
    appleIconLink.rel = 'apple-touch-icon';
    appleIconLink.sizes = '180x180';
    appleIconLink.type = 'image/png';
    document.head.appendChild(appleIconLink);
  }
  if (appleIconLink.getAttribute('href') !== appleIconHref) {
    appleIconLink.setAttribute('href', appleIconHref);
  }

  let appleTitleMeta = document.head.querySelector<HTMLMetaElement>(
    'meta[name="apple-mobile-web-app-title"]',
  );
  if (!appleTitleMeta) {
    appleTitleMeta = document.createElement('meta');
    appleTitleMeta.name = 'apple-mobile-web-app-title';
    document.head.appendChild(appleTitleMeta);
  }
  if (appleTitleMeta.content !== appTitle) {
    appleTitleMeta.content = appTitle;
  }

  let appNameMeta = document.head.querySelector<HTMLMetaElement>(
    'meta[name="application-name"]',
  );
  if (!appNameMeta) {
    appNameMeta = document.createElement('meta');
    appNameMeta.name = 'application-name';
    document.head.appendChild(appNameMeta);
  }
  if (appNameMeta.content !== appTitle) {
    appNameMeta.content = appTitle;
  }

  syncThemeColorMeta(tenant ? '#09090b' : '#0f2f73');

  if (customPwa && tenant?.nome && !document.title.includes(tenant.nome)) {
    document.title = `${tenant.nome} | One Elo`;
  }
}

