import type {
  BillingCycle,
  PlanCapabilities,
  PlanFeatureKey,
  PlanLimitKey,
  Plano,
} from '@/types';

export const PLAN_LABELS: Record<Plano, string> = {
  GRATUITO: 'Gratuito',
  BASICO: 'Essencial',
  PROFISSIONAL: 'Profissional',
};

export const DEFAULT_PLAN_MEMBER_LIMITS: Record<Plano, number> = {
  GRATUITO: 50,
  BASICO: 200,
  PROFISSIONAL: 999999,
};

export const DEFAULT_WHATSAPP_TEMPLATE =
  'Olá! Tenho interesse no plano {plano} da One Elo para a igreja {igreja}.';

export function getPlanLabel(plano?: Plano | string | null): string {
  if (!plano) return PLAN_LABELS.GRATUITO;
  return PLAN_LABELS[plano as Plano] ?? String(plano);
}

export function getDefaultPlanCapabilities(
  plano?: Plano | null,
  storedMemberLimit?: number | null,
): PlanCapabilities {
  const effectivePlano: Plano = plano ?? 'GRATUITO';
  const baseLimit =
    effectivePlano === 'PROFISSIONAL'
      ? null
      : effectivePlano === 'BASICO'
        ? Math.max(200, storedMemberLimit ?? 200)
        : Math.max(50, storedMemberLimit ?? 50);

  if (effectivePlano === 'PROFISSIONAL') {
    return {
      maxActiveMembers: null,
      maxAdminStaffUsers: null,
      maxActiveMinistries: null,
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
    };
  }

  if (effectivePlano === 'BASICO') {
    return {
      maxActiveMembers: baseLimit,
      maxAdminStaffUsers: 10,
      maxActiveMinistries: null,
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
    };
  }

  return {
    maxActiveMembers: baseLimit,
    maxAdminStaffUsers: 2,
    maxActiveMinistries: 3,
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
  };
}

export interface PlanCatalogItem {
  id: Plano;
  name: string;
  badge?: string;
  tagline: string;
  monthlyPrice: number;
  annualMonthlyPrice: number;
  annualTotalPrice: number;
  annualDiscountLabel?: string;
  highlighted?: boolean;
  activationType: 'SELF_SERVICE' | 'COMMERCIAL';
  ctaLabel: string;
  limitsSummary: {
    activeMembers: string;
    visitors: string;
    managers: string;
    ministries: string;
  };
  highlights: Array<{ text: string; comingSoon?: boolean }>;
  capabilities: PlanCapabilities;
}

