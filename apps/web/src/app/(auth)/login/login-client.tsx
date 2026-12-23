'use client';

import { useState, useEffect, useSyncExternalStore, FormEvent, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, LogIn, Smartphone, UserPlus, X } from 'lucide-react';
import { api, HttpError } from '@/lib/api';
import { getPostLoginTarget, isSafeAppRedirect } from '@/lib/auth-redirect';
import {
  type BeforeInstallPromptEvent,
  getIosInstallInstruction,
  isIOSDevice,
  isStandaloneMode,
} from '@/lib/pwa-install';
import {
  canUseCachedTenantOnLogin,
  clearCachedTenantPwa,
  isStandalonePwaContext,
  markInstalledPwaBranding,
  readCachedTenantPwa,
  saveCachedTenantPwa,
  syncTenantPwaHead,
  syncThemeColorMeta,
} from '@/lib/pwa-branding';
import { AuthUser } from '@/types';
import { buildTenantBrandThemeStyle } from '@/lib/brand-theme';
import { SmartLoginIdentifierInput } from '@/components/app/smart-login-identifier-input';
import { ChurchBrandMark } from '@/components/public-site/church-brand-mark';
import type { PublicTenantInfo } from '@/components/public-site/join/tenant-public';

interface LoginResponse {
  user: AuthUser;
}

interface LoginClientProps {
  initialChurch?: PublicTenantInfo | null;
  churchSlug?: string | null;
}

