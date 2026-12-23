// Tipos e interfaces que espelham as respostas da API

export type Role = 'ADMIN' | 'STAFF' | 'BASIC' | 'SUPER_ADMIN';

export type FinanceRole =
  | 'FINANCE_VIEWER'
  | 'FINANCE_OPERATOR'
  | 'FINANCE_APPROVER'
  | 'FINANCE_MANAGER';

export type Plano = 'GRATUITO' | 'BASICO' | 'PROFISSIONAL';

export type TenantOrigin = 'SUPER_ADMIN' | 'SELF_SERVICE';

export type BillingCycle = 'MENSAL' | 'ANUAL';

export type LeadOrigin = 'LANDING' | 'UPGRADE_DASHBOARD';

export type LeadStatus = 'NOVO' | 'CONTATADO' | 'CONVERTIDO';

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

export type GroupTerminology =
  | 'GRUPOS_CRESCIMENTO'
  | 'PEQUENOS_GRUPOS'
  | 'CELULAS'
  | 'PERSONALIZADO';

export type PerfilGrupo =
  | 'MISTO'
  | 'CASAIS'
  | 'JOVENS'
  | 'ADOLESCENTES'
  | 'MULHERES'
  | 'HOMENS'
  | 'SENIOR';

export type StatusGrupo = 'ATIVO' | 'EM_PAUSA' | 'ENCERRADO';
export type FrequenciaGrupo = 'SEMANAL' | 'QUINZENAL' | 'MENSAL' | 'SOB_DEMANDA';
export type GrupoMembroRole = 'LEADER' | 'CO_LEADER' | 'MEMBER';
export type StatusEncontroGrupo = 'REALIZADO' | 'CANCELADO';
export type StatusPresencaGrupo = 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO';
export type StatusRelatorioSemanalGrupo =
  | 'ENTREGUE'
  | 'AGUARDANDO_DIA'
  | 'PENDENTE'
  | 'NAO_APLICAVEL';

export interface PlatformContact {
  commercialWhatsapp: string | null;
  commercialEmail: string | null;
  whatsappGreetingTemplate: string;
}

export interface AdminPlatformConfig extends PlatformContact {
  updatedAt: string | null;
  updatedByUserId: string | null;
}

