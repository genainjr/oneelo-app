'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useAuthUser } from '@/contexts/auth-user-context';
import {
  type BeforeInstallPromptEvent,
  detectInstallPlatform,
  getIosInstallInstruction,
  isIOSDevice,
  isSafariOnIOS,
  isStandaloneMode,
} from '@/lib/pwa-install';
import {
  getInstalledBrandingVersion,
  isInstalledPwaBrandingCurrent,
  markInstalledPwaBranding,
} from '@/lib/pwa-branding';

const DISMISSED_KEY = 'oneelo:pwa-install-dismissed';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function isPromptDismissed(key: string): boolean {
  const stored = localStorage.getItem(key);
  if (!stored) return false;
  const expiresAt = Number(stored);
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

function savePromptDismissed(key: string): void {
  localStorage.setItem(key, String(Date.now() + DISMISS_TTL_MS));
}

function PhoneIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 1.5h3M7.5 3.75h9A1.5 1.5 0 0118 5.25v13.5a1.5 1.5 0 01-1.5 1.5h-9A1.5 1.5 0 016 18.75V5.25a1.5 1.5 0 011.5-1.5zM12 17.25h.008v.008H12v-.008z" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}

export function InstallAppPrompt() {
  const t = useTranslations('settings.pwa');
  const { user, loadingUser } = useAuthUser();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isDismissed, setIsDismissed] = useState(true);
  const [isStandalone, setIsStandalone] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [needsReinstall, setNeedsReinstall] = useState(false);

  const platform = useMemo(() => detectInstallPlatform(), []);
  const isIOSManualFlow = useMemo(() => isIOSDevice(), []);
  const isIOSSafari = useMemo(() => isSafariOnIOS(), []);
  const tenantName = user?.tenant?.pwaShortName || user?.tenant?.nome || 'One Elo';
  const tenantIcon = user?.tenant?.pwaIconUrl;
  const dismissedKey = `${DISMISSED_KEY}:${user?.tenantId || 'oneelo'}:${user?.tenant?.pwaUpdatedAt || 'default'}`;
  const brandingVersion = getInstalledBrandingVersion(user?.tenant?.pwaUpdatedAt);
  const hasCustomBranding = Boolean(
    brandingVersion && user?.tenant?.pwaShortName && user?.tenant?.pwaIconUrl && user?.tenant?.pwaIconKey,
  );

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (!user) return;
      const standalone = isStandaloneMode();
      setIsDismissed(isPromptDismissed(dismissedKey));
      setIsStandalone(standalone);

      if (hasCustomBranding && brandingVersion) {
        if (standalone) {
          setNeedsReinstall(
            !isInstalledPwaBrandingCurrent({
              tenantId: user.tenantId,
              slug: user.tenant?.slug,
              pwaUpdatedAt: user.tenant?.pwaUpdatedAt,
            }),
          );
        } else {
          setNeedsReinstall(false);
          if (isIOSManualFlow) {
            markInstalledPwaBranding({
              tenantId: user.tenantId,
              slug: user.tenant?.slug,
              pwaUpdatedAt: user.tenant?.pwaUpdatedAt,
            });
          }
        }
      } else {
        setNeedsReinstall(false);
      }
    });

    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setIsDismissed(isPromptDismissed(dismissedKey));
      setIsStandalone(isStandaloneMode());
    }

    function handleAppInstalled() {
      setDeferredPrompt(null);
      setIsStandalone(true);
      savePromptDismissed(dismissedKey);
      markInstalledPwaBranding({
        tenantId: user?.tenantId,
        slug: user?.tenant?.slug,
        pwaUpdatedAt: user?.tenant?.pwaUpdatedAt,
      });
      setNeedsReinstall(false);
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [user, brandingVersion, dismissedKey, hasCustomBranding, isIOSManualFlow]);

  function postponeReinstallNotice() {
    setNeedsReinstall(false);
  }

  function confirmReinstall() {
    markInstalledPwaBranding({
      tenantId: user?.tenantId,
      slug: user?.tenant?.slug,
      pwaUpdatedAt: user?.tenant?.pwaUpdatedAt,
    });
    setNeedsReinstall(false);
  }

  if (loadingUser || !user) return null;

  if (needsReinstall) {
    const instructions = platform === 'ios'
      ? t('reinstallNoticeIos')
      : platform === 'android'
        ? t('reinstallNoticeAndroid')
        : t('reinstallNoticeDesktop');

    return (
      <section className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-amber-950 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-sm font-bold">{t('reinstallNoticeTitle')}</h2>
            <p className="mt-1 text-sm text-amber-900">{t('reinstallNoticeDescription', { name: tenantName })}</p>
            <p className="mt-2 text-sm font-medium text-amber-950">{instructions}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
            <button type="button" onClick={postponeReinstallNotice} className="rounded-lg px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-100">
              {t('reinstallNoticeLater')}
            </button>
            <button type="button" onClick={confirmReinstall} className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100">
              {t('reinstallNoticeAcknowledged')}
            </button>
          </div>
        </div>
      </section>
    );
  }

  const canShowPrompt = !isStandalone && !isDismissed && (deferredPrompt || isIOSManualFlow);
  if (!canShowPrompt) return null;

  async function handleInstall() {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        savePromptDismissed(dismissedKey);
        markInstalledPwaBranding({
          tenantId: user?.tenantId,
          slug: user?.tenant?.slug,
          pwaUpdatedAt: user?.tenant?.pwaUpdatedAt,
        });
        setIsDismissed(true);
        setNeedsReinstall(false);
      }
      setDeferredPrompt(null);
    } finally {
      setInstalling(false);
    }
  }

  function handleDismiss() {
    savePromptDismissed(dismissedKey);
    setIsDismissed(true);
  }

  const title = isIOSManualFlow ? `Adicionar ${tenantName} à Tela de Início` : `Instalar app ${tenantName}`;
  const description = isIOSManualFlow
    ? isIOSSafari
      ? 'No iPhone, toque em Compartilhar e escolha "Adicionar à Tela de Início".'
      : getIosInstallInstruction()
    : platform === 'android'
      ? `Acesse ${tenantName} como app, direto pela tela inicial do celular.`
      : `Instale ${tenantName} para abrir em uma janela própria, com experiência parecida com app.`;

  return (
    <section className="mb-4 rounded-2xl border border-accent-soft-border bg-accent-soft px-4 py-3 text-slate-900 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white text-accent-ink shadow-sm">
            {tenantIcon ? <Image src={tenantIcon} alt="" width={36} height={36} unoptimized className="h-full w-full object-cover" /> : <PhoneIcon />}
          </div>
          <div>
            <h2 className="text-sm font-bold">{title}</h2>
            <p className="mt-0.5 text-sm text-slate-700">{description}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
          {!isIOSManualFlow && (
            <button type="button" onClick={handleInstall} disabled={installing} className="rounded-lg bg-brand px-3 py-2 text-xs font-bold text-brand-foreground shadow-sm transition hover:bg-brand-hover disabled:opacity-60">
              {installing ? 'Abrindo...' : 'Instalar'}
            </button>
          )}
          <button type="button" onClick={handleDismiss} className="rounded-lg p-2 text-accent-ink transition hover:bg-white hover:text-accent-ink-hover" aria-label="Ocultar instalação do app">
            <CloseIcon />
          </button>
        </div>
      </div>
    </section>
  );
}
