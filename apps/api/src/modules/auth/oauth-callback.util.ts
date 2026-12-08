const GOOGLE_CALLBACK_PATH = '/api/auth/oauth/google/callback';

export interface OAuthOriginHeaders {
  explicitOAuthOrigin?: string;
  forwardedHost?: string;
  forwardedProto?: string;
  host?: string;
  referer?: string;
}

function tryParseOrigin(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function firstHeaderValue(raw?: string): string | undefined {
  const first = raw?.split(',')[0]?.trim();
  return first || undefined;
}

export function buildTrustedOAuthOrigins(params: {
  corsOrigin?: string;
  defaultCallbackUrl: string;
  nodeEnv?: string;
}): Set<string> {
  const origins = new Set<string>();

  const defaultOrigin = tryParseOrigin(params.defaultCallbackUrl);
  if (defaultOrigin) {
    origins.add(defaultOrigin);
  }

  for (const entry of (params.corsOrigin ?? '').split(',')) {
    const origin = tryParseOrigin(entry);
    if (origin) {
      origins.add(origin);
    }
  }

  if (params.nodeEnv !== 'production') {
    origins.add('http://localhost:3001');
    origins.add('http://localhost:3000');
  }

  return origins;
}

export function resolveGoogleCallbackUrl(params: {
  defaultCallbackUrl: string;
  corsOrigin?: string;
  nodeEnv?: string;
  headers?: OAuthOriginHeaders;
}): string {
  const trustedOrigins = buildTrustedOAuthOrigins(params);
  if (!params.headers) {
    return params.defaultCallbackUrl;
  }

  const candidates: Array<string | null> = [];
  candidates.push(tryParseOrigin(firstHeaderValue(params.headers.explicitOAuthOrigin)));

  const forwardedHost = firstHeaderValue(params.headers.forwardedHost);
  if (forwardedHost) {
    const proto =
      firstHeaderValue(params.headers.forwardedProto) ??
      (forwardedHost.startsWith('localhost') || forwardedHost.startsWith('127.0.0.1')
        ? 'http'
        : 'https');
    candidates.push(tryParseOrigin(`${proto}://${forwardedHost}`));
  }

  const host = firstHeaderValue(params.headers.host);
  if (host) {
    const proto =
      firstHeaderValue(params.headers.forwardedProto) ??
      (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https');
    candidates.push(tryParseOrigin(`${proto}://${host}`));
  }

  candidates.push(tryParseOrigin(params.headers.referer));

  for (const candidate of candidates) {
    if (candidate && trustedOrigins.has(candidate)) {
      return `${candidate}${GOOGLE_CALLBACK_PATH}`;
    }
  }

  return params.defaultCallbackUrl;
}

export function validateSignedGoogleCallbackUrl(params: {
  signedCallbackUrl?: string;
  defaultCallbackUrl: string;
  corsOrigin?: string;
  nodeEnv?: string;
}): string {
  const raw = params.signedCallbackUrl?.trim();
  if (!raw) {
    return params.defaultCallbackUrl;
  }

  try {
    const parsed = new URL(raw);
    const trustedOrigins = buildTrustedOAuthOrigins(params);
    if (
      trustedOrigins.has(parsed.origin) &&
      parsed.pathname === GOOGLE_CALLBACK_PATH
    ) {
      return `${parsed.origin}${GOOGLE_CALLBACK_PATH}`;
    }
  } catch {
    return params.defaultCallbackUrl;
  }

  return params.defaultCallbackUrl;
}
