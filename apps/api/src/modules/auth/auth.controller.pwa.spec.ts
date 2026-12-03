import { Role } from '@prisma/client';
import type { Request, Response } from 'express';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { TENANT_BRAND_COOKIE } from '../../common/utils/auth-cookie.util';
import type { JwtPayload } from '../../common/types/jwt-payload.interface';
import { AuthController } from './auth.controller';

describe('AuthController tenant PWA routes', () => {
  const authService = {
    updateTenantPwaSettings: jest.fn(),
    updateTenantPwaIcon: jest.fn(),
    removeTenantPwaIcon: jest.fn(),
    updateTenantTheme: jest.fn(),
  };
  const controller = new AuthController(authService as never, {} as never);
  const user: JwtPayload = {
    sub: 'admin-a',
    email: 'admin@example.com',
    role: Role.ADMIN,
    tenantId: 'tenant-a',
  };
  const request = { headers: {}, ip: '127.0.0.1' } as Request;

  beforeEach(() => jest.clearAllMocks());

  it.each([
    'updateTenantPwaSettings',
    'updateTenantPwaIcon',
    'removeTenantPwaIcon',
    'updateTenantTheme',
  ] as const)('exige role ADMIN em %s', (method) => {
    expect(Reflect.getMetadata(ROLES_KEY, controller[method])).toEqual([Role.ADMIN]);
  });

  it('usa o tenant da sessao ao salvar tema personalizado', async () => {
    authService.updateTenantTheme.mockResolvedValue({
      themePalette: 'royal-blue',
      primaryColor: '#1d4ed8',
    });

    await controller.updateTenantTheme(
      user,
      { themePalette: 'royal-blue', primaryColor: '#1d4ed8' },
      request,
    );

    expect(authService.updateTenantTheme).toHaveBeenCalledWith(
      'tenant-a',
      { themePalette: 'royal-blue', primaryColor: '#1d4ed8' },
      'admin-a',
      '127.0.0.1',
    );
  });

  it('usa o tenant da sessao ao salvar o nome curto', async () => {
    authService.updateTenantPwaSettings.mockResolvedValue({});

    await controller.updateTenantPwaSettings(user, { shortName: 'CCRV' }, request);

    expect(authService.updateTenantPwaSettings).toHaveBeenCalledWith(
      'tenant-a',
      { shortName: 'CCRV' },
      'admin-a',
      '127.0.0.1',
    );
  });

  it('usa o tenant da sessao no upload e na remocao', async () => {
    const file = {
      originalname: 'icon.png',
    } as Parameters<AuthController['updateTenantPwaIcon']>[1];
    authService.updateTenantPwaIcon.mockResolvedValue({});
    authService.removeTenantPwaIcon.mockResolvedValue({});

    await controller.updateTenantPwaIcon(user, file, request);
    await controller.removeTenantPwaIcon(user, request);

    expect(authService.updateTenantPwaIcon).toHaveBeenCalledWith(
      'tenant-a',
      file,
      'admin-a',
      '127.0.0.1',
    );
    expect(authService.removeTenantPwaIcon).toHaveBeenCalledWith(
      'tenant-a',
      'admin-a',
      '127.0.0.1',
    );
  });

  it('atualiza o cookie oneelo_tenant_brand ao alterar PWA settings ou icone', async () => {
    const cookie = jest.fn();
    const res = { cookie } as unknown as Response;
    const pwaUpdatedAt = new Date('2026-07-18T12:00:00.000Z');
    authService.updateTenantPwaSettings.mockResolvedValue({
      slug: 'ccrv',
      nome: 'Comunidade Cristã',
      pwaShortName: 'CCRV',
      pwaIconUrl: 'https://cdn.example.com/tenants/a/pwa/v1/icon-512.png',
      pwaIconKey: 'tenants/a/pwa/v1/icon-512.png',
      pwaUpdatedAt,
    });

    await controller.updateTenantPwaSettings(
      user,
      { shortName: 'CCRV' },
      request,
      res,
    );

    expect(cookie).toHaveBeenCalledWith(
      TENANT_BRAND_COOKIE,
      expect.stringContaining('"pwaShortName":"CCRV"'),
      expect.objectContaining({ path: '/' }),
    );
  });
});
