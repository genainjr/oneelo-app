import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTenantPwaHeadMetadata,
  canUseCachedTenantOnLogin,
  hasCustomTenantPwa,
  isStandalonePwaContext,
  syncTenantPwaHead,
} from './pwa-branding';

describe('canUseCachedTenantOnLogin', () => {
  it('bloqueia uso do cache ao acessar /login diretamente no navegador sem ?igreja=', () => {
    assert.equal(
      canUseCachedTenantOnLogin({
        querySlug: null,
        sourceParam: null,
        isStandaloneDisplayMode: false,
      }),
      false,
    );
    assert.equal(
      canUseCachedTenantOnLogin({
        querySlug: '   ',
        sourceParam: undefined,
        isStandaloneDisplayMode: false,
      }),
      false,
    );
  });

  it('permite identificar igreja quando ha slug explicito na URL', () => {
    assert.equal(
      canUseCachedTenantOnLogin({
        querySlug: 'ccrv',
        sourceParam: null,
        isStandaloneDisplayMode: false,
      }),
      true,
    );
  });

  it('mantem fallback do cache quando aberto em modo PWA instalado ou com ?source=pwa', () => {
    assert.equal(
      canUseCachedTenantOnLogin({
        querySlug: null,
        sourceParam: null,
        isStandaloneDisplayMode: true,
      }),
      true,
    );
    assert.equal(
      canUseCachedTenantOnLogin({
        querySlug: null,
        sourceParam: 'pwa',
        isStandaloneDisplayMode: false,
      }),
      true,
    );
  });
});

describe('isStandalonePwaContext', () => {
  it('retorna true quando source=pwa sem depender de window', () => {
    assert.equal(isStandalonePwaContext('pwa'), true);
    assert.equal(isStandalonePwaContext(null), false);
  });

  it('detecta standalone via navigator.standalone ou matchMedia no browser', () => {
    const originalWindow = (globalThis as { window?: unknown }).window;

    try {
      (globalThis as { window?: unknown }).window = {
        navigator: { standalone: true },
        matchMedia: () => ({ matches: false }),
      };
      assert.equal(isStandalonePwaContext(null), true);

      (globalThis as { window?: unknown }).window = {
        navigator: { standalone: false },
        matchMedia: (query: string) => ({
          matches: query === '(display-mode: standalone)',
        }),
      };
      assert.equal(isStandalonePwaContext(null), true);

      (globalThis as { window?: unknown }).window = {
        navigator: { standalone: false },
        matchMedia: () => ({ matches: false }),
      };
      assert.equal(isStandalonePwaContext(null), false);
    } finally {
      if (originalWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = originalWindow;
      }
    }
  });
});