export const PLAN_CATALOG: PlanCatalogItem[] = [
  {
    id: 'GRATUITO',
    name: PLAN_LABELS.GRATUITO,
    badge: 'Sem cartão de crédito',
    tagline: 'Para organizar secretaria, ministérios, escalas e agenda desde o primeiro dia.',
    monthlyPrice: 0,
    annualMonthlyPrice: 0,
    annualTotalPrice: 0,
    activationType: 'SELF_SERVICE',
    ctaLabel: 'Começar Grátis Agora',
    limitsSummary: {
      activeMembers: 'Até 50 membros ativos',
      visitors: 'Visitantes ilimitados (QR Code)',
      managers: 'Até 2 gestores (membros livres)',
      ministries: 'Até 3 ministérios ativos',
    },
    highlights: [
      { text: 'Até 50 membros ativos + visitantes ilimitados' },
      { text: 'Escalas, Agenda e sincronização Google/Apple/Outlook' },
      { text: 'Exportação PDF/PNG de Escalas e Agenda com logo da igreja' },
      { text: 'Auto-cadastro público via Link e QR Code com triagem' },
      { text: 'App PWA instalável com Push Notifications e tema padrão' },
    ],
    capabilities: getDefaultPlanCapabilities('GRATUITO'),
  },
  {
    id: 'BASICO',
    name: PLAN_LABELS.BASICO,
    badge: 'Sem fidelidade',
    tagline: 'Gestão completa para igrejas em crescimento com tesouraria, PIX e site próprio.',
    monthlyPrice: 89,
    annualMonthlyPrice: 74,
    annualTotalPrice: 888,
    annualDiscountLabel: 'Economize R$ 180/ano (~2 meses grátis)',
    activationType: 'COMMERCIAL',
    ctaLabel: 'Contratar Essencial',
    limitsSummary: {
      activeMembers: 'Até 200 membros ativos',
      visitors: 'Visitantes ilimitados',
      managers: 'Até 10 gestores',
      ministries: 'Ministérios ilimitados',
    },
    highlights: [
      { text: 'Tudo do Gratuito + até 200 membros ativos e ministérios ilimitados' },
      { text: 'Financeiro completo + contas recorrentes + extrato PDF' },
      { text: 'Dízimos e Ofertas PIX (0% taxa) no App, Site e Telão QR' },
      { text: 'Site Institucional da igreja + notícias + paletas curadas' },
      { text: 'Central de Documentos + Carteirinha Digital individual + importação' },
      { text: 'Exportação de dados em Excel (.xlsx) e CSV' },
      { text: 'Grupos de Crescimento / Pequenos Grupos / Células + chamada 30s' },
      { text: 'Confirmação de presença de membros e Check-in com QR Code em eventos' },
      { text: 'Ministério Kids', comingSoon: true },
    ],
    capabilities: getDefaultPlanCapabilities('BASICO'),
  },
  {
    id: 'PROFISSIONAL',
    name: PLAN_LABELS.PROFISSIONAL,
    badge: 'Mais Escolhido',
    tagline: 'Escala ilimitada, identidade visual livre, domínio próprio e onboarding assistido.',
    monthlyPrice: 149,
    annualMonthlyPrice: 124,
    annualTotalPrice: 1488,
    annualDiscountLabel: 'Economize R$ 300/ano (~2 meses grátis)',
    highlighted: true,
    activationType: 'COMMERCIAL',
    ctaLabel: 'Contratar Profissional',
    limitsSummary: {
      activeMembers: 'Membros ilimitados',
      visitors: 'Visitantes ilimitados',
      managers: 'Gestores ilimitados',
      ministries: 'Ministérios ilimitados',
    },
    highlights: [
      { text: 'Membros, gestores e ministérios 100% ilimitados' },
      { text: 'Inscrições públicas em eventos no site + comprovante QR Code + link compartilhável' },
      { text: 'Domínio próprio (suaigreja.com.br) com SSL automático' },
      { text: 'Cor personalizada (HEX livre) no App, Site e Documentos' },
      { text: 'Carteirinhas em Lote Gráfica A4 + apoio na migração' },
      { text: 'Atendimento prioritário no WhatsApp + implantação assistida' },
      { text: 'Conciliação bancária OFX e Gestão de Patrimônio', comingSoon: true },
    ],
    capabilities: getDefaultPlanCapabilities('PROFISSIONAL'),
  },
];

export interface ComparisonCell {
  label: string;
  included: boolean;
  comingSoon?: boolean;
}

export interface PlanComparisonRow {
  feature: string;
  comingSoon?: boolean;
  values: Record<Plano, ComparisonCell>;
}

export interface PlanComparisonSection {
  category: string;
  rows: PlanComparisonRow[];
}

