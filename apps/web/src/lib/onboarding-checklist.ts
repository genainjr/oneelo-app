import { DEFAULT_PRIMARY_COLOR, DEFAULT_THEME_PALETTE } from './brand-theme';
import type { AuthUser, DashboardStats, Role } from '@/types';

export type OnboardingChecklistStoredState =
  | 'in_progress'
  | 'completed'
  | 'dismissed';

export type OnboardingChecklistMode = 'hidden' | 'checklist' | 'celebration';

export type OnboardingStepId =
  | 'identity'
  | 'members'
  | 'ministries_or_groups'
  | 'events';

export interface OnboardingChecklistStep {
  id: OnboardingStepId;
  done: boolean;
  href: string;
}

export interface OnboardingChecklistEvaluation {
  visible: boolean;
  mode: OnboardingChecklistMode;
  steps: OnboardingChecklistStep[];
  completedCount: number;
  totalCount: number;
  shouldPersistState: OnboardingChecklistStoredState | null;
}

const STORAGE_KEY_PREFIX = 'oneelo:onboarding-checklist:';

export function getOnboardingStorageKey(tenantId: string): string {
  return `${STORAGE_KEY_PREFIX}${tenantId}`;
}

export function readOnboardingChecklistState(
  tenantId?: string | null,
): OnboardingChecklistStoredState | null {
  if (!tenantId || typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(getOnboardingStorageKey(tenantId));
    if (
      value === 'in_progress' ||
      value === 'completed' ||
      value === 'dismissed'
    ) {
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeOnboardingChecklistState(
  tenantId: string,
  state: OnboardingChecklistStoredState,
): void {
  if (!tenantId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getOnboardingStorageKey(tenantId), state);
  } catch {
    // Ignora falhas de armazenamento (ex.: modo privado restrito)
  }
}

/**
 * Considera a identidade personalizada quando o tenant já definiu logo,
 * ícone PWA, nome curto do app ou cor/paleta diferente do padrão inicial.
 */
export function isTenantIdentityCustomized(
  tenant?: Pick<
    NonNullable<AuthUser['tenant']>,
    'logoUrl' | 'pwaIconUrl' | 'pwaShortName' | 'themePalette' | 'primaryColor'
  > | null,
): boolean {
  if (!tenant) return false;
  if (tenant.logoUrl?.trim()) return true;
  if (tenant.pwaIconUrl?.trim()) return true;
  if (tenant.pwaShortName?.trim()) return true;
  if (tenant.themePalette && tenant.themePalette !== DEFAULT_THEME_PALETTE) {
    return true;
  }
  if (
    tenant.primaryColor &&
    tenant.primaryColor.trim().toLowerCase() !== DEFAULT_PRIMARY_COLOR.toLowerCase()
  ) {
    return true;
  }
  return false;
}

/**
 * Máquina de estados zero-flash do checklist de Primeiros Passos:
 * - Nunca exibe para não-ADMIN, durante loading ou quando já dispensado/concluído.
 * - Igrejas veteranas que já têm os 4 passos no banco recebem `completed` direto sem flash.
 * - Igrejas que completam 4/4 durante o uso (`in_progress` -> 4/4) veem a celebração discreta.
 */
export function evaluateOnboardingChecklist(params: {
  role?: Role | null;
  tenantId?: string | null;
  tenant?: Pick<
    NonNullable<AuthUser['tenant']>,
    'logoUrl' | 'pwaIconUrl' | 'pwaShortName' | 'themePalette' | 'primaryColor'
  > | null;
  stats: DashboardStats | null;
  loading: boolean;
  storedState: OnboardingChecklistStoredState | null;
}): OnboardingChecklistEvaluation {
  const { role, tenantId, tenant, stats, loading, storedState } = params;

  const emptyResult: OnboardingChecklistEvaluation = {
    visible: false,
    mode: 'hidden',
    steps: [],
    completedCount: 0,
    totalCount: 4,
    shouldPersistState: null,
  };

  if (role !== 'ADMIN' || !tenantId || !tenant) {
    return emptyResult;
  }

  if (storedState === 'dismissed' || storedState === 'completed') {
    return emptyResult;
  }

  if (loading || !stats) {
    return emptyResult;
  }

  const steps: OnboardingChecklistStep[] = [
    {
      id: 'identity',
      done: isTenantIdentityCustomized(tenant),
      href: '/configuracoes/identidade-app',
    },
    {
      id: 'members',
      done:
        (stats.totalMembrosAtivos ?? 0) > 1 ||
        Boolean(stats.onboarding?.hasJoinRequest),
      href: '/membros?novo=1',
    },
    {
      id: 'ministries_or_groups',
      done:
        (stats.ministeriosAtivos ?? 0) > 0 ||
        (stats.gruposAtivos ?? 0) > 0 ||
        Boolean(stats.onboarding?.hasAnyMinistry) ||
        Boolean(stats.onboarding?.hasAnyGroup),
      href: '/ministerios?novo=1',
    },
    {
      id: 'events',
      done:
        (stats.eventosDoMes ?? 0) > 0 ||
        Boolean(stats.onboarding?.hasAnyEvent),
      href: '/agenda?novo=1',
    },
  ];

  const completedCount = steps.filter((step) => step.done).length;
  const allCompleted = completedCount === steps.length;

  if (allCompleted) {
    if (storedState === 'in_progress') {
      return {
        visible: true,
        mode: 'celebration',
        steps,
        completedCount,
        totalCount: steps.length,
        shouldPersistState: null,
      };
    }

    return {
      visible: false,
      mode: 'hidden',
      steps,
      completedCount,
      totalCount: steps.length,
      shouldPersistState: 'completed',
    };
  }

  return {
    visible: true,
    mode: 'checklist',
    steps,
    completedCount,
    totalCount: steps.length,
    shouldPersistState: storedState === 'in_progress' ? null : 'in_progress',
  };
}
