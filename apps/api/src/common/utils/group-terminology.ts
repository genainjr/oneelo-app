import { GroupTerminology } from '@prisma/client';

export const GROUP_TERMINOLOGY_CUSTOM_MIN_LENGTH = 2;
export const GROUP_TERMINOLOGY_CUSTOM_MAX_LENGTH = 40;

export interface ResolvedGroupTerminologyLabels {
  plural: string;
  activePlural: string;
  unassignedLabel: string;
  reportTitle: string;
  slug: string;
}

const PRESET_LABELS: Record<
  Exclude<GroupTerminology, 'PERSONALIZADO'>,
  ResolvedGroupTerminologyLabels
> = {
  GRUPOS_CRESCIMENTO: {
    plural: 'Grupos de Crescimento',
    activePlural: 'Grupos Ativos',
    unassignedLabel: 'Sem Grupo',
    reportTitle: 'Saúde — Grupos de Crescimento',
    slug: 'grupos-crescimento',
  },
  PEQUENOS_GRUPOS: {
    plural: 'Pequenos Grupos',
    activePlural: 'Pequenos Grupos Ativos',
    unassignedLabel: 'Sem Grupo',
    reportTitle: 'Saúde — Pequenos Grupos',
    slug: 'pequenos-grupos',
  },
  CELULAS: {
    plural: 'Células',
    activePlural: 'Células Ativas',
    unassignedLabel: 'Sem Célula',
    reportTitle: 'Saúde — Células',
    slug: 'celulas',
  },
};

/**
 * Sanitiza e normaliza o termo personalizado de grupos:
 * remove tags/caracteres de controle, colapsa espaços e limita a 40 caracteres.
 */
export function sanitizeCustomGroupTerminology(
  raw?: string | null,
): string | null {
  if (typeof raw !== 'string') return null;

  const cleaned = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001F\u007F<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, GROUP_TERMINOLOGY_CUSTOM_MAX_LENGTH)
    .trim();

  return cleaned.length > 0 ? cleaned : null;
}

function toAsciiSlug(value: string): string {
  const slug = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'grupos';
}

/**
 * Resolve os rótulos de relatório/exportação a partir da terminologia do tenant,
 * aplicando fallback seguro para GRUPOS_CRESCIMENTO caso o termo personalizado seja vazio/nulo.
 */
export function resolveGroupTerminologyLabels(
  terminology?: GroupTerminology | string | null,
  customName?: string | null,
): ResolvedGroupTerminologyLabels {
  if (terminology === GroupTerminology.PERSONALIZADO) {
    const custom = sanitizeCustomGroupTerminology(customName);
    if (custom) {
      return {
        plural: custom,
        activePlural: `${custom} (Ativos)`,
        unassignedLabel: `Sem ${custom}`,
        reportTitle: `Saúde — ${custom}`,
        slug: toAsciiSlug(custom),
      };
    }
    return PRESET_LABELS.GRUPOS_CRESCIMENTO;
  }

  if (
    terminology &&
    terminology in PRESET_LABELS
  ) {
    return PRESET_LABELS[terminology as Exclude<GroupTerminology, 'PERSONALIZADO'>];
  }

  return PRESET_LABELS.GRUPOS_CRESCIMENTO;
}
