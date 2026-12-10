import { ForbiddenException } from '@nestjs/common';
import { BillingCycle, Plano } from '@prisma/client';

export const PLAN_LABELS: Record<Plano, string> = {
  GRATUITO: 'Gratuito',
  BASICO: 'Essencial',
  PROFISSIONAL: 'Profissional',
};

export const LIMITES_MEMBROS_POR_PLANO: Record<Plano, number | null> = {
  GRATUITO: 50,
  BASICO: 200,
  PROFISSIONAL: null, // Ilimitado
};

export const LIMITES_GESTORES_POR_PLANO: Record<Plano, number | null> = {
  GRATUITO: 2,
  BASICO: 10,
  PROFISSIONAL: null, // Ilimitado
};

export const LIMITES_MINISTERIOS_POR_PLANO: Record<Plano, number | null> = {
  GRATUITO: 3,
  BASICO: null, // Ilimitado
  PROFISSIONAL: null, // Ilimitado
};

export const DEFAULT_UNLIMITED_STORED_LIMIT = 999999;

export const BILLING_PRICES: Record<Plano, Record<BillingCycle, number>> = {
  GRATUITO: { MENSAL: 0, ANUAL: 0 },
  BASICO: { MENSAL: 89, ANUAL: 888 },
  PROFISSIONAL: { MENSAL: 149, ANUAL: 1488 },
};

export function getBillingPrice(plano: Plano, ciclo: BillingCycle): number {
  return BILLING_PRICES[plano]?.[ciclo] ?? 0;
}

export type PlanFeatureKey =
  | 'customLogo'
  | 'scheduleAgendaExportPdfPng'
  | 'curatedThemePalettes'
  | 'customHexTheme'
  | 'exportXlsx'
  | 'financeiro'
  | 'contribuicoesPix'
  | 'siteInstitucional'
  | 'customDomain'
  | 'memberImportSpreadsheet'
  | 'memberCardIndividual'
  | 'memberCardBatchA4'
  | 'documentCenter'
  | 'gruposCrescimento'
  | 'eventRegistrationInternal'
  | 'eventRegistrationPublic';

export type PlanLimitKey =
  | 'maxActiveMembers'
  | 'maxAdminStaffUsers'
  | 'maxActiveMinistries';

export interface PlanCapabilities {
  maxActiveMembers: number | null;
  maxAdminStaffUsers: number | null;
  maxActiveMinistries: number | null;
  customLogo: boolean;
  scheduleAgendaExportPdfPng: boolean;
  curatedThemePalettes: boolean;
  customHexTheme: boolean;
  exportXlsx: boolean;
  financeiro: boolean;
  contribuicoesPix: boolean;
  siteInstitucional: boolean;
  customDomain: boolean;
  memberImportSpreadsheet: boolean;
  memberCardIndividual: boolean;
  memberCardBatchA4: boolean;
  documentCenter: boolean;
  gruposCrescimento: boolean;
  eventRegistrationInternal: boolean;
  eventRegistrationPublic: boolean;
}

export interface TenantPlanData {
  plano: Plano;
  limiteMembros?: number | null;
}