export interface LeadItem {
  id: string;
  nome: string;
  email: string;
  telefone?: string | null;
  mensagem?: string | null;
  planoInteresse?: Plano | null;
  ciclo?: BillingCycle | null;
  origem: LeadOrigin;
  tenantId?: string | null;
  nomeIgreja?: string | null;
  status: LeadStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminLeadsResponse {
  items: LeadItem[];
  total: number;
  summary: {
    total: number;
    novo: number;
    contatado: number;
    convertido: number;
  };
}

export type AuthProvider = 'GOOGLE' | 'APPLE';

export type UserStatus = 'PENDING' | 'ACTIVE' | 'DISABLED';

// ─── Tenant (Super Admin) ─────────────────────────────────────────────────────

export interface TenantBillingProfile {
  documentType: 'CPF' | 'CNPJ';
  document: string;
  legalName: string;
  billingEmail: string;
  phone?: string | null;
  address?: string | null;
  legalRepresentativeName?: string | null;
  legalRepresentativeCpf?: string | null;
}

export interface Tenant {
  id: string;
  nome: string;
  slug: string;
  plano: Plano;
  limiteMembros?: number;
  statusAssinatura: string;
  ativo: boolean;
  origemCadastro?: TenantOrigin;
  termsAcceptedAt?: string | null;
  termsVersion?: string | null;
  email?: string;
  telefone?: string;
  idioma?: string;
  logoUrl?: string | null;
  logoKey?: string | null;
  pwaShortName?: string | null;
  pwaIconUrl?: string | null;
  pwaIconKey?: string | null;
  pwaUpdatedAt?: string | null;
  themePalette?: string | null;
  primaryColor?: string | null;
  billingManaged?: boolean;
  billingProfile?: TenantBillingProfile | null;
  createdAt: string;
  _count?: { users: number };
}

export type MinistryRole = 'LEADER' | 'ASSISTANT_LEADER' | 'MEMBER';

export type StatusMembro = 'ATIVO' | 'INATIVO' | 'VISITANTE' | 'TRANSFERIDO';
export type StatusEscala = 'RASCUNHO' | 'PUBLICADA' | 'ENCERRADA';
export type StatusConfirmacao = 'PENDENTE' | 'CONFIRMADO' | 'RECUSADO';

// ─── Auth ─────────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  tenantId: string;
  memberId?: string | null;
  nome: string;
  email: string;
  telefoneLogin?: string | null;
  role: Role;
  status?: UserStatus;
  financePermission?: FinanceRole | null;
  financeHasManager?: boolean;
  financeCanBootstrap?: boolean;
  financeCanManage?: boolean;
  hasPassword?: boolean;
  onboardingCompletedAt?: string | null;
  createdAt?: string;
  tenant?: {
    nome: string;
    slug: string;
    plano: Plano;
    email?: string | null;
    telefone?: string | null;
    presidenteNome?: string | null;
    statusAssinatura?: string;
    limiteMembros: number;
    logoUrl?: string | null;
    logoKey?: string | null;
    pwaShortName?: string | null;
    pwaIconUrl?: string | null;
    pwaIconKey?: string | null;
    pwaUpdatedAt?: string | null;
    themePalette?: string | null;
    primaryColor?: string | null;
    pixEnabled?: boolean;
    groupTerminology?: GroupTerminology;
    groupTerminologyCustom?: string | null;
    planCapabilities?: PlanCapabilities;
    billing?: {
      status?: SubscriptionLifecycleStatus | null;
      graceEndsAt?: string | null;
      overdue?: boolean;
      suspended?: boolean;
      onlineEnabled: boolean;
    };
  };
  membro?: {
    id: string;
    nome: string;
    nomeExibicao?: string | null;
    fotoUrl?: string | null;
    fotoKey?: string | null;
    email?: string | null;
    whatsapp?: string | null;
    dataNascimento?: string | null;
    status: StatusMembro;
    matricula?: string | null;
    cargo?: string | null;
    dataBatismo?: string | null;
    cpf?: string | null;
    rg?: string | null;
    sexo?: SexoMembro | null;
    estadoCivil?: EstadoCivil | null;
    ministerios?: {
      role: MinistryRole;
      ministerio: { id: string; nome: string; usaEscalas: boolean };
    }[];
    grupos?: {
      grupoId: string;
      role: GrupoMembroRole;
      isHost: boolean;
      grupo: { id: string; nome: string; status: StatusGrupo };
    }[];
  } | null;
}

export interface LoginDto {
  identificador?: string;
  email?: string;
  senha: string;
}

export interface ConnectedAuthProvider {
  provider: AuthProvider;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  avatarUrl: string | null;
  linkedAt: string;
  lastLoginAt: string | null;
  canUnlink: boolean;
}

// ─── Tag ──────────────────────────────────────────────────────────────────────

export interface Tag {
  id: string;
  nome: string;
  cor: string;
  _count?: { membros: number };
}

export type SexoMembro = 'MASCULINO' | 'FEMININO';
export type EstadoCivil = 'SOLTEIRO' | 'CASADO' | 'DIVORCIADO' | 'VIUVO' | 'UNIAO_ESTAVEL';

export type TipoDocumento =
  | 'CARTEIRINHA_INDIVIDUAL'
  | 'CARTEIRINHAS_LOTE'
  | 'ESCALA_PDF'
  | 'ESCALA_PNG'
  | 'AGENDA_PDF'
  | 'AGENDA_PNG'
  | 'RELATORIO';