export const PLAN_COMPARISON_SECTIONS: PlanComparisonSection[] = [
  {
    category: 'Cotas e Pessoas',
    rows: [
      {
        feature: 'Membros Ativos',
        values: {
          GRATUITO: { label: 'Até 50', included: true },
          BASICO: { label: 'Até 200', included: true },
          PROFISSIONAL: { label: 'Ilimitado', included: true },
        },
      },
      {
        feature: 'Visitantes (QR Code / Link)',
        values: {
          GRATUITO: { label: 'Ilimitado', included: true },
          BASICO: { label: 'Ilimitado', included: true },
          PROFISSIONAL: { label: 'Ilimitado', included: true },
        },
      },
      {
        feature: 'Usuários Gestores (ADMIN + STAFF)',
        values: {
          GRATUITO: { label: 'Até 2', included: true },
          BASICO: { label: 'Até 10', included: true },
          PROFISSIONAL: { label: 'Ilimitado', included: true },
        },
      },
      {
        feature: 'Ministérios Ativos',
        values: {
          GRATUITO: { label: 'Até 3', included: true },
          BASICO: { label: 'Ilimitado', included: true },
          PROFISSIONAL: { label: 'Ilimitado', included: true },
        },
      },
      {
        feature: 'Importação de Membros por Planilha',
        values: {
          GRATUITO: { label: '—', included: false },
          BASICO: { label: 'Incluso', included: true },
          PROFISSIONAL: { label: 'Incluso + Apoio', included: true },
        },
      },
    ],
  },
  {
    category: 'Rotina Ministerial e Comunicação',
    rows: [
      {
        feature: 'Escalas, Agenda e Calendários (Google/Apple/Outlook)',
        values: {
          GRATUITO: { label: 'Incluso', included: true },
          BASICO: { label: 'Incluso', included: true },
          PROFISSIONAL: { label: 'Incluso', included: true },
        },
      },
      {
        feature: 'Exportação PDF/PNG de Escalas e Agenda (com logo)',
        values: {
          GRATUITO: { label: 'Incluso', included: true },
          BASICO: { label: 'Incluso', included: true },
          PROFISSIONAL: { label: 'Incluso', included: true },
        },
      },
      {
        feature: 'App PWA Instalável + Push Notifications',
        values: {
          GRATUITO: { label: 'Tema padrão + logo', included: true },
          BASICO: { label: 'Paletas curadas', included: true },
          PROFISSIONAL: { label: 'Cor HEX livre', included: true },
        },
      },
      {
        feature: 'Exportação Excel (.xlsx)',
        values: {
          GRATUITO: { label: '—', included: false },
          BASICO: { label: 'Incluso', included: true },
          PROFISSIONAL: { label: 'Incluso', included: true },
        },
      },
      {
        feature: 'Inscrições, Confirmação de Presença e Check-in QR Code em Eventos',
        values: {
          GRATUITO: { label: '—', included: false },
          BASICO: { label: 'Membros internos + Check-in', included: true },
          PROFISSIONAL: { label: 'Membros + Inscrição pública no site', included: true },
        },
      },
    ],
  },
  {
    category: 'Tesouraria, Documentos e Presença Digital',
    rows: [
      {
        feature: 'Financeiro Completo + Contas Recorrentes + Extrato PDF',
        values: {
          GRATUITO: { label: '—', included: false },
          BASICO: { label: 'Incluso', included: true },
          PROFISSIONAL: { label: 'Incluso', included: true },
        },
      },
      {
        feature: 'Dízimos e Ofertas PIX (0% taxa) + Telão QR Code',
        values: {
          GRATUITO: { label: '—', included: false },
          BASICO: { label: 'App + Site + Telão', included: true },
          PROFISSIONAL: { label: 'App + Site + Telão', included: true },
        },
      },
      {
        feature: 'Conciliação Bancária OFX',
        comingSoon: true,
        values: {
          GRATUITO: { label: '—', included: false },
          BASICO: { label: '—', included: false },
          PROFISSIONAL: { label: 'Em breve', included: true, comingSoon: true },
        },
      },
      {
        feature: 'Central de Documentos + Carteirinha Digital (QR)',
        values: {
          GRATUITO: { label: '—', included: false },
          BASICO: { label: 'Individual + Central', included: true },
          PROFISSIONAL: { label: 'Individual + Lote A4', included: true },
        },
      },
      {
        feature: 'Site Institucional da Igreja + Notícias',
        values: {
          GRATUITO: { label: '—', included: false },
          BASICO: { label: 'oneelo.../suaigreja', included: true },
          PROFISSIONAL: { label: 'Incluso', included: true },
        },
      },
      {
        feature: 'Domínio Próprio (suaigreja.com.br) + SSL',
        values: {
          GRATUITO: { label: '—', included: false },
          BASICO: { label: '—', included: false },
          PROFISSIONAL: { label: 'Incluso', included: true },
        },
      },
      {
        feature: 'Grupos de Crescimento / Células',
        values: {
          GRATUITO: { label: '—', included: false },
          BASICO: { label: 'Incluso', included: true },
          PROFISSIONAL: { label: 'Incluso', included: true },
        },
      },
      {
        feature: 'Ministério Kids e Patrimônio',
        comingSoon: true,
        values: {
          GRATUITO: { label: '—', included: false },
          BASICO: { label: 'Kids', included: true, comingSoon: true },
          PROFISSIONAL: { label: 'Kids + Patrimônio', included: true, comingSoon: true },
        },
      },
    ],
  },
];

