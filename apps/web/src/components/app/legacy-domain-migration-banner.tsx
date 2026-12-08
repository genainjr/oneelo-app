'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ArrowUpRight, Smartphone, X } from 'lucide-react';
import {
  buildLegacyMigrationTargetUrl,
  dismissLegacyMigrationForSession,
  isLegacyMigrationDismissed,
  shouldShowLegacyMigrationBanner,
} from '@/lib/legacy-domain-migration';
import { cleanupLegacyPushSubscriptionBestEffort } from '@/lib/push-notifications';
import { readCachedTenantPwa } from '@/lib/pwa-branding';

export function LegacyDomainMigrationBanner() {
  const t = useTranslations('legacyMigration');
  const pathname = usePathname() || '/';
  const [visible, setVisible] = useState(false);
  const [targetUrl, setTargetUrl] = useState('https://oneelo.com.br');

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const shouldShow =
      shouldShowLegacyMigrationBanner(window.location.hostname) &&
      !isLegacyMigrationDismissed();

    if (!shouldShow) {
      queueMicrotask(() => setVisible(false));
      return;
    }

    const cachedTenantSlug = readCachedTenantPwa()?.slug ?? null;
    const nextUrl = buildLegacyMigrationTargetUrl({
      pathname,
      search: window.location.search,
      cachedTenantSlug,
    });

    queueMicrotask(() => {
      setTargetUrl(nextUrl);
      setVisible(true);
    });
  }, [pathname]);

  if (!visible) {
    return null;
  }

  function handleDismiss() {
    dismissLegacyMigrationForSession();
    setVisible(false);
  }

  function handleMigrateClick() {
    void cleanupLegacyPushSubscriptionBestEffort();
  }

  return (
    <div
      role="region"
      aria-label={t('title')}
      className="relative z-50 border-b border-amber-200 bg-amber-50/95 px-3 py-2.5 text-amber-950 backdrop-blur-sm sm:px-6"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 sm:mt-0">
            <Smartphone className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-900">
                {t('badge')}
              </span>
              <p className="text-xs font-semibold text-amber-950 sm:text-sm">
                {t('title')}
              </p>
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-amber-900/90">
              {t('description')}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2">
          <a
            href={targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleMigrateClick}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-950 focus:outline-none focus:ring-2 focus:ring-amber-700/40"
          >
            <span>{t('action')}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label={t('dismiss')}
            className="rounded-lg p-1.5 text-amber-800 transition hover:bg-amber-200/60 hover:text-amber-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
