import type { GroupTerminology } from '@/types';

export interface GroupTerminologyLabels {
  singular: string;
  plural: string;
  shortPlural: string;
  manageTitle: string;
  viewTitle: string;
  exportTitle: string;
}

const LABELS_PT: Record<GroupTerminology, GroupTerminologyLabels> = {
  GRUPOS_CRESCIMENTO: {
    singular: 'Grupo de Crescimento',
    plural: 'Grupos de Crescimento',
    shortPlural: 'Grupos',
    manageTitle: 'Gerenciamento de Grupos',
    viewTitle: 'Visualização de Grupos',
    exportTitle: 'Exportação de Grupos',
  },
  PEQUENOS_GRUPOS: {
    singular: 'Pequeno Grupo',
    plural: 'Pequenos Grupos',
    shortPlural: 'Pequenos Grupos',
    manageTitle: 'Gerenciamento de Pequenos Grupos',
    viewTitle: 'Visualização de Pequenos Grupos',
    exportTitle: 'Exportação de Pequenos Grupos',
  },
  CELULAS: {
    singular: 'Célula',
    plural: 'Células',
    shortPlural: 'Células',
    manageTitle: 'Gerenciamento de Células',
    viewTitle: 'Visualização de Células',
    exportTitle: 'Exportação de Células',
  },
};

const LABELS_EN: Record<GroupTerminology, GroupTerminologyLabels> = {
  GRUPOS_CRESCIMENTO: {
    singular: 'Growth Group',
    plural: 'Growth Groups',
    shortPlural: 'Groups',
    manageTitle: 'Growth Groups Management',
    viewTitle: 'Growth Groups Overview',
    exportTitle: 'Growth Groups Export',
  },
  PEQUENOS_GRUPOS: {
    singular: 'Small Group',
    plural: 'Small Groups',
    shortPlural: 'Small Groups',
    manageTitle: 'Small Groups Management',
    viewTitle: 'Small Groups Overview',
    exportTitle: 'Small Groups Export',
  },
  CELULAS: {
    singular: 'Cell Group',
    plural: 'Cell Groups',
    shortPlural: 'Cell Groups',
    manageTitle: 'Cell Groups Management',
    viewTitle: 'Cell Groups Overview',
    exportTitle: 'Cell Groups Export',
  },
};

export function getGroupTerminologyLabels(
  terminology?: GroupTerminology | null,
  locale = 'pt-BR',
): GroupTerminologyLabels {
  const key: GroupTerminology =
    terminology && terminology in LABELS_PT
      ? terminology
      : 'GRUPOS_CRESCIMENTO';
  if (locale.startsWith('en')) {
    return LABELS_EN[key];
  }
  return LABELS_PT[key];
}
