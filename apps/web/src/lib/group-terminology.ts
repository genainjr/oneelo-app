import type { GroupTerminology } from '@/types';

export interface GroupTerminologyLabels {
  singular: string;
  plural: string;
  shortPlural: string;
  createCta: string;
  activePlural: string;
  unassignedLabel: string;
  searchNameLabel: string;
  manageTitle: string;
  viewTitle: string;
  exportTitle: string;
}

export const GROUP_TERMINOLOGY_CUSTOM_MIN_LENGTH = 2;
export const GROUP_TERMINOLOGY_CUSTOM_MAX_LENGTH = 40;

type PresetGroupTerminology = Exclude<GroupTerminology, 'PERSONALIZADO'>;

const LABELS_PT: Record<PresetGroupTerminology, GroupTerminologyLabels> = {
  GRUPOS_CRESCIMENTO: {
    singular: 'Grupo de Crescimento',
    plural: 'Grupos de Crescimento',
    shortPlural: 'Grupos',
    createCta: 'Novo Grupo',
    activePlural: 'Grupos Ativos',
    unassignedLabel: 'Sem Grupo',
    searchNameLabel: 'Nome do grupo',
    manageTitle: 'Gerenciamento de Grupos',
    viewTitle: 'Visualização de Grupos',
    exportTitle: 'Exportação de Grupos',
  },
  PEQUENOS_GRUPOS: {
    singular: 'Pequeno Grupo',
    plural: 'Pequenos Grupos',
    shortPlural: 'Pequenos Grupos',
    createCta: 'Novo Pequeno Grupo',
    activePlural: 'Pequenos Grupos Ativos',
    unassignedLabel: 'Sem Grupo',
    searchNameLabel: 'Nome do pequeno grupo',
    manageTitle: 'Gerenciamento de Pequenos Grupos',
    viewTitle: 'Visualização de Pequenos Grupos',
    exportTitle: 'Exportação de Pequenos Grupos',
  },
  CELULAS: {
    singular: 'Célula',
    plural: 'Células',
    shortPlural: 'Células',
    createCta: 'Nova Célula',
    activePlural: 'Células Ativas',
    unassignedLabel: 'Sem Célula',
    searchNameLabel: 'Nome da célula',
    manageTitle: 'Gerenciamento de Células',
    viewTitle: 'Visualização de Células',
    exportTitle: 'Exportação de Células',
  },
};

const LABELS_EN: Record<PresetGroupTerminology, GroupTerminologyLabels> = {
  GRUPOS_CRESCIMENTO: {
    singular: 'Growth Group',
    plural: 'Growth Groups',
    shortPlural: 'Groups',
    createCta: 'New Group',
    activePlural: 'Active Groups',
    unassignedLabel: 'No Group',
    searchNameLabel: 'Group name',
    manageTitle: 'Growth Groups Management',
    viewTitle: 'Growth Groups Overview',
    exportTitle: 'Growth Groups Export',
  },
  PEQUENOS_GRUPOS: {
    singular: 'Small Group',
    plural: 'Small Groups',
    shortPlural: 'Small Groups',
    createCta: 'New Small Group',
    activePlural: 'Active Small Groups',
    unassignedLabel: 'No Group',
    searchNameLabel: 'Small group name',
    manageTitle: 'Small Groups Management',
    viewTitle: 'Small Groups Overview',
    exportTitle: 'Small Groups Export',
  },
  CELULAS: {
    singular: 'Cell Group',
    plural: 'Cell Groups',
    shortPlural: 'Cell Groups',
    createCta: 'New Cell Group',
    activePlural: 'Active Cell Groups',
    unassignedLabel: 'No Cell',
    searchNameLabel: 'Cell group name',
    manageTitle: 'Cell Groups Management',
    viewTitle: 'Cell Groups Overview',
    exportTitle: 'Cell Groups Export',
  },
};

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

function buildCustomLabels(custom: string, locale: string): GroupTerminologyLabels {
  if (locale.startsWith('en')) {
    return {
      singular: custom,
      plural: custom,
      shortPlural: custom,
      createCta: `New ${custom}`,
      activePlural: `Active ${custom}`,
      unassignedLabel: `No ${custom}`,
      searchNameLabel: `${custom} name`,
      manageTitle: `${custom} Management`,
      viewTitle: `${custom} Overview`,
      exportTitle: `${custom} Export`,
    };
  }

  return {
    singular: custom,
    plural: custom,
    shortPlural: custom,
    createCta: `Criar ${custom}`,
    activePlural: `${custom} (Ativos)`,
    unassignedLabel: `Sem ${custom}`,
    searchNameLabel: `Nome (${custom})`,
    manageTitle: `Gerenciamento — ${custom}`,
    viewTitle: `Visualização — ${custom}`,
    exportTitle: `Exportação — ${custom}`,
  };
}

export function getGroupTerminologyLabels(
  terminology?: GroupTerminology | null,
  locale = 'pt-BR',
  customName?: string | null,
): GroupTerminologyLabels {
  if (terminology === 'PERSONALIZADO') {
    const sanitized = sanitizeCustomGroupTerminology(customName);
    if (sanitized) {
      return buildCustomLabels(sanitized, locale);
    }
    return locale.startsWith('en')
      ? LABELS_EN.GRUPOS_CRESCIMENTO
      : LABELS_PT.GRUPOS_CRESCIMENTO;
  }

  const key: PresetGroupTerminology =
    terminology && terminology in LABELS_PT
      ? (terminology as PresetGroupTerminology)
      : 'GRUPOS_CRESCIMENTO';
  if (locale.startsWith('en')) {
    return LABELS_EN[key];
  }
  return LABELS_PT[key];
}