export interface UpgradeGateMetadata {
  requiredPlan: Plano;
  title: string;
  description: string;
  highlights: string[];
}

export const PLAN_FEATURE_GATE_COPY: Record<PlanFeatureKey, UpgradeGateMetadata> = {
  customLogo: {
    requiredPlan: 'GRATUITO',
    title: 'Logo da igreja',
    description: 'Recurso disponível em todos os planos da One Elo.',
    highlights: [],
  },
  scheduleAgendaExportPdfPng: {
    requiredPlan: 'GRATUITO',
    title: 'Exportação PDF/PNG de Escalas e Agenda',
    description: 'Recurso disponível em todos os planos da One Elo.',
    highlights: [],
  },
  financeiro: {
    requiredPlan: 'BASICO',
    title: 'Desbloqueie a Gestão Financeira e Dízimos PIX',
    description:
      'Controle dízimos, ofertas, despesas, contas recorrentes, anexos de comprovantes e extrato PDF oficial com transparência total para sua igreja.',
    highlights: [
      'Lançamentos de entradas, saídas e contas recorrentes',
      'Extrato financeiro em PDF com logo e assinatura da igreja',
      'Dízimos e Ofertas PIX com 0% de taxa no App, Site e Telão QR',
      'Permissões granulares (Visualizador, Operador, Aprovador e Gestor)',
    ],
  },
  contribuicoesPix: {
    requiredPlan: 'BASICO',
    title: 'Ative Dízimos e Ofertas via PIX (0% taxa)',
    description:
      'Permita que os membros contribuam pelo App, pelo Site da Comunidade e pelo Telão QR Code diretamente para a conta da igreja, sem intermediários.',
    highlights: [
      'QR Code PIX dinâmico e Copia e Cola com 0% de comissão',
      'Histórico individual de contribuições no Painel Pessoal',
      'Integração direta com o módulo Financeiro',
    ],
  },
  siteInstitucional: {
    requiredPlan: 'BASICO',
    title: 'Publique o Site Institucional da sua Igreja',
    description:
      'Tenha uma página pública moderna para sua comunidade com horários de cultos, notícias, sobre a igreja, endereço no mapa, PIX e agenda.',
    highlights: [
      'Endereço pronto e responsivo no padrão da sua igreja',
      'Editor simples de horários, banner, pastores e informativos',
      'Integrado automaticamente à Agenda e ao PIX da tesouraria',
    ],
  },
  customDomain: {
    requiredPlan: 'PROFISSIONAL',
    title: 'Conecte o Domínio Próprio da sua Igreja',
    description:
      'Use o domínio oficial da sua igreja (ex: suaigreja.com.br) com certificado SSL automático e zero marca de terceiros na URL.',
    highlights: [
      'Domínio próprio (apex + www) com SSL automático',
      'Membros, gestores e ministérios 100% ilimitados',
      'Cor personalizada (HEX livre) e Carteirinhas em Lote A4',
    ],
  },
  documentCenter: {
    requiredPlan: 'BASICO',
    title: 'Central de Documentos e Histórico de Emissões',
    description:
      'Centralize carteirinhas digitais, relatórios e histórico versionado de documentos gerados pela secretaria da igreja em um só lugar.',
    highlights: [
      'Histórico completo de PDFs e PNGs emitidos pela igreja',
      'Emissão e re-download rápido de Carteirinhas Digitais',
      'Acesso seguro restrito à secretaria e administradores',
    ],
  },
  memberCardIndividual: {
    requiredPlan: 'BASICO',
    title: 'Carteirinha Digital do Membro com QR Code',
    description:
      'Emita carteirinhas oficiais em PDF e PNG com foto, cargo e QR Code de validação pública para cada membro ativo da sua igreja.',
    highlights: [
      'Download individual em PDF/PNG com identidade da igreja',
      'QR Code oficial para conferência em tempo real',
      'Disponível na Secretaria e no Painel Pessoal do membro',
    ],
  },
  memberCardBatchA4: {
    requiredPlan: 'PROFISSIONAL',
    title: 'Impressão de Carteirinhas em Lote (Gráfica A4)',
    description:
      'Gere folhas A4 otimizadas para gráfica com dezenas de carteirinhas em poucos segundos, economizando horas da secretaria.',
    highlights: [
      'Lote em folha A4 pronto para corte e impressão profissional',
      'Membros, gestores e ministérios 100% ilimitados',
      'Domínio próprio com SSL e paleta HEX personalizada',
    ],
  },
  memberImportSpreadsheet: {
    requiredPlan: 'BASICO',
    title: 'Importação de Membros por Planilha (Excel/CSV)',
    description:
      'Migre o rol de membros da sua igreja em minutos com modelo oficial, pré-validação inteligente e detecção automática de duplicados.',
    highlights: [
      'Planilha modelo pronta para preenchimento em massa',
      'Detecção automática de duplicidades antes de salvar',
      'Expansão do limite para 200 membros ativos (ou ilimitado no Profissional)',
    ],
  },
  curatedThemePalettes: {
    requiredPlan: 'BASICO',
    title: 'Paletas de Cores Curadas para a Igreja',
    description:
      'Personalize o aplicativo, o login e o site da comunidade com paletas profissionais criadas para manter legibilidade e identidade visual.',
    highlights: [
      'Paletas curadas prontas com contraste acessível',
      'Aplicação automática no Dashboard, PWA e Site Institucional',
      'Incluso junto com Financeiro, PIX e Central de Documentos',
    ],
  },
  customHexTheme: {
    requiredPlan: 'PROFISSIONAL',
    title: 'Cor Personalizada (HEX Livre)',
    description:
      'Defina exatamente a cor oficial da identidade visual da sua igreja por código hexadecimal (HEX) em todo o ecossistema One Elo.',
    highlights: [
      'Código HEX livre com adaptação automática de contraste',
      'Domínio próprio (suaigreja.com.br) com SSL automático',
      'Membros, gestores e ministérios ilimitados',
    ],
  },
  exportXlsx: {
    requiredPlan: 'BASICO',
    title: 'Exportação em Excel (.xlsx)',
    description:
      'Gere planilhas profissionais em Excel (.xlsx) com colunas tipadas, valores em moeda prontos para soma, datas nativas e filtro automático.',
    highlights: [
      'Valores financeiros em moeda (R$ #,##0.00) prontos para fórmulas e gráficos',
      'Datas civis e horários nativos com AutoFilter e cabeçalho congelado',
      'Disponível em Membros, Ministérios, Escalas, Agenda e Financeiro',
    ],
  },
  gruposCrescimento: {
    requiredPlan: 'BASICO',
    title: 'Grupos de Crescimento, Pequenos Grupos e Células',
    description:
      'Organize a rede de pequenos grupos da sua igreja com chamada mobile em 30 segundos, cadastro rápido de visitantes e alertas automáticos de faltas consecutivas.',
    highlights: [
      'Terminologia configurável (Grupos de Crescimento, Pequenos Grupos ou Células)',
      'Chamada mobile em 1 toque com visitantes e anotações pastorais (LGPD)',
      'Relatórios semanais pendentes, membros sem grupo e alertas de 3+ faltas seguidas',
    ],
  },
  eventRegistrationInternal: {
    requiredPlan: 'BASICO',
    title: 'Confirmação de Presença e Check-in QR Code em Eventos',
    description:
      'Controle vagas de cultos especiais, encontros e reuniões com confirmação em 1 clique no app e recepção ágil pelo celular usando QR Code.',
    highlights: [
      'Confirmação de presença em 1 clique no app e Painel Pessoal',
      'Limite de vagas automático com reabertura em cancelamentos',
      'Comprovante com código curto e QR Code para check-in na portaria',
    ],
  },
  eventRegistrationPublic: {
    requiredPlan: 'PROFISSIONAL',
    title: 'Inscrições Públicas em Eventos no Site da Igreja',
    description:
      'Divulgue conferências, retiros e cursos com página própria, capa para WhatsApp/Instagram, inscrição aberta sem login, QR Code e captação de visitantes.',
    highlights: [
      'Link compartilhável exclusivo do evento com prévia og:image',
      'Inscrição rápida para visitantes externos e familiares sem login',
      'Conversão em 1 clique para Visitante da igreja com deduplicação segura',
      'Exportação completa da lista de inscritos em CSV e Excel (.xlsx)',
    ],
  },
};

