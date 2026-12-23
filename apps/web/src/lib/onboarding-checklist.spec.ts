import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluateOnboardingChecklist,
  isTenantIdentityCustomized,
} from './onboarding-checklist';
import { DEFAULT_PRIMARY_COLOR, DEFAULT_THEME_PALETTE } from './brand-theme';
import type { DashboardStats } from '@/types';

const emptyStats: DashboardStats = {
  totalMembrosAtivos: 1,
  escalasNaSemana: 0,
  aniversariantesDoMes: 0,
  eventosDoMes: 0,
  ministeriosAtivos: 0,
  pendenciasConfirmacao: 0,
  gruposAtivos: 0,
  onboarding: {
    hasJoinRequest: false,
    hasAnyMinistry: false,
    hasAnyGroup: false,
    hasAnyEvent: false,
  },
};

const fullStats: DashboardStats = {
  totalMembrosAtivos: 5,
  escalasNaSemana: 1,
  aniversariantesDoMes: 0,
  eventosDoMes: 2,
  ministeriosAtivos: 2,
  pendenciasConfirmacao: 0,
  gruposAtivos: 1,
  onboarding: {
    hasJoinRequest: true,
    hasAnyMinistry: true,
    hasAnyGroup: true,
    hasAnyEvent: true,
  },
};

const defaultTenant = {
  logoUrl: null,
  pwaIconUrl: null,
  pwaShortName: null,
  themePalette: DEFAULT_THEME_PALETTE,
  primaryColor: DEFAULT_PRIMARY_COLOR,
};

const customizedTenant = {
  ...defaultTenant,
  logoUrl: 'https://cdn.example.com/logo.png',
};

describe('isTenantIdentityCustomized', () => {
  it('retorna false quando usa apenas os valores padrão', () => {
    assert.equal(isTenantIdentityCustomized(defaultTenant), false);
    assert.equal(isTenantIdentityCustomized({}), false);
  });

  it('retorna true quando logo, ícone, nome curto ou cor foram personalizados', () => {
    assert.equal(isTenantIdentityCustomized({ logoUrl: 'https://x/a.png' }), true);
    assert.equal(isTenantIdentityCustomized({ pwaIconUrl: 'https://x/i.png' }), true);
    assert.equal(isTenantIdentityCustomized({ pwaShortName: 'IBN' }), true);
    assert.equal(isTenantIdentityCustomized({ themePalette: 'emerald' }), true);
    assert.equal(isTenantIdentityCustomized({ primaryColor: '#10b981' }), true);
  });
});

describe('evaluateOnboardingChecklist', () => {
  it('oculta para usuários que não são ADMIN e durante carregamento', () => {
    const staffResult = evaluateOnboardingChecklist({
      role: 'STAFF',
      tenantId: 't-1',
      tenant: defaultTenant,
      stats: emptyStats,
      loading: false,
      storedState: null,
    });
    assert.equal(staffResult.visible, false);

    const loadingResult = evaluateOnboardingChecklist({
      role: 'ADMIN',
      tenantId: 't-1',
      tenant: defaultTenant,
      stats: null,
      loading: true,
      storedState: null,
    });
    assert.equal(loadingResult.visible, false);
  });

  it('garante zero-flash para igrejas veteranas ou dispensadas', () => {
    const veteran = evaluateOnboardingChecklist({
      role: 'ADMIN',
      tenantId: 't-vet',
      tenant: customizedTenant,
      stats: fullStats,
      loading: false,
      storedState: null,
    });
    assert.equal(veteran.visible, false);
    assert.equal(veteran.mode, 'hidden');
    assert.equal(veteran.shouldPersistState, 'completed');

    const dismissed = evaluateOnboardingChecklist({
      role: 'ADMIN',
      tenantId: 't-new',
      tenant: defaultTenant,
      stats: emptyStats,
      loading: false,
      storedState: 'dismissed',
    });
    assert.equal(dismissed.visible, false);
  });

  it('exibe checklist com progresso parcial para igreja nova', () => {
    const result = evaluateOnboardingChecklist({
      role: 'ADMIN',
      tenantId: 't-new',
      tenant: customizedTenant,
      stats: {
        ...emptyStats,
        onboarding: {
          hasJoinRequest: true,
          hasAnyMinistry: false,
          hasAnyGroup: false,
          hasAnyEvent: false,
        },
      },
      loading: false,
      storedState: null,
    });

    assert.equal(result.visible, true);
    assert.equal(result.mode, 'checklist');
    assert.equal(result.completedCount, 2);
    assert.equal(result.totalCount, 4);
    assert.equal(result.shouldPersistState, 'in_progress');
    assert.deepEqual(
      result.steps.map((s) => [s.id, s.done]),
      [
        ['identity', true],
        ['members', true],
        ['ministries_or_groups', false],
        ['events', false],
      ],
    );
  });

  it('reconhece grupo cadastrado ou evento fora do mês atual pelos sinais do banco', () => {
    const result = evaluateOnboardingChecklist({
      role: 'ADMIN',
      tenantId: 't-new',
      tenant: defaultTenant,
      stats: {
        ...emptyStats,
        onboarding: {
          hasJoinRequest: false,
          hasAnyMinistry: false,
          hasAnyGroup: true,
          hasAnyEvent: true,
        },
      },
      loading: false,
      storedState: 'in_progress',
    });

    assert.equal(result.completedCount, 2);
    assert.equal(
      result.steps.find((s) => s.id === 'ministries_or_groups')?.done,
      true,
    );
    assert.equal(result.steps.find((s) => s.id === 'events')?.done, true);
  });

  it('exibe celebração discreta ao completar 4/4 saindo de in_progress', () => {
    const result = evaluateOnboardingChecklist({
      role: 'ADMIN',
      tenantId: 't-new',
      tenant: customizedTenant,
      stats: fullStats,
      loading: false,
      storedState: 'in_progress',
    });

    assert.equal(result.visible, true);
    assert.equal(result.mode, 'celebration');
    assert.equal(result.completedCount, 4);
  });
});