export type FormatoDocumento = 'PDF' | 'PNG';
export type StatusDocumentJob = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface DocumentJobDetalhes {
  titulo: string;
  subtitulo?: string;
  modulo?: 'grupos' | 'financeiro' | string | null;
  fotoUrl?: string | null;
  cargo?: string | null;
  matricula?: string | null;
  membroId?: string | null;
  ministerioNome?: string | null;
  periodo?: string | null;
  mes?: number | string | null;
  ano?: number | string | null;
  dataInicio?: string | null;
  dataFim?: string | null;
}

export interface DocumentJob {
  id: string;
  tenantId: string;
  requestedByUserId?: string | null;
  tipoDocumento: TipoDocumento;
  formato: FormatoDocumento;
  status: StatusDocumentJob;
  parametros?: Record<string, unknown>;
  versionHash?: string | null;
  storageKey?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  tentativas: number;
  erroMensagem?: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
  downloadUrl?: string | null;
  detalhes?: DocumentJobDetalhes | null;
  requestedByUser?: {
    id: string;
    nome: string;
    email: string;
  } | null;
}

// ─── Membro ───────────────────────────────────────────────────────────────────

export interface Membro {
  id: string;
  tenantId: string;
  nome: string;
  nomeExibicao?: string;
  email?: string;
  whatsapp?: string;
  dataNascimento?: string;
  fotoUrl?: string | null;
  fotoKey?: string | null;
  status: StatusMembro;
  matricula?: string | null;
  cargo?: string | null;
  dataBatismo?: string | null;
  cpf?: string | null;
  rg?: string | null;
  sexo?: SexoMembro | null;
  estadoCivil?: EstadoCivil | null;
  endereco?: string;
  observacoes?: string;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    nome: string;
    email: string;
    role: Role;
    ativo?: boolean;
    status?: UserStatus;
    activationExpiresAt?: string | null;
  } | null;
  ministerios?: (MinisterioMembro & {
    ministerio?: Pick<Ministerio, 'id' | 'nome'>;
  })[];
  tags: { tag: Tag }[];
}

export type MembroSavePayload = Partial<Membro> & {
  desativarUsuario?: boolean;
  reativarUsuario?: boolean;
};

export type MembroUpdateResult = Membro & {
  activationLink?: string | null;
};

export interface MembroVisualizacao extends Membro {
  ministerios?: (MinisterioMembro & {
    ministerio?: Pick<Ministerio, 'id' | 'nome'>;
  })[];
  _count?: { escalas: number };
}

// ─── Ministério ───────────────────────────────────────────────────────────────

export interface MinisterioFuncao {
  id: string;
  ministerioId: string;
  nome: string;
  descricao?: string;
  corHex?: string;
  ordem: number;
}

export interface MinisterioMembroFuncao {
  funcaoId: string;
  funcao: { id: string; nome: string };
}

export interface MinisterioMembro {
  ministerioId: string;
  membroId: string;
  role: MinistryRole;
  podeSerEscalado: boolean;
  membro?: Pick<Membro, 'id' | 'nome' | 'nomeExibicao' | 'email' | 'whatsapp' | 'status'>;
  funcoesDisponiveis?: MinisterioMembroFuncao[];
}

export interface Ministerio {
  id: string;
  tenantId: string;
  nome: string;
  descricao?: string;
  ativo: boolean;
  usaEscalas: boolean;
  createdAt: string;
  updatedAt: string;
  membros?: MinisterioMembro[];
  funcoes?: MinisterioFuncao[];
  _count?: { membros: number; escalas?: number };
}

// ─── Escala ───────────────────────────────────────────────────────────────────

export interface EscalaItem {
  id: string;
  escalaDiaId: string;
  membroId: string;
  ministerioFuncaoId: string;
  observacoes?: string;
  statusConfirmacao: StatusConfirmacao;
  membro?: Pick<Membro, 'id' | 'nome' | 'nomeExibicao' | 'email' | 'whatsapp'>;
  funcao?: MinisterioFuncao;
}