describe('buildTenantPwaHeadMetadata e syncTenantPwaHead', () => {
  const fullTenant = {
    nome: 'Comunidade Cristã Resgate de Vida',
    slug: 'ccrv',
    logoUrl: 'https://cdn.example.com/logo.png',
    pwaShortName: ' CCRV ',
    pwaIconUrl: 'https://cdn.example.com/tenants/t1/pwa/v1/icon-512.png',
    pwaIconKey: 'tenants/t1/pwa/v1/icon-512.png',
    pwaUpdatedAt: '2026-07-18T12:00:00.000Z',
  };

  it('gera metadados customizados com manifest estavel (sem query ?v=) e icone 180x180', () => {
    assert.equal(hasCustomTenantPwa(fullTenant), true);
    assert.deepEqual(buildTenantPwaHeadMetadata(fullTenant), {
      isCustomPwa: true,
      manifest: '/api/pwa/ccrv/manifest.webmanifest',
      appTitle: 'CCRV',
      iconUrl: 'https://cdn.example.com/tenants/t1/pwa/v1/icon-512.png',
      appleIconUrl: 'https://cdn.example.com/tenants/t1/pwa/v1/icon-180.png',
    });
  });

  it('faz fallback para One Elo quando identidade PWA da igreja esta incompleta', () => {
    assert.equal(hasCustomTenantPwa({ ...fullTenant, pwaIconKey: null }), false);
    assert.deepEqual(buildTenantPwaHeadMetadata({ ...fullTenant, pwaIconKey: null }), {
      isCustomPwa: false,
      manifest: '/manifest.webmanifest',
      appTitle: 'One Elo',
      iconUrl: '/icon-512.png',
      appleIconUrl: '/apple-touch-icon.png',
    });
  });

  it('sincroniza tags no document.head preservando URL de manifest estavel para Android e iOS', () => {
    const originalDocument = (globalThis as { document?: unknown }).document;
    type StubEl = {
      tag: string;
      rel?: string;
      sizes?: string;
      type?: string;
      name?: string;
      content?: string;
      href?: string;
      setAttribute: (k: string, v: string) => void;
      getAttribute: (k: string) => string | null;
    };
    const elements: StubEl[] = [];
    const makeEl = (tag: string): StubEl => {
      const el: StubEl = {
        tag,
        content: '',
        setAttribute(k, v) {
          (this as Record<string, unknown>)[k] = v;
        },
        getAttribute(k) {
          const val = (this as Record<string, unknown>)[k];
          return typeof val === 'string' ? val : null;
        },
      };
      return el;
    };

    try {
      (globalThis as { document?: unknown }).document = {
        title: 'Dashboard',
        head: {
          querySelector(selector: string) {
            if (selector === 'link[rel="manifest"]') {
              return elements.find((e) => e.tag === 'link' && e.rel === 'manifest') ?? null;
            }
            if (selector === 'link[rel="apple-touch-icon"]') {
              return elements.find((e) => e.tag === 'link' && e.rel === 'apple-touch-icon') ?? null;
            }
            if (selector === 'meta[name="apple-mobile-web-app-title"]') {
              return (
                elements.find((e) => e.tag === 'meta' && e.name === 'apple-mobile-web-app-title') ??
                null
              );
            }
            if (selector === 'meta[name="application-name"]') {
              return elements.find((e) => e.tag === 'meta' && e.name === 'application-name') ?? null;
            }
            if (selector === 'meta[name="theme-color"]') {
              return elements.find((e) => e.tag === 'meta' && e.name === 'theme-color') ?? null;
            }
            return null;
          },
          appendChild(el: StubEl) {
            elements.push(el);
            return el;
          },
        },
        createElement: makeEl,
      };

      syncTenantPwaHead(fullTenant);

      assert.equal(
        elements.find((e) => e.rel === 'manifest')?.getAttribute('href'),
        '/api/pwa/ccrv/manifest.webmanifest',
      );
      assert.equal(
        elements.find((e) => e.rel === 'apple-touch-icon')?.getAttribute('href'),
        'https://cdn.example.com/tenants/t1/pwa/v1/icon-180.png',
      );
      assert.equal(
        elements.find((e) => e.name === 'apple-mobile-web-app-title')?.content,
        'CCRV',
      );
      assert.equal(elements.find((e) => e.name === 'application-name')?.content, 'CCRV');
    } finally {
      if (originalDocument === undefined) {
        delete (globalThis as { document?: unknown }).document;
      } else {
        (globalThis as { document?: unknown }).document = originalDocument;
      }
    }
  });

  it('registra versão atual silenciosamente na primeira abertura sem localStorage prévio (iOS standalone)', async () => {
    const { isInstalledPwaBrandingCurrent, readStoredInstalledPwaBrandingVersion } = await import(
      './pwa-branding.ts'
    );
    const originalWindow = (globalThis as { window?: unknown }).window;
    const originalLocalStorage = (globalThis as { localStorage?: unknown }).localStorage;
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };
    (globalThis as { window?: unknown }).window = {};
    (globalThis as { localStorage?: unknown }).localStorage = mockStorage;

    try {
      assert.equal(
        readStoredInstalledPwaBrandingVersion({ tenantId: 't1', slug: 'ccrv' }),
        null,
      );
      assert.equal(
        isInstalledPwaBrandingCurrent({
          tenantId: 't1',
          slug: 'ccrv',
          pwaUpdatedAt: '2026-06-01T00:00:00.000Z',
        }),
        true,
      );
      assert.equal(
        readStoredInstalledPwaBrandingVersion({ tenantId: 't1', slug: 'ccrv' }),
        '2026-06-01T00:00:00.000Z:5',
      );
      assert.equal(
        isInstalledPwaBrandingCurrent({
          tenantId: 't1',
          slug: 'ccrv',
          pwaUpdatedAt: '2026-06-02T00:00:00.000Z',
        }),
        false,
      );
    } finally {
      if (originalWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = originalWindow;
      }
      if (originalLocalStorage === undefined) {
        delete (globalThis as { localStorage?: unknown }).localStorage;
      } else {
        (globalThis as { localStorage?: unknown }).localStorage = originalLocalStorage;
      }
    }
  });
});
