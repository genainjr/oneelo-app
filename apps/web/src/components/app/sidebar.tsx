'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect, useRef, useSyncExternalStore, Fragment } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2, Lock, X } from 'lucide-react';
import { api, HttpError } from '@/lib/api';
import { AuthUser } from '@/types';
import { getInitials, cn } from '@/lib/utils';
import { locales, localeLabels, type Locale } from '@/i18n/config';
import { FlagIcon } from '@/components/app/locale-flags';
import { useEscalasVisualizacao, useMinhasEscalas } from '@/hooks/use-escalas-visualizacao';
import { getTenantLoginPath } from '@/lib/auth-redirect';
import {
  clearCachedTenantPwa,
  readCachedTenantPwa,
  saveCachedTenantPwa,
  type TenantPwaBranding,
} from '@/lib/pwa-branding';
import {
  buildSidebarGroups,
  getBasicLeadershipFlags,
  isNavHrefActive,
  isNavSectionActive,
  type NavIconKey,
  type NavItemSpec,
  type NavLabelKey,
} from '@/lib/sidebar-navigation';
import { getGroupTerminologyLabels } from '@/lib/group-terminology';

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'oneelo.sidebar.collapsed';

const collapsedListeners = new Set<() => void>();

function subscribeCollapsedStore(onStoreChange: () => void) {
  collapsedListeners.add(onStoreChange);
  if (typeof window === 'undefined') {
    return () => {
      collapsedListeners.delete(onStoreChange);
    };
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SIDEBAR_COLLAPSED_STORAGE_KEY) {
      onStoreChange();
    }
  };
  window.addEventListener('storage', handleStorage);
  return () => {
    collapsedListeners.delete(onStoreChange);
    window.removeEventListener('storage', handleStorage);
  };
}

function getCollapsedSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeCollapsedPreference(next: boolean) {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage access restrictions
    }
  }
  collapsedListeners.forEach((listener) => listener());
}

function subscribeDesktopMedia(onStoreChange: () => void) {
  if (typeof window === 'undefined') return () => {};
  const mediaQuery = window.matchMedia('(min-width: 1024px)');
  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', onStoreChange);
    return () => mediaQuery.removeEventListener('change', onStoreChange);
  }
  mediaQuery.addListener(onStoreChange);
  return () => mediaQuery.removeListener(onStoreChange);
}

function getDesktopSnapshot(): boolean {
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(min-width: 1024px)').matches;
}

const ICONS: Record<NavIconKey, React.ReactNode> = {
  dashboard: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
    </svg>
  ),
  personalPanel: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
    </svg>
  ),
  members: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  ministries: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
    </svg>
  ),
  groups: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
    </svg>
  ),
  schedules: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  ),
  agenda: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  notifications: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
    </svg>
  ),
  settings: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  manage: (
    <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  overview: (
    <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
    </svg>
  ),
  view: (
    <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12s3.75-6.75 9.75-6.75S21.75 12 21.75 12s-3.75 6.75-9.75 6.75S2.25 12 2.25 12z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  export: (
    <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    </svg>
  ),
  finance: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0zm3 0h.008v.008H18V10.5zm-12 0h.008v.008H6V10.5z" />
    </svg>
  ),
  documents: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
    </svg>
  ),
  contributions: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
    </svg>
  ),
  website: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 017.843 4.582M12 3a8.997 8.997 0 00-7.843 4.582m15.686 0A11.953 11.953 0 0112 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0121 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0112 16.5a17.92 17.92 0 01-8.716-2.247m0 0A9 9 0 013 12c0-1.605.42-3.113 1.157-4.418" />
    </svg>
  ),
  identityApp: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.098 19.902a3.75 3.75 0 005.304 0l6.401-6.402M6.75 21A3.75 3.75 0 013 17.25V4.125C3 3.504 3.504 3 4.125 3h5.25c.621 0 1.125.504 1.125 1.125v4.072M6.75 21a3.75 3.75 0 003.75-3.75V8.197M6.75 21h13.125c.621 0 1.125-.504 1.125-1.125v-5.25c0-.621-.504-1.125-1.125-1.125h-4.072M10.5 8.197l2.88-2.88c.438-.439 1.15-.439 1.59 0l3.712 3.713c.44.44.44 1.152 0 1.59l-2.879 2.88M6.75 17.25h.008v.008H6.75v-.008z" />
    </svg>
  ),
  subscription: (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
    </svg>
  ),
};