export interface EscalaDia {
  id: string;
  escalaId: string;
  data: string;
  titulo?: string;
  eventoId?: string;
  evento?:
    | (Pick<Evento, 'id' | 'titulo'> &
        Partial<Pick<Evento, 'dataInicio' | 'dataFim' | 'local' | 'status' | 'tipo'>>)
    | null;
  observacoes?: string;
  itens?: EscalaItem[];
  funcoesOcultas?: { funcaoId: string }[];
}

export type ModoCriacaoEscala = 'DIAS_SEMANA' | 'EVENTOS' | 'VAZIA';

export type EventoElegivelEscala = Pick<
  Evento,
  'id' | 'titulo' | 'tipo' | 'dataInicio' | 'dataFim' | 'local' | 'status'
> & { ministerioId: string };

export interface Escala {
  id: string;
  tenantId: string;
  ministerioId: string;
  mes: number;
  ano: number;
  observacoes?: string;
  status: StatusEscala;
  createdAt: string;
  updatedAt: string;
  ministerio?: Pick<Ministerio, 'id' | 'nome'> & { funcoes?: MinisterioFuncao[] };
  dias?: EscalaDia[];
  _count?: { dias: number };
}

export interface MinhaEscalaItem extends EscalaItem {
  data: string;
  titulo?: string | null;
  evento?: {
    id: string;
    titulo: string;
    dataInicio: string;
    dataFim?: string | null;
    local?: string | null;
    status: StatusEvento;
    tipo: EventoTipo;
  } | null;
  escala: Escala;
  funcao?: MinisterioFuncao;
}

// ─── Evento ───────────────────────────────────────────────────────────────────

export type StatusEvento = 'AGENDADO' | 'REALIZADO' | 'CANCELADO';
export type EventoTipo = 'GERAL' | 'MINISTERIO' | 'REUNIAO_INTERNA';
export type OrigemInscricaoEvento = 'MEMBRO' | 'PUBLICO';
export type StatusInscricaoEvento = 'CONFIRMADA' | 'PRESENTE' | 'CANCELADA';
export type NotificarAgendaPublico = 'ALL_ELIGIBLE' | 'NOT_REGISTERED' | 'REGISTERED';

export interface NotificarAgendaResponse {
  message: string;
  notificationId: string | null;
  recipientsCount?: number;
}

export interface EventoMembroDisponivelOption {
  id: string;
  nome: string;
  nomeExibicao?: string | null;
  temUsuario: boolean;
  whatsapp?: string | null;
  email?: string | null;
}

export interface EventoMinisterio {
  eventoId: string;
  ministerioId: string;
  requerEscala: boolean;
  ministerio?: Pick<Ministerio, 'id' | 'nome'>;
}

export interface EventoMinisterioInput {
  ministerioId: string;
  requerEscala: boolean;
}

export interface EventoInscricaoResumoUsuario {
  id: string;
  codigoConfirmacao: string;
  ticketToken: string;
  status: StatusInscricaoEvento;
  checkedInAt?: string | null;
  createdAt: string;
}

export interface EventoInscricao {
  id: string;
  tenantId: string;
  eventoId: string;
  membroId?: string | null;
  userId?: string | null;
  codigoConfirmacao: string;
  ticketToken?: string;
  origem: OrigemInscricaoEvento;
  nome: string;
  whatsapp?: string | null;
  email?: string | null;
  observacao?: string | null;
  desejaContatoPastoral: boolean;
  convertidoVisitanteEm?: string | null;
  visitanteMembroId?: string | null;
  status: StatusInscricaoEvento;
  checkedInAt?: string | null;
  checkedInByUserId?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
  contactsMasked?: boolean;
}

export interface EventoInscricoesResumo {
  totalConfirmadas: number;
  totalPresentes: number;
  totalCanceladas: number;
  totalAtivas: number;
  vagasRestantes: number | null;
  interessadosContato?: number;
}