export const PLAN_LIMIT_GATE_COPY: Record<PlanLimitKey, UpgradeGateMetadata> = {
  maxActiveMembers: {
    requiredPlan: 'BASICO',
    title: 'Sua igreja atingiu o limite de membros ativos',
    description:
      'Que ótima notícia ver a comunidade crescendo! Faça upgrade para continuar cadastrando novos membros ativos sem interrupções.',
    highlights: [
      'Plano Essencial: até 200 membros ativos + Financeiro + Site',
      'Plano Profissional: membros ilimitados + Domínio Próprio',
      'Visitantes continuam sempre ilimitados em todos os planos',
    ],
  },
  maxAdminStaffUsers: {
    requiredPlan: 'BASICO',
    title: 'Limite de usuários gestores atingido',
    description:
      'Amplie sua equipe administrativa e ministerial desbloqueando mais contas de Administradores e Equipe/Secretaria.',
    highlights: [
      'Plano Essencial: até 10 gestores (ADMIN + STAFF)',
      'Plano Profissional: gestores ilimitados',
      'Contas de membros (BASIC) permanecem sempre livres',
    ],
  },
  maxActiveMinistries: {
    requiredPlan: 'BASICO',
    title: 'Limite de ministérios ativos atingido',
    description:
      'O plano Gratuito comporta até 3 ministérios ativos. Faça upgrade para criar ministérios ilimitados com escalas integradas.',
    highlights: [
      'Ministérios ilimitados a partir do plano Essencial',
      'Escalas, confirmação de voluntários e exportação PDF/PNG',
      'Financeiro, PIX, Site e Carteirinha Digital inclusos',
    ],
  },
};

