export const TENANT_BRAND_COOKIE = 'oneelo_tenant_brand';
export const TENANT_BRAND_COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export interface TenantBrandSnapshot {
  slug: string;
  nome: string;
  logoUrl?: string | null;
  pwaShortName?: string | null;
  pwaIconUrl?: string | null;
  pwaIconKey?: string | null;
  pwaUpdatedAt?: string | null;
  themePalette?: string | null;
  primaryColor?: string | null;
}

function normalizeOptionalString(value: unknown, trimValue = true): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimValue ? trimmed : value;
}

export function normalizeTenantBrandSnapshot(
  tenant?: Partial<TenantBrandSnapshot> | null,
): TenantBrandSnapshot | null {
  if (!tenant || typeof tenant.slug !== 'string' || typeof tenant.nome !== 'string') {
    return null;
  }

  const slug = tenant.slug.trim();
  const nome = tenant.nome.trim();
  if (!slug || !nome) {
    return null;
  }

  return {
    slug,
    nome,
    logoUrl: normalizeOptionalString(tenant.logoUrl, false),
    pwaShortName: normalizeOptionalString(tenant.pwaShortName),
    pwaIconUrl: normalizeOptionalString(tenant.pwaIconUrl, false),
    pwaIconKey: normalizeOptionalString(tenant.pwaIconKey),
    pwaUpdatedAt: normalizeOptionalString(tenant.pwaUpdatedAt),
    themePalette: normalizeOptionalString(tenant.themePalette),
    primaryColor: normalizeOptionalString(tenant.primaryColor),
  };
}

export function serializeTenantBrandCookie(
  tenant?: Partial<TenantBrandSnapshot> | null,
): string | null {
  const snapshot = normalizeTenantBrandSnapshot(tenant);
  if (!snapshot) return null;
  return JSON.stringify(snapshot);
}

export function parseTenantBrandCookie(raw?: string | null): TenantBrandSnapshot | null {
  if (!raw || typeof raw !== 'string') return null;

  const trimmed = raw.trim();
  if (!trimmed) return null;

  const candidates = [trimmed];
  if (trimmed.includes('%')) {
    try {
      const decoded = decodeURIComponent(trimmed);
      if (decoded !== trimmed) {
        candidates.unshift(decoded);
      }
    } catch {
      // Ignore invalid URI sequences
    }
  }

  for (const candidate of candidates) {
    if (!candidate.startsWith('{')) continue;
    try {
      const parsed = JSON.parse(candidate) as Partial<TenantBrandSnapshot>;
      const normalized = normalizeTenantBrandSnapshot(parsed);
      if (normalized) return normalized;
    } catch {
      // Try next candidate
    }
  }

  return null;
}

export function buildTenantBrandCookieString(
  tenant?: Partial<TenantBrandSnapshot> | null,
  isHttps = false,
): string | null {
  const serialized = serializeTenantBrandCookie(tenant);
  if (!serialized) return null;

  const parts = [
    `${TENANT_BRAND_COOKIE}=${encodeURIComponent(serialized)}`,
    'Path=/',
    `Max-Age=${TENANT_BRAND_COOKIE_MAX_AGE_SECONDS}`,
    'SameSite=Lax',
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearTenantBrandCookieString(isHttps = false): string {
  const parts = [
    `${TENANT_BRAND_COOKIE}=`,
    'Path=/',
    'Max-Age=0',
    'SameSite=Lax',
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}
