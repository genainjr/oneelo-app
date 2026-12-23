'use client';

import { useEffect, useLayoutEffect, useState, useCallback, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Sidebar } from '@/components/app/sidebar';
import { Header } from '@/components/app/header';
import { InstallAppPrompt } from '@/components/app/install-app-prompt';
import { PullToRefresh } from '@/components/app/pull-to-refresh';
import { BillingStatusBanner } from '@/components/billing/billing-status-banner';
import { api } from '@/lib/api';
import type { AuthUser } from '@/types';
import { AuthUserProvider } from '@/contexts/auth-user-context';
import { isOnboardingEnabled } from '@/lib/auth-redirect';
import {
  TENANT_THEME_CSS_VARIABLE_KEYS,
  buildTenantBrandThemeStyle,
  resolveTenantBrandTheme,
} from '@/lib/brand-theme';
import {
  hasCustomTenantPwa,
  readCachedTenantPwa,
  saveCachedTenantPwa,
  syncTenantPwaHead,
  type TenantPwaBranding,
} from '@/lib/pwa-branding';
import type { TenantBrandSnapshot } from '@/lib/tenant-brand-cookie';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function DashboardShell({
  children,
  initialUser,
  initialTenantBrand = null,
}: {
  children: React.ReactNode;
  initialUser: AuthUser | null;
  initialTenantBrand?: TenantBrandSnapshot | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [loadingUser, setLoadingUser] = useState<boolean>(!initialUser);
  const hasLoadedUserRef = useRef<boolean>(Boolean(initialUser));
  const lastUserFetchAtRef = useRef<number>(initialUser ? Date.now() : 0);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      if (!hasLoadedUserRef.current) {
        setLoadingUser(true);
      }
      lastUserFetchAtRef.current = Date.now();
      const data = await api.get<AuthUser>('/api/auth/me', {
        cache: 'no-store',
      });
      hasLoadedUserRef.current = true;
      setUser(data);
      return data;
    } catch {
      if (!hasLoadedUserRef.current) {
        setUser(null);
      }
      return null;
    } finally {
      setLoadingUser(false);
    }
  }, []);

  useEffect(() => {
    if (initialUser) {
      hasLoadedUserRef.current = true;
      lastUserFetchAtRef.current = Date.now();
      setUser(initialUser);
      setLoadingUser(false);
      return;
    }
    void refreshUser();
  }, [initialUser, refreshUser]);

  // Revalidação silenciosa em background ao retornar o foco à aba (throttle de 60s)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastUserFetchAtRef.current >= 60_000) {
        void refreshUser();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [refreshUser]);

  const ssrFallbackBrand: TenantPwaBranding | null = initialTenantBrand ?? null;

  // Sincronização dinâmica da identidade PWA da igreja no <head> do cliente
  useEffect(() => {
    if (user?.tenant) {
      saveCachedTenantPwa(user.tenant);
      syncTenantPwaHead(user.tenant);
      return;
    }

    if (user && !user.tenant) {
      syncTenantPwaHead(null);
      return;
    }

    const cachedTenant = readCachedTenantPwa() ?? ssrFallbackBrand;
    if (cachedTenant && (hasCustomTenantPwa(cachedTenant) || !loadingUser)) {
      syncTenantPwaHead(cachedTenant);
      return;
    }

    if (!loadingUser) {
      syncTenantPwaHead(null);
    }
  }, [user, loadingUser, ssrFallbackBrand]);

  useEffect(() => {
    if (!isOnboardingEnabled() || !user || pathname === '/onboarding') return;
    if (!user.onboardingCompletedAt) router.replace('/onboarding');
  }, [pathname, router, user]);

  const brandTheme = user && !user.tenant ? 'oneelo' : 'church';
  const shellRef = useRef<HTMLDivElement | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const ssrTenantBrand = user?.tenant ?? ssrFallbackBrand;
  const ssrShellStyle =
    brandTheme === 'church' && ssrTenantBrand
      ? buildTenantBrandThemeStyle(ssrTenantBrand)
      : undefined;

  useIsomorphicLayoutEffect(() => {
    const el = shellRef.current;
    if (!el) return;

    if (brandTheme !== 'church') {
      for (const key of TENANT_THEME_CSS_VARIABLE_KEYS) {
        el.style.removeProperty(key);
      }
      return;
    }

    const effectiveTenant =
      user?.tenant ?? readCachedTenantPwa() ?? ssrFallbackBrand;
    const vars = resolveTenantBrandTheme(effectiveTenant).cssVariables;
    for (const [key, value] of Object.entries(vars)) {
      el.style.setProperty(key, value);
    }
  }, [
    brandTheme,
    user?.tenant,
    user?.tenant?.themePalette,
    user?.tenant?.primaryColor,
    ssrFallbackBrand,
  ]);

  return (
    <AuthUserProvider value={{ user, setUser, loadingUser, refreshUser }}>
      <div
        ref={shellRef}
        data-brand-theme={brandTheme}
        style={ssrShellStyle}
        className="fixed inset-0 flex h-dvh overflow-hidden bg-gray-50 print:static print:h-auto print:overflow-visible"
      >
        <Sidebar
          user={user}
          fallbackTenant={ssrFallbackBrand}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <Header
            onMenuClick={() => setSidebarOpen(true)}
            fallbackTenantName={ssrFallbackBrand?.nome ?? null}
          />
          <main
            ref={mainScrollRef}
            data-dashboard-scroll-container
            className="flex-1 overflow-y-auto overscroll-contain overscroll-y-contain p-4 md:p-6"
          >
            <PullToRefresh
              scrollContainerRef={mainScrollRef}
              onRefresh={refreshUser}
            />
            <BillingStatusBanner />
            <InstallAppPrompt />
            {children}
          </main>
        </div>
      </div>
    </AuthUserProvider>
  );
}