export function getNextUpgradePlan(currentPlan?: Plano | null): Plano {
  if (currentPlan === 'BASICO') return 'PROFISSIONAL';
  return 'BASICO';
}

export function buildCommercialWhatsappUrl(params: {
  whatsapp?: string | null;
  template?: string | null;
  plano?: Plano | null;
  ciclo?: BillingCycle | null;
  igreja?: string | null;
  customMessage?: string;
}): string | null {
  if (!params.whatsapp) return null;
  const digits = params.whatsapp.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return null;

  const planLabel = getPlanLabel(params.plano ?? 'BASICO');
  const cycleLabel = params.ciclo === 'ANUAL' ? 'Anual' : 'Mensal';
  const churchLabel = params.igreja?.trim() || 'minha igreja';

  const baseTemplate =
    params.customMessage?.trim() ||
    params.template?.trim() ||
    DEFAULT_WHATSAPP_TEMPLATE;

  const interpolated = baseTemplate
    .replace(/\{plano\}/gi, planLabel)
    .replace(/\{ciclo\}/gi, cycleLabel)
    .replace(/\{igreja\}/gi, churchLabel);

  return `https://wa.me/${digits}?text=${encodeURIComponent(interpolated)}`;
}

export function isPlanRestrictionError(error: unknown): error is {
  status: number;
  data: {
    code?: string;
    message?: string | string[];
    feature?: PlanFeatureKey;
    limit?: PlanLimitKey;
    current?: number;
    max?: number;
    requiredPlan?: Plano;
  };
} {
  if (!error || typeof error !== 'object') return false;
  const maybe = error as { data?: { code?: string } };
  return (
    maybe.data?.code === 'PLAN_FEATURE_RESTRICTED' ||
    maybe.data?.code === 'PLAN_LIMIT_REACHED'
  );
}

export function normalizeSignupPlanParam(raw?: string | null): Plano {
  const normalized = (raw ?? '').trim().toUpperCase();
  if (normalized === 'PRO' || normalized === 'PROFISSIONAL') {
    return 'PROFISSIONAL';
  }
  if (normalized === 'BASICO' || normalized === 'ESSENCIAL') {
    return 'BASICO';
  }
  return 'GRATUITO';
}

export function normalizeSignupCycleParam(raw?: string | null): BillingCycle {
  const normalized = (raw ?? '').trim().toUpperCase();
  return normalized === 'ANUAL' ? 'ANUAL' : 'MENSAL';
}

export function buildSignupUrl(plano: Plano, ciclo: BillingCycle = 'ANUAL'): string {
  if (plano === 'GRATUITO') {
    return '/comecar';
  }
  const planParam = plano === 'PROFISSIONAL' ? 'PRO' : 'BASICO';
  return `/comecar?plano=${planParam}&ciclo=${ciclo}`;
}
