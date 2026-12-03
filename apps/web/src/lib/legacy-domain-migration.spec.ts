import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLegacyMigrationTargetUrl,
  shouldShowLegacyMigrationBanner,
} from './legacy-domain-migration';

describe('legacy-domain-migration', () => {
  const canonicalOrigin = 'https://oneelo.com.br';

  it('exibe banner estritamente para oneelo.vercel.app e nunca para oneelo.com.br ou previews aleatorios', () => {
    assert.equal(shouldShowLegacyMigrationBanner('oneelo.vercel.app', canonicalOrigin), true);
    assert.equal(shouldShowLegacyMigrationBanner('oneelo.com.br', canonicalOrigin), false);
    assert.equal(shouldShowLegacyMigrationBanner('www.oneelo.com.br', canonicalOrigin), false);
    assert.equal(
      shouldShowLegacyMigrationBanner('oneelo-git-feat-preview.vercel.app', canonicalOrigin),
      false,
    );
    assert.equal(shouldShowLegacyMigrationBanner('localhost', canonicalOrigin), false);
  });

  it('preserva rotas publicas diretamente no dominio oficial', () => {
    assert.equal(
      buildLegacyMigrationTargetUrl({
        pathname: '/',
        search: '',
        canonicalOrigin,
      }),
      'https://oneelo.com.br/',
    );

    assert.equal(
      buildLegacyMigrationTargetUrl({
        pathname: '/join/ccrv',
        search: '?origem=whatsapp',
        canonicalOrigin,
      }),
      'https://oneelo.com.br/join/ccrv?origem=whatsapp',
    );

    assert.equal(
      buildLegacyMigrationTargetUrl({
        pathname: '/ccrv/cadastro',
        search: '',
        canonicalOrigin,
      }),
      'https://oneelo.com.br/ccrv/cadastro',
    );
  });

  it('direciona rotas /admin* para /admin/login no dominio oficial', () => {
    assert.equal(
      buildLegacyMigrationTargetUrl({
        pathname: '/admin/tenants',
        search: '',
        canonicalOrigin,
        cachedTenantSlug: 'ccrv',
      }),
      'https://oneelo.com.br/admin/login',
    );
  });

  it('preserva ?igreja=<slug> do cache PWA em /login e rotas autenticadas do dashboard', () => {
    assert.equal(
      buildLegacyMigrationTargetUrl({
        pathname: '/login',
        search: '',
        canonicalOrigin,
        cachedTenantSlug: 'ccrv',
      }),
      'https://oneelo.com.br/login?igreja=ccrv',
    );

    assert.equal(
      buildLegacyMigrationTargetUrl({
        pathname: '/personal-panel',
        search: '?tab=escalas',
        canonicalOrigin,
        cachedTenantSlug: 'ccrv',
      }),
      'https://oneelo.com.br/login?igreja=ccrv&redirect=%2Fpersonal-panel%3Ftab%3Descalas',
    );
  });

  it('trata /login sem slug em cache e preserva /activate/*', () => {
    assert.equal(
      buildLegacyMigrationTargetUrl({
        pathname: '/login',
        search: '',
        canonicalOrigin,
        cachedTenantSlug: null,
      }),
      'https://oneelo.com.br/login',
    );

    assert.equal(
      buildLegacyMigrationTargetUrl({
        pathname: '/activate/token-123',
        search: '',
        canonicalOrigin,
        cachedTenantSlug: null,
      }),
      'https://oneelo.com.br/activate/token-123',
    );
  });
});