export interface EventoInscricoesListResponse {
  evento: Pick<
    Evento,
    | 'id'
    | 'titulo'
    | 'tipo'
    | 'status'
    | 'dataInicio'
    | 'dataFim'
    | 'local'
    | 'aceitaInscricao'
    | 'permitirInscricaoPublica'
    | 'limiteVagas'
    | 'inscricoesEncerramEm'
    | 'exigirCheckin'
  >;
  canManagePastoralConversion: boolean;
  canAssistRegister?: boolean;
  canExport: boolean;
  contactsMasked: boolean;
  resumo: EventoInscricoesResumo;
  inscricoes: EventoInscricao[];
}

export interface MinhaInscricaoEvento {
  id: string;
  codigoConfirmacao: string;
  ticketToken: string;
  status: StatusInscricaoEvento;
  checkedInAt?: string | null;
  createdAt: string;
  evento: Pick<
    Evento,
    | 'id'
    | 'titulo'
    | 'descricao'
    | 'local'
    | 'tipo'
    | 'dataInicio'
    | 'dataFim'
    | 'status'
    | 'exigirCheckin'
    | 'bannerUrl'
  >;
}

export interface Evento {
  id: string;
  tenantId: string;
  titulo: string;
  descricao?: string;
  local?: string;
  tipo: EventoTipo;
  dataInicio: string;
  dataFim?: string;
  status: StatusEvento;
  aceitaInscricao?: boolean;
  permitirInscricaoPublica?: boolean;
  bannerUrl?: string | null;
  bannerKey?: string | null;
  limiteVagas?: number | null;
  inscricoesEncerramEm?: string | null;
  exigirCheckin?: boolean;
  vagasOcupadas?: number;
  vagasRestantes?: number | null;
  minhaInscricao?: EventoInscricaoResumoUsuario | null;
  canManageInscricoes?: boolean;
  createdAt: string;
  updatedAt: string;
  ministerios?: EventoMinisterio[];
}

export interface EventoOcorrenciaInput {
  dataInicio: string;
  dataFim?: string;
}

export interface EventosEmLoteInput {
  titulo: string;
  descricao?: string;
  local?: string;
  tipo?: EventoTipo;
  status?: StatusEvento;
  aceitaInscricao?: boolean;
  permitirInscricaoPublica?: boolean;
  limiteVagas?: number | null;
  inscricoesEncerramEm?: string | null;
  exigirCheckin?: boolean;
  ministerios?: EventoMinisterioInput[];
  ocorrencias: EventoOcorrenciaInput[];
}

export interface EventosEmLoteResponse {
  total: number;
  eventos: Evento[];
}

// ─── User (Sistema) ───────────────────────────────────────────────────────────

export interface User {
  id: string;
  tenantId: string;
  nome: string;
  email: string;
  telefoneLogin?: string | null;
  role: Role;
  financePermission?: FinanceRole | null;
  ativo: boolean;
  status: UserStatus;
  activationExpiresAt?: string | null;
  activationCreatedAt?: string | null;
  activatedAt?: string | null;
  onboardingCompletedAt?: string | null;
  activationLink?: string | null;
  memberId?: string | null;
  membro?: { id: string; nome: string } | null;
  createdAt: string;
}

// ─── Audit Log ────────────────────────────────────────────────────────────────

