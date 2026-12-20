import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { locales, defaultLocale, type Locale } from './i18n/config';
import { isPublicWebsitePath } from './lib/reserved-slugs';
import {
  extractHostname,
  getCanonicalAppOrigin,
  isCustomDomainAllowedPath,
  isSystemHost,
} from './lib/site-host';

const AUTH_COOKIE = 'access_token';
const LOCALE_COOKIE = 'NEXT_LOCALE';
const DOMAIN_CACHE_TTL_MS = 60_000;

interface DomainCacheEntry {
  slug: string | null;
  expiresAt: number;
}

const customDomainCache = new Map<string, DomainCacheEntry>();

function getMiddlewareApiBase(): string {
  return (
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:4001'
  );
}

async function resolveSlugForCustomDomain(hostname: string): Promise<string | null> {
  const now = Date.now();
  const cached = customDomainCache.get(hostname);
  if (cached && cached.expiresAt > now) {
    return cached.slug;
  }

  try {
    const res = await fetch(
      `${getMiddlewareApiBase()}/api/public/site/resolve?domain=${encodeURIComponent(hostname)}`,
      {
        signal: AbortSignal.timeout(1500),
      },
    );

    if (!res.ok) {
      customDomainCache.set(hostname, {
        slug: null,
        expiresAt: now + 15_000,
      });
      return null;
    }

    const data = (await res.json()) as { slug?: unknown };
    const slug =
      typeof data.slug === 'string' && data.slug.trim() ? data.slug.trim() : null;

    customDomainCache.set(hostname, {
      slug,
      expiresAt: now + DOMAIN_CACHE_TTL_MS,
    });
    return slug;
  } catch {
    return cached?.slug ?? null;
  }
}

const PUBLIC_PATHS = [
  '/',
  '/prototipo-app',
  '/signup',
  '/terms',
  '/privacy',
  '/comecar',
  '/termos',
  '/privacidade',
  '/login',
  '/activate',
  '/forgot-password',
  '/reset-password',
  '/locale',
  '/admin/login',
  '/validar-carteirinha',
  '/join',
];

function detectLocale(request: NextRequest): Locale {
  const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;
  if (cookieLocale && locales.includes(cookieLocale as Locale)) {
    return cookieLocale as Locale;
  }

  const acceptLang = request.headers.get('accept-language') || '';
  for (const locale of locales) {
    const lang = locale.toLowerCase();
    if (
      acceptLang.toLowerCase().includes(lang) ||
      acceptLang.toLowerCase().includes(lang.substring(0, 2))
    ) {
      return locale;
    }
  }

  return defaultLocale;
}

