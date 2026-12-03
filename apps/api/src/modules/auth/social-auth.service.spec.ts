import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthProvider, Role, UserStatus } from '@prisma/client';
import { SocialAuthService } from './social-auth.service';

describe('SocialAuthService — callback dinâmico Google OAuth', () => {
  const jwtService = new JwtService({ secret: 'test-jwt-secret' });

  const envMap: Record<string, string> = {
    GOOGLE_OAUTH_CLIENT_ID: 'google-client-id',
    GOOGLE_OAUTH_CLIENT_SECRET: 'google-client-secret',
    GOOGLE_OAUTH_CALLBACK_URL: 'https://oneelo.com.br/api/auth/oauth/google/callback',
    CORS_ORIGIN: 'https://oneelo.com.br,https://oneelo.vercel.app',
    NODE_ENV: 'production',
    JWT_SECRET: 'test-jwt-secret',
  };

  const configService = {
    get: jest.fn((key: string) => envMap[key]),
  } as unknown as ConfigService;

  const prisma = {
    userAuthProvider: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  } as any;

  let service: SocialAuthService;
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new SocialAuthService(prisma, jwtService, configService);
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('emite authorizationUrl e state JWT com callbackUrl dinâmico da origem legada permitida', async () => {
    const start = await service.createGoogleAuthorizationUrl('/personal-panel', undefined, {
      explicitOAuthOrigin: 'https://oneelo.vercel.app',
      forwardedHost: 'oneelo-api.onrender.com',
    });

    const url = new URL(start.authorizationUrl);
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://oneelo.vercel.app/api/auth/oauth/google/callback',
    );

    const decoded = await jwtService.verifyAsync<{
      callbackUrl?: string;
      redirectPath: string;
      provider: AuthProvider;
    }>(start.stateToken, { secret: 'test-jwt-secret' });

    expect(decoded.callbackUrl).toBe(
      'https://oneelo.vercel.app/api/auth/oauth/google/callback',
    );
    expect(decoded.redirectPath).toBe('/personal-panel');
    expect(decoded.provider).toBe(AuthProvider.GOOGLE);
  });

  it('troca o code no Google usando exatamente o callbackUrl assinado no state JWT', async () => {
    const start = await service.createGoogleAuthorizationUrl('/personal-panel', undefined, {
      explicitOAuthOrigin: 'https://oneelo.vercel.app',
    });

    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: 'google-access-token' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          sub: 'google-sub-123',
          email: 'membro@igreja.com',
          email_verified: true,
          name: 'Membro Teste',
        }),
      });
    global.fetch = fetchMock as unknown as typeof fetch;

    prisma.userAuthProvider.findUnique.mockResolvedValue({
      id: 'uap-1',
      ativo: true,
      user: {
        id: 'user-1',
        nome: 'Membro Teste',
        email: 'membro@igreja.com',
        role: Role.BASIC,
        status: UserStatus.ACTIVE,
        ativo: true,
        memberId: 'mem-1',
        tenantId: 'tenant-1',
        onboardingCompletedAt: new Date(),
        tenant: {
          id: 'tenant-1',
          nome: 'CCRV',
          slug: 'ccrv',
          ativo: true,
        },
      },
    });
    prisma.userAuthProvider.update.mockResolvedValue({});
    prisma.auditLog.create.mockResolvedValue({});

    const result = await service.handleGoogleCallback(
      'auth-code-xyz',
      start.stateToken,
      start.stateToken,
      '127.0.0.1',
    );

    expect(result.status).toBe('authenticated');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const tokenCallBody = fetchMock.mock.calls[0][1]?.body as URLSearchParams;
    expect(tokenCallBody.get('redirect_uri')).toBe(
      'https://oneelo.vercel.app/api/auth/oauth/google/callback',
    );
  });
});
