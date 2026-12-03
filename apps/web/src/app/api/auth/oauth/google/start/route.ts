import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function resolveBackendBaseUrl(): string | null {
  const raw =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  return trimmed || null;
}

function resolveFrontendOrigin(request: NextRequest): string | null {
  const rawHost =
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    request.headers.get('host')?.split(',')[0]?.trim();

  if (rawHost) {
    const rawProto =
      request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
      (rawHost.startsWith('localhost') || rawHost.startsWith('127.0.0.1')
        ? 'http'
        : 'https');
    return `${rawProto}://${rawHost}`;
  }

  return request.nextUrl.origin || null;
}

export async function GET(request: NextRequest) {
  const backendBase = resolveBackendBaseUrl();
  if (!backendBase) {
    return NextResponse.json(
      { message: 'API URL não configurada.' },
      { status: 503 },
    );
  }

  const upstreamUrl = new URL(`${backendBase}/api/auth/oauth/google/start`);
  const redirect = request.nextUrl.searchParams.get('redirect');
  const activationToken = request.nextUrl.searchParams.get('activationToken');

  if (redirect) {
    upstreamUrl.searchParams.set('redirect', redirect);
  }
  if (activationToken) {
    upstreamUrl.searchParams.set('activationToken', activationToken);
  }

  const forwardHeaders = new Headers();
  const frontendOrigin = resolveFrontendOrigin(request);
  if (frontendOrigin) {
    forwardHeaders.set('x-oneelo-oauth-origin', frontendOrigin);
  }

  const forwardedHost = request.headers.get('x-forwarded-host');
  if (forwardedHost) {
    forwardHeaders.set('x-forwarded-host', forwardedHost);
  }
  const forwardedProto = request.headers.get('x-forwarded-proto');
  if (forwardedProto) {
    forwardHeaders.set('x-forwarded-proto', forwardedProto);
  }
  const referer = request.headers.get('referer');
  if (referer) {
    forwardHeaders.set('referer', referer);
  }
  const cookie = request.headers.get('cookie');
  if (cookie) {
    forwardHeaders.set('cookie', cookie);
  }

  const upstreamRes = await fetch(upstreamUrl.toString(), {
    method: 'GET',
    headers: forwardHeaders,
    redirect: 'manual',
    cache: 'no-store',
  });

  const responseHeaders = new Headers();
  const location = upstreamRes.headers.get('location');
  if (location) {
    responseHeaders.set('location', location);
  }

  const setCookies =
    typeof upstreamRes.headers.getSetCookie === 'function'
      ? upstreamRes.headers.getSetCookie()
      : [];
  for (const cookieHeader of setCookies) {
    responseHeaders.append('set-cookie', cookieHeader);
  }

  if (upstreamRes.status >= 300 && upstreamRes.status < 400 && location) {
    return new NextResponse(null, {
      status: upstreamRes.status,
      headers: responseHeaders,
    });
  }

  const contentType = upstreamRes.headers.get('content-type');
  if (contentType) {
    responseHeaders.set('content-type', contentType);
  }

  return new NextResponse(upstreamRes.body, {
    status: upstreamRes.status,
    headers: responseHeaders,
  });
}
