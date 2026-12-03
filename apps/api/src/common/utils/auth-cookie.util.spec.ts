import type { Request, Response } from 'express';
import { TENANT_BRAND_COOKIE, syncTenantBrandCookie } from './auth-cookie.util';

describe('syncTenantBrandCookie', () => {
  it('inclui pwaShortName, pwaIconKey e pwaUpdatedAt ISO no cookie de marca', () => {
    const cookie = jest.fn();
    const res = { cookie } as unknown as Response;
    const req = { headers: { 'x-forwarded-proto': 'https' } } as unknown as Request;

    syncTenantBrandCookie(res, req, {
      slug: 'ccrv',
      nome: 'Comunidade Cristã Resgate de Vida',
      logoUrl: 'https://cdn.example.com/logo.png',
      pwaShortName: 'CCRV',
      pwaIconUrl: 'https://cdn.example.com/tenants/t1/pwa/v1/icon-512.png',
      pwaIconKey: 'tenants/t1/pwa/v1/icon-512.png',
      pwaUpdatedAt: new Date('2026-07-18T12:00:00.000Z'),
      themePalette: 'royal-blue',
      primaryColor: '#1d4ed8',
    });

    expect(cookie).toHaveBeenCalledTimes(1);
    const [cookieName, rawPayload, options] = cookie.mock.calls[0];
    expect(cookieName).toBe(TENANT_BRAND_COOKIE);
    expect(JSON.parse(rawPayload)).toEqual({
      slug: 'ccrv',
      nome: 'Comunidade Cristã Resgate de Vida',
      logoUrl: 'https://cdn.example.com/logo.png',
      pwaShortName: 'CCRV',
      pwaIconUrl: 'https://cdn.example.com/tenants/t1/pwa/v1/icon-512.png',
      pwaIconKey: 'tenants/t1/pwa/v1/icon-512.png',
      pwaUpdatedAt: '2026-07-18T12:00:00.000Z',
      themePalette: 'royal-blue',
      primaryColor: '#1d4ed8',
    });
    expect(options).toMatchObject({
      httpOnly: false,
      secure: true,
      sameSite: 'lax',
      path: '/',
    });
  });

  it('nao escreve cookie quando slug ou nome estiverem ausentes', () => {
    const cookie = jest.fn();
    const res = { cookie } as unknown as Response;
    const req = { headers: {} } as unknown as Request;

    syncTenantBrandCookie(res, req, { slug: 'ccrv', nome: null });

    expect(cookie).not.toHaveBeenCalled();
  });
});
