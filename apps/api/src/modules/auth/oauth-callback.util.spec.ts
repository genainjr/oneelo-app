import {
  buildTrustedOAuthOrigins,
  resolveGoogleCallbackUrl,
  validateSignedGoogleCallbackUrl,
} from './oauth-callback.util';

describe('oauth-callback.util', () => {
  const defaultCallbackUrl = 'https://oneelo.com.br/api/auth/oauth/google/callback';
  const corsOrigin = 'https://oneelo.com.br, https://oneelo.vercel.app';

  it('monta allowlist com CORS_ORIGIN, GOOGLE_OAUTH_CALLBACK_URL e localhost fora de producao', () => {
    const prodOrigins = buildTrustedOAuthOrigins({
      corsOrigin,
      defaultCallbackUrl,
      nodeEnv: 'production',
    });
    expect(prodOrigins.has('https://oneelo.com.br')).toBe(true);
    expect(prodOrigins.has('https://oneelo.vercel.app')).toBe(true);
    expect(prodOrigins.has('http://localhost:3001')).toBe(false);

    const devOrigins = buildTrustedOAuthOrigins({
      corsOrigin,
      defaultCallbackUrl,
      nodeEnv: 'development',
    });
    expect(devOrigins.has('http://localhost:3001')).toBe(true);
  });

  it('prioriza x-oneelo-oauth-origin sobre x-forwarded-host do proxy Render', () => {
    const resolved = resolveGoogleCallbackUrl({
      defaultCallbackUrl,
      corsOrigin,
      nodeEnv: 'production',
      headers: {
        explicitOAuthOrigin: 'https://oneelo.vercel.app',
        forwardedHost: 'oneelo-api.onrender.com',
        forwardedProto: 'https',
      },
    });

    expect(resolved).toBe('https://oneelo.vercel.app/api/auth/oauth/google/callback');
  });

  it('resolve origem oficial via x-forwarded-host quando x-oneelo-oauth-origin nao estiver presente', () => {
    const resolved = resolveGoogleCallbackUrl({
      defaultCallbackUrl,
      corsOrigin,
      nodeEnv: 'production',
      headers: {
        forwardedHost: 'oneelo.com.br',
        forwardedProto: 'https',
      },
    });

    expect(resolved).toBe('https://oneelo.com.br/api/auth/oauth/google/callback');
  });

  it('usa Referer como fallback quando headers de host nao pertencem a allowlist ou estao ausentes', () => {
    const resolved = resolveGoogleCallbackUrl({
      defaultCallbackUrl,
      corsOrigin,
      nodeEnv: 'production',
      headers: {
        referer: 'https://oneelo.vercel.app/login?igreja=ccrv',
      },
    });

    expect(resolved).toBe('https://oneelo.vercel.app/api/auth/oauth/google/callback');
  });

  it('rejeita origem nao autorizada (incluindo preview arbitrario *.vercel.app) com fallback seguro', () => {
    const resolved = resolveGoogleCallbackUrl({
      defaultCallbackUrl,
      corsOrigin,
      nodeEnv: 'production',
      headers: {
        explicitOAuthOrigin: 'https://evil-preview-123.vercel.app',
        referer: 'https://attacker.com/login',
      },
    });

    expect(resolved).toBe(defaultCallbackUrl);
  });

  it('revalida callbackUrl assinado no state JWT contra a allowlist', () => {
    expect(
      validateSignedGoogleCallbackUrl({
        signedCallbackUrl: 'https://oneelo.vercel.app/api/auth/oauth/google/callback',
        defaultCallbackUrl,
        corsOrigin,
        nodeEnv: 'production',
      }),
    ).toBe('https://oneelo.vercel.app/api/auth/oauth/google/callback');

    expect(
      validateSignedGoogleCallbackUrl({
        signedCallbackUrl: 'https://evil.com/api/auth/oauth/google/callback',
        defaultCallbackUrl,
        corsOrigin,
        nodeEnv: 'production',
      }),
    ).toBe(defaultCallbackUrl);

    expect(
      validateSignedGoogleCallbackUrl({
        signedCallbackUrl: undefined,
        defaultCallbackUrl,
        corsOrigin,
        nodeEnv: 'production',
      }),
    ).toBe(defaultCallbackUrl);
  });
});