export interface AuditLog {
  id: string;
  tenantId: string;
  userId: string;
  acao: string;
  entidade: string;
  entidadeId?: string;
  ipAddress?: string;
  payloadBefore?: unknown;
  payloadAfter?: unknown;
  createdAt: string;
  user?: Pick<User, 'id' | 'nome' | 'email' | 'role'>;
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export interface DashboardOnboardingFlags {
  hasJoinRequest: boolean;
  hasAnyMinistry: boolean;
  hasAnyGroup: boolean;
  hasAnyEvent: boolean;
}

export interface DashboardStats {
  totalMembrosAtivos: number;
  escalasNaSemana: number;
  aniversariantesDoMes: number;
  eventosDoMes: number;
  ministeriosAtivos: number;
  pendenciasConfirmacao: number;
  gruposAtivos?: number;
  onboarding?: DashboardOnboardingFlags;
}

// ─── Paginação ────────────────────────────────────────────────────────────────

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface PaginatedItemsResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

// ─── Erros da API ─────────────────────────────────────────────────────────────

export interface ApiError {
  statusCode: number;
  message: string | string[];
  code?: string;
  error?: string;
  feature?: PlanFeatureKey;
  limit?: PlanLimitKey;
  current?: number;
  max?: number;
  requiredPlan?: Plano;
  requerConfirmacao?: boolean;
  conflitos?: Array<{
    tipo: 'BLOQUEIO' | 'AVISO';
    motivo: string;
    mensagem: string;
    membroNome?: string;
    funcaoExistenteNome?: string;
    ministerioExistenteNome?: string;
    funcaoNovaNome?: string;
    ministerioNovoNome?: string;
    segmentosEmComum?: string[];
  }>;
}

// ─── Configurações de Escalas (Segmentos & Compatibilidade) ───────────────────

export interface SegmentoCulto {
  id: string;
  tenantId: string;
  nome: string;
  ordem: number;
  createdAt: string;
  updatedAt: string;
}

export interface MinisterioFuncaoConfig {
  id: string;
  nome: string;
  ordem: number;
  localAtuacao?: string | null;
  ministerioId: string;
  ministerio: {
    id: string;
    nome: string;
  };
  segmentos: Array<{
    segmento: {
      id: string;
      nome: string;
      ordem: number;
    };
  }>;
}

export interface CompatibilidadeRegra {
  id: string;
  tenantId: string;
  funcaoAId: string;
  funcaoBId: string;
  regra: 'PERMITIR' | 'AVISAR';
  observacao?: string | null;
  createdAt: string;
  updatedAt: string;
  funcaoA: {
    id: string;
    nome: string;
    localAtuacao?: string | null;
    ministerio: {
      id: string;
      nome: string;
    };
  };
  funcaoB: {
    id: string;
    nome: string;
    localAtuacao?: string | null;
    ministerio: {
      id: string;
      nome: string;
    };
  };
}

// ─── Notificações ────────────────────────────────────────────────────────────

export type NotificationStatus =
  | 'PENDING'
  | 'SCHEDULED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELED';

export type NotificationOrigin =
  | 'SYSTEM_AUTOMATION'
  | 'COMMUNICATION_GENERAL'
  | 'COMMUNICATION_MINISTRY';

export type NotificationAudienceType =
  | 'ALL_MEMBERS'
  | 'MINISTRY'
  | 'SPECIFIC_USERS';

export type RecipientDeliveryStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'SENT'
  | 'FAILED_RETRYABLE'
  | 'FAILED_PERMANENT'
  | 'NO_SUBSCRIPTION';

export interface NotificationDeliveryStats {
  total: number;
  sent: number;
  pending: number;
  failed: number;
  noSubscription: number;
  read?: number;
  readPercentage?: number;
}

export interface NotificationItem {
  id: string;
  tenantId: string;
  origem: NotificationOrigin;
  tipoPublico: NotificationAudienceType;
  titulo: string;
  mensagem: string;
  urlDestino?: string | null;
  status: NotificationStatus;
  scheduledAt: string;
  enviadoEm?: string | null;
  createdAt: string;
  ministerioId?: string | null;
  ministerio?: { id: string; nome: string } | null;
  criadoPor?: { id: string; nome: string; email: string } | null;
  deliveryStats: NotificationDeliveryStats;
}

export interface NotificationMetrics {
  totalSent: number;
  totalPending: number;
  totalFailed: number;
  totalNoSubscription: number;
}

export interface NotificationRecipientItem {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  status: RecipientDeliveryStatus;
  tentativas: number;
  ultimoErro?: string | null;
  enviadoEm?: string | null;
  lidoEm?: string | null;
  createdAt: string;
}

export interface UserInboxItem {
  id: string;
  notificationId: string;
  titulo: string;
  mensagem: string;
  urlDestino: string | null;
  origem: NotificationOrigin;
  scheduledAt: string;
  createdAt: string;
  enviadoEm: string | null;
  lidoEm: string | null;
  isRead: boolean;
}

export interface UserInboxResponse {
  unreadCount: number;
  data: UserInboxItem[];
}

export interface NotificationDetailResponse {
  notification: NotificationItem;
  stats: NotificationDeliveryStats;
  recipients: {
    data: NotificationRecipientItem[];
    meta: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  };
}

export interface NotificationListResponse {
  data: NotificationItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  metrics: NotificationMetrics;
}

export type NotificationAutomationType =
  | 'BIRTHDAY_PERSONAL'
  | 'BIRTHDAY_COMMUNITY'
  | 'SCHEDULE_DAY_REMINDER'
  | 'SCHEDULE_CONFIRMATION_24H'
  | 'EVENT_REMINDER_BEFORE';

export interface NotificationAutomationRule {
  id: string | null;
  tipo: NotificationAutomationType;
  nome: string;
  descricao: string;
  ativo: boolean;
  horario: string | null;
  antecedenciaHoras: number | null;
  titulo: string;
  mensagem: string;
  isCustom: boolean;
  variaveisDisponiveis: string[];
  updatedAt?: string | null;
}

export interface UserNotificationPreference {
  userId: string;
  tenantId: string;
  notifyBirthdays: boolean;
  notifyEvents: boolean;
  notifySchedules: boolean;
}

// ─── Grupos de Crescimento / Pequenos Grupos / Células (FT-028) ────────────────

export interface GrupoMembro {
  id: string;
  grupoId: string;
  membroId: string;
  role: GrupoMembroRole;
  isHost: boolean;
  ativo: boolean;
  entrouEm: string;
  saiuEm?: string | null;
  membro?: {
    id: string;
    nome: string;
    nomeExibicao?: string | null;
    email?: string | null;
    whatsapp?: string | null;
    fotoUrl?: string | null;
    status: StatusMembro;
  };
}

export interface GrupoEncontroPresenca {
  id: string;
  encontroId: string;
  membroId?: string | null;
  status: StatusPresencaGrupo;
  isVisitor: boolean;
  visitanteNome?: string | null;
  visitanteWhatsapp?: string | null;
  observacao?: string | null;
  membro?: {
    id: string;
    nome: string;
    nomeExibicao?: string | null;
    whatsapp?: string | null;
    status: StatusMembro;
  } | null;
}

export interface GrupoEncontro {
  id: string;
  grupoId: string;
  dataEncontro: string;
  status: StatusEncontroGrupo;
  tema?: string | null;
  anotacoesPastorais?: string | null;
  registradoPorUserId?: string | null;
  createdAt: string;
  updatedAt: string;
  presencas?: GrupoEncontroPresenca[];
  _count?: { presencas: number };
}

export interface Grupo {
  id: string;
  tenantId: string;
  nome: string;
  descricao?: string | null;
  perfis: PerfilGrupo[];
  modalidade: 'PRESENCIAL' | 'ONLINE' | 'HIBRIDO';
  diaSemana?: number | null;
  horario?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  endereco?: string | null;
  complemento?: string | null;
  linkOnline?: string | null;
  status: StatusGrupo;
  createdAt: string;
  updatedAt: string;
  membros?: GrupoMembro[];
  encontros?: GrupoEncontro[];
  weeklyReportStatus?: StatusRelatorioSemanalGrupo;
  activeMembersCount?: number;
  lastMeetingDate?: string | null;
  lastAttendanceRate?: number | null;
  _count?: { membros: number; encontros: number };
}

export interface GrupoAlertaAusencia {
  grupoId: string;
  grupoNome: string;
  membroId: string;
  membroNome: string;
  membroWhatsapp?: string | null;
  liderNome?: string | null;
  liderWhatsapp?: string | null;
  faltasSeguidas: number;
  ultimoEncontro?: string | null;
}

export interface GrupoResumoSaude {
  gruposAtivos: number;
  mediaPresencaSemana: number | null;
  visitantesSemana: number;
  relatoriosPendentes: number;
  membrosSemGrupo: number;
  alertasAusencia: GrupoAlertaAusencia[];
}

// ─── Billing & Assinatura Online (FT-031) ──────────────────────────────────────

export type BillingDocumentType = 'CPF' | 'CNPJ';

export type SubscriptionLifecycleStatus =
  | 'PENDING_PAYMENT'
  | 'ACTIVE'
  | 'OVERDUE'
  | 'SUSPENDED'
  | 'CANCELED'
  | 'ENDED';

export type BillingInvoiceKind = 'SUBSCRIPTION' | 'UPGRADE_PRORATION';

export type BillingInvoiceStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'RECEIVED'
  | 'OVERDUE'
  | 'REFUNDED'
  | 'CANCELED';

export interface BillingProfile {
  id: string;
  tenantId: string;
  documentType: BillingDocumentType;
  document: string;
  legalName: string;
  billingEmail: string;
  phone?: string | null;
  address?: string | null;
  legalRepresentativeName?: string | null;
  legalRepresentativeCpf?: string | null;
  providerCustomerId?: string | null;
  updatedAt: string;
}

export interface BillingInvoice {
  id: string;
  kind: BillingInvoiceKind;
  targetPlano?: Plano | null;
  targetCycle?: BillingCycle | null;
  installmentCount?: number | null;
  value: number;
  dueDate: string;
  status: BillingInvoiceStatus;
  billingType?: string | null;
  invoiceUrl?: string | null;
  bankSlipUrl?: string | null;
  paidAt?: string | null;
  createdAt: string;
}

export interface SubscriptionUsageSnapshot {
  activeMembers: number;
  maxActiveMembers: number | null;
  adminStaffUsers: number;
  maxAdminStaffUsers: number | null;
  activeMinistries: number;
  maxActiveMinistries: number | null;
}

export interface SubscriptionSummary {
  onlineEnabled: boolean;
  effectivePlano: Plano;
  statusAssinatura: string;
  contractVersion: string;
  hasBillingProfile: boolean;
  usage: SubscriptionUsageSnapshot;
  subscription: {
    id: string;
    plano: Plano;
    email?: string | null;
    telefone?: string | null;
    billingCycle: BillingCycle;
    installmentCount?: number;
    hasAutoRenewal?: boolean;
    status: SubscriptionLifecycleStatus;
    currentPeriodEnd?: string | null;
    nextDueDate?: string | null;
    overdueSince?: string | null;
    graceEndsAt?: string | null;
    cancelAtPeriodEnd: boolean;
    canceledAt?: string | null;
    scheduledPlano?: Plano | null;
    scheduledCycle?: BillingCycle | null;
  } | null;
  pendingInvoice?: BillingInvoice | null;
}

export interface BillingContractStatus {
  contractVersion: string;
  accepted: boolean;
  acceptedAt?: string | null;
}

export interface ContractDocumentPreview {
  contractVersion: string;
  provider: {
    name: string;
    cpf: string;
    location: string;
    brand: string;
  };
  contractor: {
    legalName: string;
    cnpj: string;
    hasCnpj: boolean;
    address: string;
    hasAddress: boolean;
    representativeName: string;
    representativeCpf: string;
    hasRepresentativeCpf: boolean;
    email: string;
  };
  plan: {
    plano: Plano;
    email?: string | null;
    telefone?: string | null;
    planName: string;
    memberLimitLabel: string;
    billingCycle: BillingCycle | null;
    billingCycleLabel: string;
    priceLabel: string;
    startDate: string | null;
    renewalDate: string | null;
  };
  acceptance: {
    subscriptionId: string | null;
    contractVersion: string;
    accepted: boolean;
    acceptedAt: string | null;
    acceptedByName: string | null;
    acceptedByEmail: string | null;
    acceptedIp: string | null;
  };
  missingFields: Array<'cnpj' | 'address' | 'representativeCpf'>;
}