function SiteNavigationLink({
  href,
  isExternal,
  className,
  children,
}: {
  href: string;
  isExternal: boolean;
  className: string;
  children: React.ReactNode;
}) {
  if (isExternal) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

function subscribeToEmpty() {
  return () => {};
}

function LoginForm({ initialChurch = null, churchSlug = null }: LoginClientProps) {
  const t = useTranslations('auth.login');
  const searchParams = useSearchParams();
  const redirect = searchParams.get('redirect');
  const querySlug = searchParams.get('igreja') || searchParams.get('church') || churchSlug;
  const sourceParam = searchParams.get('source');
  const isHydrated = useSyncExternalStore(
    subscribeToEmpty,
    () => true,
    () => false,
  );
  const [fetchedChurchState, setFetchedChurchState] = useState<{
    slug: string;
    church: PublicTenantInfo;
  } | null>(null);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isAppInstalled, setIsAppInstalled] = useState(false);
  const [showIosInstallTip, setShowIosInstallTip] = useState(false);

  const isStandalonePwa = isHydrated && isStandalonePwaContext(sourceParam);
  const isRealStandalone = isHydrated && isStandaloneMode();
  const isIos = isHydrated && isIOSDevice();
  const canInstallApp =
    isHydrated &&
    !isRealStandalone &&
    !isAppInstalled &&
    (deferredInstallPrompt !== null || isIos);

  const allowCachedFallback =
    isHydrated &&
    canUseCachedTenantOnLogin({
      querySlug,
      sourceParam,
      isStandaloneDisplayMode: isStandalonePwa,
    });
  const cachedBrand = !initialChurch && allowCachedFallback ? readCachedTenantPwa() : null;
  const matchingCachedChurch: PublicTenantInfo | null =
    cachedBrand && (!querySlug || cachedBrand.slug === querySlug)
      ? {
          nome: cachedBrand.nome,
          slug: cachedBrand.slug,
          logoUrl: cachedBrand.logoUrl || cachedBrand.pwaIconUrl || null,
          pwaShortName: cachedBrand.pwaShortName ?? null,
          pwaIconUrl: cachedBrand.pwaIconUrl || null,
          pwaIconKey: cachedBrand.pwaIconKey ?? null,
          pwaUpdatedAt: cachedBrand.pwaUpdatedAt ?? null,
          themePalette: cachedBrand.themePalette ?? null,
          primaryColor: cachedBrand.primaryColor ?? null,
        }
      : null;
  const targetSlug = !initialChurch && allowCachedFallback ? querySlug || cachedBrand?.slug || null : null;
  const church =
    initialChurch ??
    (targetSlug && fetchedChurchState?.slug === targetSlug ? fetchedChurchState.church : null) ??
    matchingCachedChurch;

  useEffect(() => {
    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setDeferredInstallPrompt(event as BeforeInstallPromptEvent);
    }

    function handleAppInstalled() {
      setDeferredInstallPrompt(null);
      setIsAppInstalled(true);
      setShowIosInstallTip(false);
      markInstalledPwaBranding({
        slug: church?.slug,
        pwaUpdatedAt: church?.pwaUpdatedAt,
      });
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [church?.slug, church?.pwaUpdatedAt]);

  async function handleInstallAppClick() {
    if (deferredInstallPrompt) {
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsAppInstalled(true);
        markInstalledPwaBranding({
          slug: church?.slug,
          pwaUpdatedAt: church?.pwaUpdatedAt,
        });
      }
      setDeferredInstallPrompt(null);
      return;
    }

    if (isIos) {
      setShowIosInstallTip((prev) => !prev);
    }
  }

  useEffect(() => {
    if (initialChurch) {
      const snapshot = {
        nome: initialChurch.nome,
        slug: initialChurch.slug,
        logoUrl: initialChurch.logoUrl ?? null,
        pwaShortName: initialChurch.pwaShortName ?? null,
        pwaIconUrl: initialChurch.pwaIconUrl ?? null,
        pwaIconKey: initialChurch.pwaIconKey ?? null,
        pwaUpdatedAt: initialChurch.pwaUpdatedAt ?? null,
        themePalette: initialChurch.themePalette ?? null,
        primaryColor: initialChurch.primaryColor ?? null,
      };
      saveCachedTenantPwa(snapshot);
      syncTenantPwaHead(readCachedTenantPwa() ?? snapshot);
      return;
    }

    const canUseCache = canUseCachedTenantOnLogin({
      querySlug,
      sourceParam,
      isStandaloneDisplayMode: isStandalonePwaContext(sourceParam),
    });

    if (!canUseCache) {
      syncTenantPwaHead(null);
      return;
    }

    const cached = readCachedTenantPwa();
    const resolvedTargetSlug = querySlug || cached?.slug || null;

    if (cached && (!querySlug || cached.slug === querySlug)) {
      syncTenantPwaHead(cached);
    }

    if (!resolvedTargetSlug) {
      syncTenantPwaHead(null);
      return;
    }

    let active = true;
    api
      .get<PublicTenantInfo>(`/api/public/tenants/${encodeURIComponent(resolvedTargetSlug)}`)
      .then((info) => {
        if (!active || !info) return;
        setFetchedChurchState({ slug: resolvedTargetSlug, church: info });
        saveCachedTenantPwa({
          nome: info.nome,
          slug: info.slug,
          logoUrl: info.logoUrl ?? null,
          pwaShortName: info.pwaShortName ?? null,
          pwaIconUrl: info.pwaIconUrl ?? null,
          pwaIconKey: info.pwaIconKey ?? null,
          pwaUpdatedAt: info.pwaUpdatedAt ?? null,
          themePalette: info.themePalette ?? null,
          primaryColor: info.primaryColor ?? null,
        });
        syncTenantPwaHead(readCachedTenantPwa());
      })
      .catch(() => {
        // Mantém fallback em cache se disponível
      });

    return () => {
      active = false;
    };
  }, [initialChurch, querySlug, sourceParam]);

  const resolvedSlug = church?.slug || querySlug;
  const isChurchBranded = Boolean(church || resolvedSlug);

  useEffect(() => {
    syncThemeColorMeta(isChurchBranded ? '#09090b' : '#0f2f73');
  }, [isChurchBranded]);

  const [identificador, setIdentificador] = useState('');
  const [senha, setSenha] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await api.post<LoginResponse>('/api/auth/login', {
        identificador,
        senha,
      });
      if (response.user?.tenant) {
        saveCachedTenantPwa(response.user.tenant);
      } else if (response.user?.role === 'SUPER_ADMIN') {
        clearCachedTenantPwa();
      } else if (church) {
        saveCachedTenantPwa({
          nome: church.nome,
          slug: church.slug,
          logoUrl: church.logoUrl ?? null,
          pwaIconUrl: church.pwaIconUrl ?? null,
          themePalette: church.themePalette ?? null,
          primaryColor: church.primaryColor ?? null,
        });
      }
      const target = getPostLoginTarget(response.user, redirect);
      window.location.href = target;
    } catch (err) {
      if (err instanceof HttpError) {
        if (err.status === 403 && err.data.code === 'ACCOUNT_PENDING_ACTIVATION') {
          setError(
            typeof err.data.message === 'string'
              ? err.data.message
              : 'Sua conta ainda não foi ativada. Acesse o link de ativação enviado para você ou solicite um novo link ao administrador.',
          );
        } else if (err.status === 403 && err.data.code === 'ACCOUNT_DISABLED') {
          setError(
            typeof err.data.message === 'string'
              ? err.data.message
              : 'Sua conta está desativada. Entre em contato com o administrador para solicitar a reativação.',
          );
        } else if (err.status === 401) {
          setError(t('errorInvalid'));
        } else if (err.status === 429) {
          setError(t('errorRateLimit'));
        } else {
          setError(t('errorServer'));
        }
      } else {
        setError(t('errorConnection'));
      }
    } finally {
      setLoading(false);
    }
  }

  function handleGoogleLogin() {
    if (!isChurchBranded) {
      clearCachedTenantPwa();
    }
    const safeRedirect = isSafeAppRedirect(redirect) && redirect ? redirect : '/dashboard';
    window.location.href = `/api/auth/oauth/google/start?redirect=${encodeURIComponent(safeRedirect)}`;
  }

  const activeCustomOrigin = church?.customDomain
    ? `https://${church.customDomain}`
    : null;
  const isCustomDomainTarget = Boolean(activeCustomOrigin);
  const siteHomeHref = activeCustomOrigin || (resolvedSlug ? `/${resolvedSlug}` : '/');
  const siteJoinHref = activeCustomOrigin
    ? `${activeCustomOrigin}/cadastro`
    : resolvedSlug
      ? `/${resolvedSlug}/cadastro`
      : null;

  const formContent = (
    <div className="w-full max-w-md px-4 sm:px-0">
      {!isStandalonePwa && isChurchBranded && resolvedSlug && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
          {church?.hasPublicSite !== false ? (
            <SiteNavigationLink
              href={siteHomeHref}
              isExternal={isCustomDomainTarget}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/90 px-3.5 py-1.5 text-zinc-300 transition hover:border-[var(--site-accent-border-strong)] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--site-accent-ring)]"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[var(--site-accent-text)]" aria-hidden="true" />
              <span>Voltar para o site</span>
            </SiteNavigationLink>
          ) : (
            <span />
          )}

          {siteJoinHref && (
            <SiteNavigationLink
              href={siteJoinHref}
              isExternal={isCustomDomainTarget}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/90 px-3.5 py-1.5 text-zinc-300 transition hover:border-[var(--site-accent-border-strong)] hover:text-[var(--site-accent-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--site-accent-ring)]"
            >
              <UserPlus className="h-3.5 w-3.5 text-[var(--site-accent-text)]" aria-hidden="true" />
              <span>Cadastre-se</span>
            </SiteNavigationLink>
          )}
        </div>
      )}

      {/* Logo e título (somente modo igreja; no modo One Elo usamos o header institucional + cabeçalho interno do card) */}
      {isChurchBranded && (
        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <ChurchBrandMark
              logoUrl={church?.logoUrl}
              churchName={church?.nome || resolvedSlug || 'Igreja'}
              size="lg"
            />
          </div>
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--site-accent-text)]">
            Área de Membros
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
            {church?.nome || resolvedSlug}
          </h1>
        </div>
      )}

      {/* Card do formulário */}
      <div
        className={
          isChurchBranded
            ? 'rounded-3xl border border-zinc-800 bg-[#121216] p-7 shadow-2xl sm:p-8'
            : 'rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8'
        }
      >
        {isChurchBranded ? (
          <h2 className="mb-6 text-xl font-semibold text-white">{t('heading')}</h2>
        ) : (
          <div className="mb-6 border-b border-slate-100 pb-4">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {t('heading')}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Acesse o painel da sua comunidade ou igreja na One Elo.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" id="login-form">
          <SmartLoginIdentifierInput
            id="identificador"
            label={t('identifier')}
            countryLabel={t('country')}
            placeholder={t('identifierPlaceholder')}
            onChange={(nextValue) => {
              setIdentificador(nextValue);
              if (error) setError('');
            }}
            required
            variant={isChurchBranded ? 'site-dark' : 'light'}
          />

          {/* Senha */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="senha"
                className={
                  isChurchBranded
                    ? 'block text-sm font-medium text-zinc-300'
                    : 'block text-xs font-semibold uppercase tracking-wider text-slate-700'
                }
              >
                {t('password')}
              </label>
              <Link
                href={
                  resolvedSlug
                    ? `/forgot-password?igreja=${encodeURIComponent(resolvedSlug)}`
                    : '/forgot-password'
                }
                className={
                  isChurchBranded
                    ? 'text-xs font-medium text-[var(--site-accent-text)] hover:underline'
                    : 'text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline'
                }
              >
                Esqueci minha senha
              </Link>
            </div>
            <div className="relative">
              <input
                id="senha"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder={t('passwordPlaceholder')}
                className={
                  isChurchBranded
                    ? 'w-full rounded-xl border border-zinc-800 bg-zinc-900/90 py-2.5 pl-4 pr-11 text-white placeholder-zinc-500 transition focus:border-[var(--site-accent-ring)] focus:outline-none focus:ring-2 focus:ring-[var(--site-accent-border)]'
                    : 'w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-4 pr-11 text-sm text-slate-900 placeholder-slate-400 transition focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15'
                }
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                aria-pressed={showPassword}
                className={
                  isChurchBranded
                    ? 'absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition hover:text-[var(--site-accent-text)] focus-visible:outline-2 focus-visible:outline-[var(--site-accent-ring)]'
                    : 'absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600'
                }
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Erro */}
          {error && (
            <div
              className={
                isChurchBranded
                  ? 'flex items-center gap-2 rounded-xl border border-red-400/30 bg-red-500/20 p-3 text-sm text-red-200'
                  : 'flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800'
              }
            >
              <svg
                className={`h-4 w-4 flex-shrink-0 ${isChurchBranded ? '' : 'text-rose-600'}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          {/* Botão */}
          <button
            id="login-submit"
            type="submit"
            disabled={loading}
            className={
              isChurchBranded
                ? 'mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--site-accent)] px-5 py-2.5 text-sm font-bold text-[var(--site-accent-foreground)] shadow-[0_10px_25px_-5px_var(--theme-brand-shadow)] transition hover:bg-[var(--site-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60'
                : 'mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0f2f73] px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-900/15 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60'
            }
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{t('submitting')}</span>
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>{t('submit')}</span>
              </>
            )}
          </button>
        </form>

        <div className="my-6 flex items-center gap-3">
          <div className={isChurchBranded ? 'h-px flex-1 bg-zinc-800' : 'h-px flex-1 bg-slate-200'} />
          <span
            className={
              isChurchBranded
                ? 'text-xs font-semibold uppercase tracking-wide text-zinc-500'
                : 'text-xs font-semibold uppercase tracking-wide text-slate-400'
            }
          >
            {t('or')}
          </span>
          <div className={isChurchBranded ? 'h-px flex-1 bg-zinc-800' : 'h-px flex-1 bg-slate-200'} />
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          className={
            isChurchBranded
              ? 'flex min-h-11 w-full items-center justify-center gap-3 rounded-full border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition hover:border-[var(--site-accent-border-strong)] hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--site-accent-ring)]'
              : 'flex min-h-11 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50'
          }
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path fill="#4285F4" d="M21.805 10.023h-9.58v3.955h5.515c-.238 1.27-.96 2.348-2.044 3.066v2.55h3.31c1.937-1.784 3.054-4.414 3.054-7.524 0-.714-.064-1.402-.255-2.047z" />
              <path fill="#34A853" d="M12.225 22c2.766 0 5.09-.916 6.786-2.486l-3.31-2.55c-.916.615-2.088.98-3.476.98-2.67 0-4.932-1.802-5.74-4.227H3.07v2.63C4.758 19.7 8.224 22 12.225 22z" />
              <path fill="#FBBC05" d="M6.485 13.717a5.994 5.994 0 0 1 0-3.834v-2.63H3.07a10.004 10.004 0 0 0 0 9.094l3.415-2.63z" />
              <path fill="#EA4335" d="M12.225 5.856c1.504 0 2.854.517 3.916 1.532l2.934-2.934C17.3 2.8 14.98 1.8 12.225 1.8c-4 0-7.467 2.3-9.155 5.453l3.415 2.63c.808-2.425 3.07-4.027 5.74-4.027z" />
            </svg>
          </span>
          <span>{t('googleSubmit')}</span>
        </button>

        {!isStandalonePwa && isChurchBranded && siteJoinHref ? (
          <p className="mt-5 text-center text-xs text-zinc-400">
            Ainda não faz parte?{' '}
            <SiteNavigationLink
              href={siteJoinHref}
              isExternal={isCustomDomainTarget}
              className="font-semibold text-[var(--site-accent-text)] underline-offset-4 hover:underline"
            >
              Preencher cadastro
            </SiteNavigationLink>
          </p>
        ) : (
          !isChurchBranded && (
            <p className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
              Ainda não cadastrou sua comunidade ou igreja?{' '}
              <Link
                href="/signup"
                className="font-semibold text-blue-700 hover:underline"
              >
                Começar grátis
              </Link>
            </p>
          )
        )}
      </div>

      {canInstallApp && (
        <div className="mt-4 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={handleInstallAppClick}
            className={
              isChurchBranded
                ? 'inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/70 px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--site-accent-ring)]'
                : 'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-2xs transition hover:border-slate-300 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600'
            }
          >
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Instalar aplicativo</span>
          </button>

          {showIosInstallTip && (
            <div
              role="status"
              className={
                isChurchBranded
                  ? 'flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/95 px-3.5 py-2.5 text-xs text-zinc-200 shadow-lg'
                  : 'flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-700 shadow-sm'
              }
            >
              <span>{getIosInstallInstruction()}</span>
              <button
                type="button"
                onClick={() => setShowIosInstallTip(false)}
                aria-label="Fechar dica de instalação"
                className={
                  isChurchBranded
                    ? 'rounded-md p-1 text-zinc-400 transition hover:text-white'
                    : 'rounded-md p-1 text-slate-400 transition hover:text-slate-700'
                }
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      {isChurchBranded ? (
        <p className="mt-6 text-center text-xs text-zinc-500">
          Tecnologia <span className="font-semibold text-zinc-300">One Elo</span>
        </p>
      ) : (
        <p className="mt-6 text-center text-xs text-slate-400">
          {t('copyright', { year: new Date().getFullYear() })}
        </p>
      )}
    </div>
  );

  if (isChurchBranded) {
    return (
      <div
        data-brand-theme="church"
        style={buildTenantBrandThemeStyle(church)}
        className="public-site-root relative flex min-h-screen w-full items-center justify-center overflow-x-clip bg-zinc-950 px-4 py-10 text-zinc-100"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:48px_48px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 h-80 w-80 -translate-x-1/2 rounded-full bg-[var(--site-accent-glow)] blur-3xl"
        />
        <div className="relative z-10 flex w-full justify-center">{formContent}</div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="One Elo"
              className="h-9 w-9 rounded-xl object-cover shadow-xs ring-1 ring-slate-200"
            />
            <div>
              <span className="block text-lg font-extrabold leading-none tracking-tight text-[#0f2f73]">
                One Elo
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                Gestão para Comunidades e Igrejas
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition hover:text-[#0f2f73]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Voltar ao site</span>
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f2f73] px-3.5 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-blue-700"
            >
              Começar Grátis
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-10 sm:py-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 h-80 w-[600px] -translate-x-1/2 rounded-full bg-gradient-to-r from-blue-600/10 via-sky-400/10 to-[#0f2f73]/10 blur-3xl"
        />
        <div className="relative z-10 flex w-full justify-center">{formContent}</div>
      </main>
    </div>
  );
}

export function LoginClient(props: LoginClientProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
          <div className="h-72 w-full max-w-md animate-pulse rounded-3xl border border-slate-200 bg-white" />
        </div>
      }
    >
      <LoginForm {...props} />
    </Suspense>
  );
}