function decodeJwtRole(token: string): string | null {
  try {
    const payloadB64 = token.split('.')[1];
    if (!payloadB64) return null;
    const base64 = payloadB64.replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    const decoded = JSON.parse(json);
    return decoded.role ?? null;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = extractHostname(
    request.headers.get('x-forwarded-host') || request.headers.get('host'),
  );

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/og/') ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/.well-known') ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/sitemap.xml' ||
    pathname === '/robots.txt' ||
    pathname === '/sw.js' ||
    pathname === '/offline.html' ||
    /\.(?:jpg|jpeg|png|gif|svg|ico|webp|woff2?)$/.test(pathname)
  ) {
    return NextResponse.next();
  }

  if (host && !isSystemHost(host)) {
    if (isCustomDomainAllowedPath(pathname)) {
      const slug = await resolveSlugForCustomDomain(host);
      if (!slug) {
        return new NextResponse('Domínio não configurado ou inativo.', {
          status: 404,
        });
      }

      const rewrittenPath =
        pathname === '/' ? `/${slug}` : `/${slug}${pathname}`;
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = rewrittenPath;

      const requestHeaders = new Headers(request.headers);
      requestHeaders.set('x-oneelo-custom-domain', host);
      requestHeaders.set('x-oneelo-custom-slug', slug);

      return NextResponse.rewrite(rewriteUrl, {
        request: {
          headers: requestHeaders,
        },
      });
    }

    if (
      pathname === '/login' ||
      pathname.startsWith('/activate') ||
      pathname.startsWith('/dashboard') ||
      pathname.startsWith('/personal-panel') ||
      pathname.startsWith('/minhas-contribuicoes') ||
      pathname.startsWith('/admin') ||
      pathname.startsWith('/configuracoes')
    ) {
      const targetUrl = new URL(
        `${pathname}${request.nextUrl.search}`,
        getCanonicalAppOrigin(),
      );
      if (
        (pathname === '/login' ||
          pathname.startsWith('/dashboard') ||
          pathname.startsWith('/personal-panel') ||
          pathname.startsWith('/minhas-contribuicoes') ||
          pathname.startsWith('/configuracoes')) &&
        !targetUrl.searchParams.has('igreja') &&
        !targetUrl.searchParams.has('church')
      ) {
        const slug = await resolveSlugForCustomDomain(host);
        if (slug) {
          targetUrl.searchParams.set('igreja', slug);
        }
      }
      return NextResponse.redirect(targetUrl);
    }

    return new NextResponse('Página não encontrada neste domínio.', { status: 404 });
  }

  if (
    PUBLIC_PATHS.some((p) => pathname === p || (p !== '/' && pathname.startsWith(p))) ||
    isPublicWebsitePath(pathname)
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(AUTH_COOKIE)?.value;
  const requestedChurch =
    request.nextUrl.searchParams.get('igreja') ||
    request.nextUrl.searchParams.get('church');
  const sourceParam = request.nextUrl.searchParams.get('source');

  if (!token) {
    const isAdminRoute = pathname.startsWith('/admin');
    const loginUrl = new URL(isAdminRoute ? '/admin/login' : '/login', request.url);
    if (!isAdminRoute && requestedChurch) {
      loginUrl.searchParams.set('igreja', requestedChurch);
    }
    if (!isAdminRoute && sourceParam === 'pwa') {
      loginUrl.searchParams.set('source', 'pwa');
    }
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const nextWithChurchHeader = () => {
    if (!requestedChurch) {
      return NextResponse.next();
    }
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-oneelo-church-slug', requestedChurch);
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  };

  const role = decodeJwtRole(token);
  const isSuperAdmin = role === 'SUPER_ADMIN';
  const isBasic = role === 'BASIC';

  // SUPER_ADMIN fora de /admin → redireciona para o painel admin
  if (isSuperAdmin && !pathname.startsWith('/admin')) {
    return NextResponse.redirect(new URL('/admin', request.url));
  }

  // Usuário comum tentando acessar /admin → redireciona para a tela principal do perfil
  if (!isSuperAdmin && pathname.startsWith('/admin')) {
    return NextResponse.redirect(
      new URL(isBasic ? '/personal-panel' : '/dashboard', request.url),
    );
  }

  if (isBasic) {
    const blockedBasicPaths = [
      '/dashboard',
      '/membros',
      '/configuracoes',
      '/grupos/exportacao',
      '/integracoes',
    ];
    const allowedBasicPaths = ['/membros/visualizacao', '/configuracoes/notificacoes'];

    if (
      allowedBasicPaths.some(
        (path) => pathname === path || pathname.startsWith(`${path}/`),
      )
    ) {
      return nextWithChurchHeader();
    }

    const isBlocked = blockedBasicPaths.some(
      (path) => pathname === path || pathname.startsWith(`${path}/`),
    );

    if (isBlocked) {
      const personalPanelUrl = new URL('/personal-panel', request.url);
      if (requestedChurch) {
        personalPanelUrl.searchParams.set('igreja', requestedChurch);
      }
      return NextResponse.redirect(personalPanelUrl);
    }
  }

  const response = nextWithChurchHeader();

  if (!request.cookies.get(LOCALE_COOKIE)) {
    const locale = detectLocale(request);
    response.cookies.set(LOCALE_COOKIE, locale, {
      path: '/',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|\\.well-known/|manifest.webmanifest|sw.js|offline.html|api/|.*\\.(?:jpg|jpeg|png|gif|svg|ico|webp|woff2?)$).*)',
  ],
};