interface SidebarProps {
  user: AuthUser | null;
  fallbackTenant?: TenantPwaBranding | null;
  isOpen: boolean;
  onClose: () => void;
}

function SidebarUserAvatar({
  user,
  active = false,
}: {
  user: AuthUser;
  active?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex h-8 w-8 flex-shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-semibold transition-colors',
        active && !user.membro?.fotoUrl
          ? 'bg-sidebar-bg/20 text-sidebar-active-text ring-1 ring-sidebar-active-text/30'
          : 'bg-brand text-brand-foreground',
        active && user.membro?.fotoUrl && 'ring-1 ring-sidebar-active-text/30',
      )}
    >
      {user.membro?.fotoUrl ? (
        <img
          src={user.membro.fotoUrl}
          alt={user.membro.nome || user.nome}
          className="h-full w-full object-cover"
        />
      ) : (
        getInitials(user.nome)
      )}
    </div>
  );
}

export function Sidebar({ user, fallbackTenant = null, isOpen, onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const activeLocaleRaw = useLocale();
  const activeLocale: Locale = locales.includes(activeLocaleRaw as Locale)
    ? (activeLocaleRaw as Locale)
    : 'pt-BR';
  const t = useTranslations('nav');
  const tCommon = useTranslations('common');
  const tLanguage = useTranslations('language');

  const collapsed = useSyncExternalStore(
    subscribeCollapsedStore,
    getCollapsedSnapshot,
    () => false,
  );
  const isDesktop = useSyncExternalStore(
    subscribeDesktopMedia,
    getDesktopSnapshot,
    () => true,
  );
  const effectiveCollapsed = collapsed && isDesktop;

  const [loggingOut, setLoggingOut] = useState(false);
  const [pendingLocale, setPendingLocale] = useState<{
    locale: Locale;
    from: Locale;
  } | null>(null);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    '/membros': false,
    '/ministerios': false,
    '/grupos': false,
    '/escalas': false,
    '/agenda': false,
    '/financeiro': false,
  });
  const [localeOpenPath, setLocaleOpenPath] = useState<string | null>(null);
  const [collapsedSectionState, setCollapsedSectionState] = useState<{
    href: string;
    top: number;
    left: number;
    pathname: string;
  } | null>(null);

  const asideRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);
  const localeDropdownRef = useRef<HTMLDivElement>(null);

  const currentLocale =
    pendingLocale && pendingLocale.from === activeLocale
      ? pendingLocale.locale
      : activeLocale;
  const localeOpen = localeOpenPath === pathname;
  const collapsedSectionOpen =
    effectiveCollapsed && collapsedSectionState?.pathname === pathname
      ? collapsedSectionState
      : null;

  const resolvedBrand = user?.tenant ?? (!user ? fallbackTenant : null);
  const tenantName = resolvedBrand?.pwaShortName || resolvedBrand?.nome || 'One Elo';
  const tenantIcon = resolvedBrand?.logoUrl || resolvedBrand?.pwaIconUrl || '/logo.jpg';

  const hasLinkedMember = Boolean(user?.membro?.id);
  const { basicHasScheduleLeadership, hasActiveMinistry } = getBasicLeadershipFlags(user);

  const updateCollapsed = (next: boolean) => {
    if (!next) {
      setCollapsedSectionState(null);
    }
    writeCollapsedPreference(next);
  };

  const { items: minhasEscalas } = useMinhasEscalas(
    {},
    { enabled: Boolean(user && hasLinkedMember) },
  );
  const { escalas: escalasVisualizacao } = useEscalasVisualizacao(
    {},
    {
      enabled: Boolean(
        user?.role === 'BASIC' && !basicHasScheduleLeadership && hasActiveMinistry,
      ),
    },
  );

  const hasMySchedules = Boolean(user && hasLinkedMember && minhasEscalas.length > 0);
  const hasSchedulesView = Boolean(
    user?.role === 'BASIC' &&
      !basicHasScheduleLeadership &&
      hasActiveMinistry &&
      escalasVisualizacao.length > 0,
  );

  const lockedRoutes = new Set<string>();
  const planCaps = user?.tenant?.planCapabilities;
  if (planCaps) {
    if (!planCaps.financeiro) lockedRoutes.add('/financeiro');
    if (!planCaps.siteInstitucional) lockedRoutes.add('/configuracoes/site');
    if (!planCaps.documentCenter) lockedRoutes.add('/documentos');
    if (!planCaps.gruposCrescimento) lockedRoutes.add('/grupos');
  }

  const groupLabels = getGroupTerminologyLabels(
    user?.tenant?.groupTerminology,
    activeLocale,
    user?.tenant?.groupTerminologyCustom,
  );
  const resolveNavLabel = (labelKey: NavLabelKey) =>
    labelKey === 'groups' ? groupLabels.shortPlural : t(labelKey);

  const navGroups = buildSidebarGroups({
    user,
    hasMySchedules,
    hasSchedulesView,
    lockedRoutes,
  });

  useEffect(() => {
    if (!collapsedSectionOpen && !localeOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setCollapsedSectionState(null);
        setLocaleOpenPath(null);
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [collapsedSectionOpen, localeOpen]);

  useEffect(() => {
    if (!localeOpen) return;
    function handleClickOutside(e: MouseEvent) {
      if (localeDropdownRef.current && !localeDropdownRef.current.contains(e.target as Node)) {
        setLocaleOpenPath(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [localeOpen]);

  useEffect(() => {
    if (!collapsedSectionOpen) return;
    function handleClose() {
      setCollapsedSectionState(null);
    }
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      const isTrigger =
        target instanceof Element &&
        Boolean(target.closest('[data-collapsed-section-trigger="true"]'));
      const isInsideFlyout = flyoutRef.current?.contains(target) ?? false;
      if (!isTrigger && !isInsideFlyout) {
        setCollapsedSectionState(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleClose);
    const navEl = navRef.current;
    if (navEl) {
      navEl.addEventListener('scroll', handleClose, { passive: true });
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleClose);
      if (navEl) {
        navEl.removeEventListener('scroll', handleClose);
      }
    };
  }, [collapsedSectionOpen]);

  const toggleSection = (href: string) =>
    setOpenSections((prev) => ({ ...prev, [href]: !(prev[href] ?? false) }));

  const activeCollapsedItem: NavItemSpec | null = collapsedSectionOpen
    ? navGroups
        .flatMap((group) => group.items)
        .find(
          (item) =>
            item.href === collapsedSectionOpen.href &&
            !item.lockedByPlan &&
            Boolean(item.children?.length),
        ) ?? null
    : null;

  const isProfileActive = isNavHrefActive(pathname, '/meu-perfil');
  const roleLabel =
    user && (user.role === 'ADMIN' || user.role === 'STAFF' || user.role === 'BASIC')
      ? tCommon(`roles.${user.role}`)
      : user?.role ?? '';

  async function handleLogout() {
    setLocaleOpenPath(null);
    setCollapsedSectionState(null);
    setLoggingOut(true);
    const cachedTenant = readCachedTenantPwa();
    const tenantSlug =
      user?.role !== 'SUPER_ADMIN'
        ? user?.tenant?.slug || cachedTenant?.slug || null
        : null;
    const loginTarget = getTenantLoginPath(tenantSlug);
    try {
      await api.post('/api/auth/logout');
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
    } finally {
      if (user?.role === 'SUPER_ADMIN') {
        clearCachedTenantPwa();
      } else if (user?.tenant) {
        saveCachedTenantPwa(user.tenant);
      }
      window.location.href = loginTarget;
    }
  }

  async function handleLocaleChange(locale: Locale) {
    setPendingLocale({ locale, from: activeLocale });
    try {
      await fetch('/locale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale }),
      });
      router.refresh();
    } catch {
      setPendingLocale(null);
    }
  }

  return (
    <>
      {/* Overlay mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        ref={asideRef}
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex flex-col bg-sidebar-bg transition-all duration-300 lg:translate-x-0 lg:relative lg:z-40',
          isOpen ? 'translate-x-0' : '-translate-x-full',
          effectiveCollapsed ? 'w-16' : 'w-64',
        )}
      >
        {/* Logo + collapse (desktop) / close (mobile) */}
        <div
          className={cn(
            'flex items-center border-b border-sidebar-border flex-shrink-0',
            effectiveCollapsed ? 'justify-center px-0 py-5' : 'gap-3 px-5 py-5',
          )}
        >
          {!effectiveCollapsed ? (
            <>
              <img
                src={tenantIcon}
                alt={tenantName}
                className="w-9 h-9 rounded-xl object-cover flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <p className="truncate text-base font-bold leading-tight text-white">
                  {tenantName}
                </p>
                <p className="text-xs text-sidebar-muted">{t('poweredBy')}</p>
              </div>
              <button
                type="button"
                onClick={() => updateCollapsed(true)}
                title={t('collapse')}
                aria-label={t('collapse')}
                className="hidden lg:inline-flex flex-shrink-0 p-1.5 rounded-lg text-sidebar-muted hover:bg-sidebar-hover hover:text-white transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
                </svg>
              </button>
              <button
                type="button"
                onClick={onClose}
                title={tCommon('close')}
                aria-label={tCommon('close')}
                className="lg:hidden inline-flex items-center justify-center flex-shrink-0 p-1.5 rounded-lg text-sidebar-muted hover:bg-sidebar-hover hover:text-white transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          ) : (
            <img
              src={tenantIcon}
              alt={tenantName}
              className="w-9 h-9 rounded-xl object-cover flex-shrink-0"
            />
          )}
        </div>

        {/* Navigation */}
        <nav
          ref={navRef}
          className="sidebar-scroll flex-1 px-2 py-4 space-y-0.5 overflow-y-auto overflow-x-hidden overscroll-contain"
        >
          {effectiveCollapsed && (
            <button
              type="button"
              onClick={() => updateCollapsed(false)}
              title={t('expand')}
              aria-label={t('expand')}
              className="flex items-center justify-center w-full p-2.5 rounded-xl text-sidebar-muted hover:bg-sidebar-hover hover:text-white transition-all mb-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
              </svg>
            </button>
          )}

          {!user && !effectiveCollapsed && (
            <div className="space-y-2 px-1 py-1" aria-hidden="true">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="h-9 rounded-xl bg-sidebar-surface/40 animate-pulse" />
              ))}
            </div>
          )}

          {navGroups.map((group, groupIndex) => (
            <Fragment key={group.id}>
              {!effectiveCollapsed && group.labelKey && (
                <p
                  className={cn(
                    'px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-muted/85 select-none',
                    groupIndex === 0 ? 'pt-1' : 'pt-4',
                  )}
                >
                  {t(group.labelKey)}
                </p>
              )}

              {effectiveCollapsed && groupIndex > 0 && (
                <div
                  className="my-2 mx-2 border-t border-sidebar-border"
                  aria-hidden="true"
                />
              )}

              {group.items.map((item) => {
                const hasChildren = Boolean(
                  !item.lockedByPlan && item.children && item.children.length > 0,
                );
                const active = isNavHrefActive(pathname, item.href);
                const sectionOpen = openSections[item.href] ?? false;
                const sectionActive = isNavSectionActive(pathname, item);
                const itemLabel = resolveNavLabel(item.labelKey);
                const itemIcon = ICONS[item.iconKey];

                if (hasChildren) {
                  return (
                    <div key={item.href}>
                      {!effectiveCollapsed ? (
                        <button
                          type="button"
                          onClick={() => toggleSection(item.href)}
                          aria-expanded={sectionOpen}
                          title={sectionOpen ? t('collapseModules') : t('expandModules')}
                          className={cn(
                            'flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring',
                            sectionActive
                              ? 'text-white bg-sidebar-surface/80'
                              : 'text-sidebar-text hover:bg-sidebar-hover hover:text-white',
                          )}
                        >
                          {itemIcon}
                          <span className="flex-1 truncate text-left">{itemLabel}</span>
                          <svg
                            className={cn(
                              'w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200',
                              sectionOpen && 'rotate-180',
                            )}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2.5}
                            aria-hidden="true"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-collapsed-section-trigger="true"
                          onClick={(e) => {
                            setLocaleOpenPath(null);
                            const rect = e.currentTarget.getBoundingClientRect();
                            const asideRect = asideRef.current?.getBoundingClientRect();
                            const originTop = asideRect?.top ?? 0;
                            const flyoutLeft = asideRect ? asideRect.width + 8 : rect.right + 8;
                            const childrenCount = item.children?.length ?? 3;
                            const estimatedHeight = childrenCount * 40 + 44;
                            const maxTop = Math.max(8, window.innerHeight - estimatedHeight - 16);
                            const adjustedTop = Math.min(rect.top, maxTop) - originTop;
                            setCollapsedSectionState((current) =>
                              current?.href === item.href && current.pathname === pathname
                                ? null
                                : {
                                    href: item.href,
                                    top: adjustedTop,
                                    left: flyoutLeft,
                                    pathname,
                                  },
                            );
                          }}
                          title={itemLabel}
                          aria-label={itemLabel}
                          aria-expanded={collapsedSectionOpen?.href === item.href}
                          aria-haspopup="menu"
                          className={cn(
                            'flex items-center justify-center w-full px-0 py-2.5 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring',
                            sectionActive || collapsedSectionOpen?.href === item.href
                              ? 'bg-sidebar-active-bg text-sidebar-active-text shadow-sm'
                              : 'text-sidebar-text hover:bg-sidebar-hover hover:text-white',
                          )}
                        >
                          {itemIcon}
                        </button>
                      )}

                      {!effectiveCollapsed && sectionOpen && (
                        <div className="mt-0.5 ml-3 pl-3 border-l border-sidebar-border space-y-0.5">
                          {item.children!.map((child) => (
                            <Link
                              key={child.href}
                              href={child.href}
                              onClick={onClose}
                              className={cn(
                                'flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring',
                                isNavHrefActive(pathname, child.href)
                                  ? 'bg-sidebar-active-bg text-sidebar-active-text font-semibold shadow-sm'
                                  : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-text',
                              )}
                            >
                              {ICONS[child.iconKey]}
                              <span className="flex-1 truncate">{t(child.labelKey)}</span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }

                const lockedTooltip = item.lockedByPlan
                  ? effectiveCollapsed
                    ? `${itemLabel} — ${t('planLocked')}`
                    : t('planLocked')
                  : effectiveCollapsed
                    ? itemLabel
                    : undefined;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => {
                      setCollapsedSectionState(null);
                      setLocaleOpenPath(null);
                      onClose();
                    }}
                    title={lockedTooltip}
                    aria-label={
                      item.lockedByPlan
                        ? `${itemLabel} — ${t('planLocked')}`
                        : effectiveCollapsed
                          ? itemLabel
                          : undefined
                    }
                    className={cn(
                      'flex items-center gap-3 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring',
                      effectiveCollapsed ? 'justify-center px-0 py-2.5' : 'px-3 py-2.5',
                      active
                        ? 'bg-sidebar-active-bg text-sidebar-active-text font-semibold shadow-sm'
                        : item.lockedByPlan
                          ? 'text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-text'
                          : 'text-sidebar-text hover:bg-sidebar-hover hover:text-white',
                    )}
                  >
                    {effectiveCollapsed && item.lockedByPlan ? (
                      <span className="relative inline-flex items-center justify-center">
                        {itemIcon}
                        <Lock className="h-2.5 w-2.5 absolute -bottom-0.5 -right-1 opacity-85" aria-hidden="true" />
                      </span>
                    ) : (
                      itemIcon
                    )}
                    {!effectiveCollapsed && (
                      <>
                        <span className="flex-1 truncate">{itemLabel}</span>
                        {item.lockedByPlan && (
                          <Lock className="h-3.5 w-3.5 flex-shrink-0 opacity-75" aria-hidden="true" />
                        )}
                      </>
                    )}
                  </Link>
                );
              })}
            </Fragment>
          ))}
        </nav>

        {/* Flyout da seção colapsada (irmão do <nav> para nunca ser recortado por overflow-x-hidden) */}
        {activeCollapsedItem && collapsedSectionOpen && (
          <div
            ref={flyoutRef}
            role="menu"
            aria-label={resolveNavLabel(activeCollapsedItem.labelKey)}
            className="fixed z-50 w-56 rounded-xl bg-sidebar-surface border border-sidebar-popover-border shadow-xl overflow-hidden"
            style={{
              top: collapsedSectionOpen.top,
              left: collapsedSectionOpen.left,
              maxHeight: 'calc(100vh - 16px)',
            }}
          >
            <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-sidebar-muted border-b border-sidebar-popover-border">
              {resolveNavLabel(activeCollapsedItem.labelKey)}
            </div>
            <div className="py-1">
              {activeCollapsedItem.children!.map((child) => (
                <Link
                  key={child.href}
                  href={child.href}
                  role="menuitem"
                  onClick={() => {
                    setCollapsedSectionState(null);
                    onClose();
                  }}
                  className={cn(
                    'flex items-center gap-2.5 px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring',
                    isNavHrefActive(pathname, child.href)
                      ? 'bg-sidebar-active-bg text-sidebar-active-text font-semibold'
                      : 'text-sidebar-text hover:bg-sidebar-popover-hover hover:text-white',
                  )}
                >
                  {ICONS[child.iconKey]}
                  <span className="flex-1 truncate">{t(child.labelKey)}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Compact Footer: Profile Link + Language Switcher + Logout */}
        <div
          ref={localeDropdownRef}
          className={cn(
            'relative border-t border-sidebar-border flex-shrink-0',
            effectiveCollapsed
              ? 'flex flex-col items-center gap-1.5 px-2 py-2.5'
              : 'flex items-center gap-1 px-2.5 py-2.5',
          )}
        >
          {effectiveCollapsed ? (
            user ? (
              <Link
                href="/meu-perfil"
                onClick={() => {
                  setCollapsedSectionState(null);
                  setLocaleOpenPath(null);
                  onClose();
                }}
                title={`${user.nome} — ${t('profile')}`}
                aria-label={`${user.nome} — ${t('profile')}`}
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring',
                  isProfileActive
                    ? 'bg-sidebar-active-bg text-sidebar-active-text shadow-sm'
                    : 'hover:bg-sidebar-hover',
                )}
              >
                <SidebarUserAvatar user={user} active={isProfileActive} />
              </Link>
            ) : (
              <div
                className="flex h-10 w-10 items-center justify-center"
                aria-hidden="true"
              >
                <div className="h-8 w-8 rounded-full bg-sidebar-surface/60 animate-pulse" />
              </div>
            )
          ) : user ? (
            <Link
              href="/meu-perfil"
              onClick={() => {
                setCollapsedSectionState(null);
                setLocaleOpenPath(null);
                onClose();
              }}
              title={`${user.nome} — ${t('profile')}`}
              aria-label={`${user.nome} — ${t('profile')}`}
              className={cn(
                'flex flex-1 min-w-0 items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring',
                isProfileActive
                  ? 'bg-sidebar-active-bg text-sidebar-active-text shadow-sm'
                  : 'text-white hover:bg-sidebar-hover',
              )}
            >
              <SidebarUserAvatar user={user} active={isProfileActive} />
              <div className="flex-1 min-w-0">
                <p
                  className={cn(
                    'truncate text-[13px] leading-tight',
                    isProfileActive
                      ? 'font-semibold text-sidebar-active-text'
                      : 'font-medium text-white',
                  )}
                >
                  {user.nome}
                </p>
                <p
                  className={cn(
                    'truncate text-[11px] leading-tight mt-0.5',
                    isProfileActive
                      ? 'text-sidebar-active-text/80'
                      : 'text-sidebar-muted',
                  )}
                >
                  {roleLabel}
                </p>
              </div>
            </Link>
          ) : (
            <div
              className="flex flex-1 min-w-0 items-center gap-2.5 px-2 py-1.5"
              aria-hidden="true"
            >
              <div className="h-8 w-8 flex-shrink-0 rounded-full bg-sidebar-surface/60 animate-pulse" />
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="h-3 w-20 rounded bg-sidebar-surface/60 animate-pulse" />
                <div className="h-2.5 w-14 rounded bg-sidebar-surface/40 animate-pulse" />
              </div>
            </div>
          )}

          {/* Language button */}
          <button
            type="button"
            onClick={() => {
              setCollapsedSectionState(null);
              setLocaleOpenPath((current) => (current === pathname ? null : pathname));
            }}
            title={`${tLanguage('label')}: ${localeLabels[currentLocale]}`}
            aria-label={`${tLanguage('label')}: ${localeLabels[currentLocale]}`}
            aria-expanded={localeOpen}
            aria-haspopup="menu"
            className={cn(
              'flex flex-shrink-0 items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring',
              effectiveCollapsed ? 'h-10 w-10 rounded-xl' : 'h-8 w-8 rounded-lg',
              localeOpen
                ? 'bg-sidebar-hover text-white'
                : 'text-sidebar-text hover:bg-sidebar-hover hover:text-white',
            )}
          >
            <FlagIcon
              locale={currentLocale}
              className={cn(
                'rounded-sm flex-shrink-0',
                effectiveCollapsed ? 'w-6 h-4' : 'w-5 h-3.5',
              )}
            />
          </button>

          {/* Logout button */}
          <button
            id="logout-button"
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            title={loggingOut ? t('loggingOut') : t('logout')}
            aria-label={loggingOut ? t('loggingOut') : t('logout')}
            className={cn(
              'flex flex-shrink-0 items-center justify-center text-sidebar-text hover:bg-sidebar-hover hover:text-white transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring',
              effectiveCollapsed ? 'h-10 w-10 rounded-xl' : 'h-8 w-8 rounded-lg',
            )}
          >
            {loggingOut ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <svg
                className="h-4 w-4 flex-shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
            )}
          </button>

          {/* Language popover anchored to footer bar */}
          {localeOpen && (
            <div
              role="menu"
              aria-label={tLanguage('label')}
              className={cn(
                'absolute z-50 w-52 rounded-xl bg-sidebar-surface border border-sidebar-popover-border shadow-xl overflow-hidden',
                effectiveCollapsed
                  ? 'bottom-0 left-full ml-2'
                  : 'bottom-full right-2 mb-2',
              )}
            >
              {locales.map((locale) => (
                <button
                  key={locale}
                  type="button"
                  role="menuitemradio"
                  aria-checked={locale === currentLocale}
                  onClick={() => {
                    handleLocaleChange(locale);
                    setLocaleOpenPath(null);
                  }}
                  className={cn(
                    'w-full flex items-center gap-2.5 px-3 py-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring',
                    locale === currentLocale
                      ? 'bg-sidebar-active-bg text-sidebar-active-text font-semibold'
                      : 'text-sidebar-text hover:bg-sidebar-popover-hover hover:text-white',
                  )}
                >
                  <FlagIcon locale={locale} className="w-5 h-3.5 rounded-sm flex-shrink-0" />
                  <span className="flex-1 text-left">{localeLabels[locale]}</span>
                  {locale === currentLocale && (
                    <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
