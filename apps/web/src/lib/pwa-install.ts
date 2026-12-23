export type PwaInstallPlatform = 'android' | 'ios' | 'desktop' | 'unknown';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export function isStandaloneMode() {
  if (typeof window === 'undefined') return false;

  const navigatorWithStandalone = window.navigator as Navigator & { standalone?: boolean };

  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    navigatorWithStandalone.standalone === true
  );
}

export function isIOSDevice(): boolean {
  if (typeof window === 'undefined') return false;

  const userAgent = window.navigator.userAgent.toLowerCase();
  const maxTouchPoints = window.navigator.maxTouchPoints ?? 0;

  return (
    /iphone|ipad|ipod/.test(userAgent) ||
    (userAgent.includes('macintosh') && maxTouchPoints > 1)
  );
}

export function detectInstallPlatform(): PwaInstallPlatform {
  if (typeof window === 'undefined') return 'unknown';

  if (isIOSDevice()) return 'ios';

  const userAgent = window.navigator.userAgent.toLowerCase();
  if (/android/.test(userAgent)) return 'android';
  if (/windows|macintosh|linux/.test(userAgent)) return 'desktop';

  return 'unknown';
}

export function isSafariOnIOS() {
  if (typeof window === 'undefined') return false;

  const userAgent = window.navigator.userAgent.toLowerCase();
  const isSafari =
    /safari/.test(userAgent) && !/crios|fxios|edgios|opios|opt/.test(userAgent);

  return isIOSDevice() && isSafari;
}

export function getIosInstallInstruction(): string {
  return isSafariOnIOS()
    ? 'Toque em Compartilhar → Adicionar à Tela de Início'
    : 'Abra no Safari → Compartilhar → Adicionar à Tela de Início';
}