const PLAN_CAPABILITIES_MAP: Record<Plano, PlanCapabilities> = {
  GRATUITO: {
    maxActiveMembers: LIMITES_MEMBROS_POR_PLANO.GRATUITO,
    maxAdminStaffUsers: LIMITES_GESTORES_POR_PLANO.GRATUITO,
    maxActiveMinistries: LIMITES_MINISTERIOS_POR_PLANO.GRATUITO,
    customLogo: true,
    scheduleAgendaExportPdfPng: true,
    curatedThemePalettes: false,
    customHexTheme: false,
    exportXlsx: false,
    financeiro: false,
    contribuicoesPix: false,
    siteInstitucional: false,
    customDomain: false,
    memberImportSpreadsheet: false,
    memberCardIndividual: false,
    memberCardBatchA4: false,
    documentCenter: false,
    gruposCrescimento: false,
    eventRegistrationInternal: false,
    eventRegistrationPublic: false,
  },
  BASICO: {
    maxActiveMembers: LIMITES_MEMBROS_POR_PLANO.BASICO,
    maxAdminStaffUsers: LIMITES_GESTORES_POR_PLANO.BASICO,
    maxActiveMinistries: LIMITES_MINISTERIOS_POR_PLANO.BASICO,
    customLogo: true,
    scheduleAgendaExportPdfPng: true,
    curatedThemePalettes: true,
    customHexTheme: false,
    exportXlsx: true,
    financeiro: true,
    contribuicoesPix: true,
    siteInstitucional: true,
    customDomain: false,
    memberImportSpreadsheet: true,
    memberCardIndividual: true,
    memberCardBatchA4: false,
    documentCenter: true,
    gruposCrescimento: true,
    eventRegistrationInternal: true,
    eventRegistrationPublic: false,
  },
  PROFISSIONAL: {
    maxActiveMembers: LIMITES_MEMBROS_POR_PLANO.PROFISSIONAL,
    maxAdminStaffUsers: LIMITES_GESTORES_POR_PLANO.PROFISSIONAL,
    maxActiveMinistries: LIMITES_MINISTERIOS_POR_PLANO.PROFISSIONAL,
    customLogo: true,
    scheduleAgendaExportPdfPng: true,
    curatedThemePalettes: true,
    customHexTheme: true,
    exportXlsx: true,
    financeiro: true,
    contribuicoesPix: true,
    siteInstitucional: true,
    customDomain: true,
    memberImportSpreadsheet: true,
    memberCardIndividual: true,
    memberCardBatchA4: true,
    documentCenter: true,
    gruposCrescimento: true,
    eventRegistrationInternal: true,
    eventRegistrationPublic: true,
  },
};

const FEATURE_LABELS: Record<PlanFeatureKey, string> = {
  customLogo: 'Logo da igreja',
  scheduleAgendaExportPdfPng: 'Exportação PDF/PNG de Escalas e Agenda',
  curatedThemePalettes: 'Paletas de cores da igreja',
  customHexTheme: 'Cor personalizada (HEX livre)',
  exportXlsx: 'Exportação Excel (.xlsx)',
  financeiro: 'Módulo Financeiro',
  contribuicoesPix: 'Dízimos e Ofertas via PIX',
  siteInstitucional: 'Site Institucional da Igreja',
  customDomain: 'Domínio próprio',
  memberImportSpreadsheet: 'Importação de membros por planilha',
  memberCardIndividual: 'Carteirinha digital de membro',
  memberCardBatchA4: 'Carteirinhas em lote (A4)',
  documentCenter: 'Central de Documentos',
  gruposCrescimento: 'Grupos de Crescimento / Células',
  eventRegistrationInternal: 'Confirmação de Presença e Check-in em Eventos',
  eventRegistrationPublic: 'Inscrição Pública em Eventos no Site',
};

const PLAN_ORDER: Plano[] = [Plano.GRATUITO, Plano.BASICO, Plano.PROFISSIONAL];

export function getPlanLabel(plano: Plano): string {
  return PLAN_LABELS[plano] ?? plano;
}

export function getPlanCapabilities(
  plano: Plano,
  limiteMembros?: number | null,
): PlanCapabilities {
  const base = PLAN_CAPABILITIES_MAP[plano] ?? PLAN_CAPABILITIES_MAP.GRATUITO;
  const effectiveMembers = getEffectiveMemberLimit({ plano, limiteMembros });
  return {
    ...base,
    maxActiveMembers: effectiveMembers,
  };
}

export function getMinimumPlanForFeature(feature: PlanFeatureKey): Plano {
  for (const plano of PLAN_ORDER) {
    if (PLAN_CAPABILITIES_MAP[plano][feature]) {
      return plano;
    }
  }
  return Plano.PROFISSIONAL;
}

export function getNextPlanForLimit(
  currentPlan: Plano,
  limit: PlanLimitKey,
): Plano {
  const currentIdx = PLAN_ORDER.indexOf(currentPlan);
  for (let i = Math.max(0, currentIdx + 1); i < PLAN_ORDER.length; i += 1) {
    const candidate = PLAN_ORDER[i];
    const currentMax = PLAN_CAPABILITIES_MAP[currentPlan][limit];
    const candidateMax = PLAN_CAPABILITIES_MAP[candidate][limit];
    if (candidateMax === null || (currentMax !== null && candidateMax > currentMax)) {
      return candidate;
    }
  }
  return Plano.PROFISSIONAL;
}

