import { isSafeAppRedirect } from './auth-redirect';
import { isReservedSlug, normalizeSlug } from './reserved-slugs';
import { extractHostname, getCanonicalAppOrigin } from './site-host';

const LEGACY_MIGRATION_DISMISSED_KEY = 'oneelo:legacy-migration-dismissed:v1';

const PUBLIC_EXACT_OR_PREFIX_ROUTES = [
  '/',
  '/comecar',
  '/signup',
  '/termos',
  '/terms',
  '/privacidade',
  '/privacy',
  '/join',
  '/validar-carteirinha',
];

function extractOriginHostname(originUrl: string): string {
  try {
    return extractHostname(new URL(originUrl).host);
  } catch {
    return extractHostname(originUrl);
  }
}

export function getLegacyAppHosts(canonicalOrigin = getCanonicalAppOrigin()): string[] {
  const raw =
    process.env.NEXT_PUBLIC_LEGACY_APP_HOSTS !== undefined
      ? process.env.NEXT_PUBLIC_LEGACY_APP_HOSTS
      : 'oneelo.vercel.app';
  const canonicalHost = extractOriginHostname(canonicalOrigin);

  const hosts = raw
    .split(',')
    .map((entry) => extractHostname(entry))
    .filter((host) => Boolean(host) && host !== canonicalHost);

  return Array.from(new Set(hosts));
}

export function shouldShowLegacyMigrationBanner(
  hostname: string | null | undefined,
  canonicalOrigin = getCanonicalAppOrigin(),
): boolean {
  const normalized = extractHostname(hostname);
  if (!normalized) return false;

  const canonicalHost = extractOriginHostname(canonicalOrigin);
  if (normalized === canonicalHost) return false;

  return getLegacyAppHosts(canonicalOrigin).includes(normalized);
}

function isPublicRoutePath(pathname: string): boolean {
  if (pathname === '/') return true;

  if (
    PUBLIC_EXACT_OR_PREFIX_ROUTES.some(
      (route) => route !== '/' && (pathname === route || pathname.startsWith(`${route}/`)),
    )
  ) {
    return true;
  }

  const firstSegment = pathname.replace(/^\/+/, '').split('/')[0] ?? '';
  if (!firstSegment) return false;

  return !isReservedSlug(firstSegment);
}

export function buildLegacyMigrationTargetUrl(params: {
  pathname: string;
  search?: string;
  canonicalOrigin?: string;
  cachedTenantSlug?: string | null;
}): string {
  const origin = (params.canonicalOrigin || getCanonicalAppOrigin()).replace(/\/+$/, '');
  const pathname = params.pathname || '/';
  const search = params.search ?? '';

  if (isPublicRoutePath(pathname)) {
    return `${origin}${pathname}${search}`;
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return `${origin}/admin/login`;
  }

  const cleanSlug = params.cachedTenantSlug ? normalizeSlug(params.cachedTenantSlug) : '';
  const hasValidSlug = Boolean(cleanSlug) && !isReservedSlug(cleanSlug);
  const fullPath = `${pathname}${search}`;
  const canKeepRedirect =
    !pathname.startsWith('/login') &&
    !pathname.startsWith('/activate') &&
    isSafeAppRedirect(fullPath);

  if (hasValidSlug) {
    const query = new URLSearchParams({ igreja: cleanSlug });
    if (canKeepRedirect) {
      query.set('redirect', fullPath);
    }
    return `${origin}/login?${query.toString()}`;
  }

  if (pathname.startsWith('/activate/')) {
    return `${origin}${pathname}${search}`;
  }

  if (canKeepRedirect) {
    const query = new URLSearchParams({ redirect: fullPath });
    return `${origin}/login?${query.toString()}`;
  }

  return `${origin}/login`;
}

export function isLegacyMigrationDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(LEGACY_MIGRATION_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissLegacyMigrationForSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(LEGACY_MIGRATION_DISMISSED_KEY, '1');
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}
