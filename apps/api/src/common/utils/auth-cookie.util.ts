import type { Request, Response } from 'express';
import { parseDurationToMilliseconds } from '../../modules/auth/auth-session';

export const TENANT_BRAND_COOKIE = 'oneelo_tenant_brand';
export const TENANT_BRAND_COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export interface TenantBrandCookieSource {
  slug?: string | null;
  nome?: string | null;
  logoUrl?: string | null;
  pwaShortName?: string | null;
  pwaIconUrl?: string | null;
  pwaIconKey?: string | null;
  pwaUpdatedAt?: Date | string | null;
  themePalette?: string | null;
  primaryColor?: string | null;
}

export function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (Array.isArray(forwardedProto)) {
    return req.secure || forwardedProto.includes('https');
  }
  return req.secure || forwardedProto === 'https';
}

export function setAccessTokenCookie(
  res: Response,
  req: Request,
  accessToken: string,
  expiresIn: string,
): void {
  res.cookie('access_token', accessToken, {
    httpOnly: true,
    secure: isHttpsRequest(req),
    sameSite: 'lax',
    maxAge: parseDurationToMilliseconds(expiresIn),
  });
}

export function syncTenantBrandCookie(
  res: Response,
  req: Request,
  tenant?: TenantBrandCookieSource | null,
): void {
  if (!tenant?.slug || !tenant?.nome) {
    return;
  }

  const normalizedPwaUpdatedAt =
    tenant.pwaUpdatedAt instanceof Date
      ? tenant.pwaUpdatedAt.toISOString()
      : typeof tenant.pwaUpdatedAt === 'string' && tenant.pwaUpdatedAt.trim()
        ? tenant.pwaUpdatedAt.trim()
        : null;

  const payload = JSON.stringify({
    slug: tenant.slug,
    nome: tenant.nome,
    logoUrl: tenant.logoUrl ?? null,
    pwaShortName: tenant.pwaShortName ?? null,
    pwaIconUrl: tenant.pwaIconUrl ?? null,
    pwaIconKey: tenant.pwaIconKey ?? null,
    pwaUpdatedAt: normalizedPwaUpdatedAt,
    themePalette: tenant.themePalette ?? null,
    primaryColor: tenant.primaryColor ?? null,
  });

  res.cookie(TENANT_BRAND_COOKIE, payload, {
    httpOnly: false,
    secure: isHttpsRequest(req),
    sameSite: 'lax',
    maxAge: TENANT_BRAND_COOKIE_MAX_AGE_MS,
    path: '/',
  });
}

export function clearTenantBrandCookie(res: Response): void {
  res.clearCookie(TENANT_BRAND_COOKIE, { path: '/' });
}