export function throwPlanFeatureRestricted(
  feature: PlanFeatureKey,
  options?: { message?: string; requiredPlan?: Plano },
): never {
  const requiredPlan = options?.requiredPlan ?? getMinimumPlanForFeature(feature);
  const planLabel = getPlanLabel(requiredPlan);
  const featureLabel = FEATURE_LABELS[feature];
  const message =
    options?.message ??
    `${featureLabel} está disponível a partir do plano ${planLabel}. Faça upgrade para desbloquear.`;

  throw new ForbiddenException({
    code: 'PLAN_FEATURE_RESTRICTED',
    message,
    feature,
    requiredPlan,
  });
}

export function throwPlanLimitReached(params: {
  limit: PlanLimitKey;
  current: number;
  max: number;
  currentPlan: Plano;
  requiredPlan?: Plano;
  message?: string;
}): never {
  const requiredPlan =
    params.requiredPlan ?? getNextPlanForLimit(params.currentPlan, params.limit);
  const currentPlanLabel = getPlanLabel(params.currentPlan);
  const requiredPlanLabel = getPlanLabel(requiredPlan);

  let defaultMessage: string;
  if (params.limit === 'maxActiveMembers') {
    defaultMessage = `Limite de membros ativos (${params.max}) atingido para o plano ${currentPlanLabel}. Faça upgrade para o plano ${requiredPlanLabel}.`;
  } else if (params.limit === 'maxAdminStaffUsers') {
    defaultMessage = `Limite de usuários gestores (${params.max}) atingido para o plano ${currentPlanLabel}. Faça upgrade para o plano ${requiredPlanLabel}.`;
  } else {
    defaultMessage = `Limite de ministérios ativos (${params.max}) atingido para o plano ${currentPlanLabel}. Faça upgrade para o plano ${requiredPlanLabel}.`;
  }

  throw new ForbiddenException({
    code: 'PLAN_LIMIT_REACHED',
    message: params.message ?? defaultMessage,
    limit: params.limit,
    current: params.current,
    max: params.max,
    requiredPlan,
  });
}

/**
 * Retorna o limite numérico padrão a ser persistido no banco para um plano.
 * - GRATUITO: 50
 * - BASICO: 200
 * - PROFISSIONAL: 999999 (como o schema do banco exige Int not-null, o valor representa ilimitado no armazenamento)
 */
export function getDefaultStoredMemberLimit(plano: Plano): number {
  return LIMITES_MEMBROS_POR_PLANO[plano] ?? DEFAULT_UNLIMITED_STORED_LIMIT;
}

/**
 * Determina se o plano do tenant possui membros ilimitados.
 */
export function isUnlimitedMembers(plano: Plano): boolean {
  return LIMITES_MEMBROS_POR_PLANO[plano] === null;
}

/**
 * Retorna o limite efetivo de membros para um tenant.
 * - Plano PROFISSIONAL: sempre retorna null (ilimitado), independentemente de valores legados em limiteMembros.
 * - Outros planos: utiliza o teto padrão do plano. Se limiteMembros for maior que o padrão (override contratual),
 *   respeita o valor maior.
 */
export function getEffectiveMemberLimit(tenant: TenantPlanData): number | null {
  if (isUnlimitedMembers(tenant.plano)) {
    return null;
  }

  const defaultLimit = LIMITES_MEMBROS_POR_PLANO[tenant.plano] ?? 50;

  if (typeof tenant.limiteMembros === 'number' && tenant.limiteMembros > defaultLimit) {
    return tenant.limiteMembros;
  }

  return defaultLimit;
}

/**
 * Determina se o plano do tenant dá direito a configurar domínio próprio no Portal da Igreja.
 * Atualmente exclusivo do plano PROFISSIONAL.
 */
export function canUseCustomDomain(plano: Plano): boolean {
  return PLAN_CAPABILITIES_MAP[plano]?.customDomain ?? false;
}

export function canAddMember(tenant: TenantPlanData, currentActiveCount: number): boolean {
  const limit = getEffectiveMemberLimit(tenant);
  if (limit === null) {
    return true;
  }
  return currentActiveCount < limit;
}

export function canAddMembersCount(
  tenant: TenantPlanData,
  currentActiveCount: number,
  additionalCount: number,
): boolean {
  if (additionalCount <= 0) {
    return true;
  }
  const limit = getEffectiveMemberLimit(tenant);
  if (limit === null) {
    return true;
  }
  return currentActiveCount + additionalCount <= limit;
}
