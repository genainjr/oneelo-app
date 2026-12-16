import type {
  FrequenciaGrupo,
  GroupTerminology,
  GrupoMembroRole,
  PerfilGrupo,
  StatusGrupo,
} from '@prisma/client';
import type { DocumentHeaderInput, RenderedDocument } from '../../../common/export';
import type { WeeklyReportStatus } from '../dto/filter-grupos.dto';

export interface GruposDocumentLeaderItem {
  nome: string;
  role: GrupoMembroRole;
}

export interface GruposDocumentGroupItem {
  id: string;
  nome: string;
  status: StatusGrupo;
  perfis: PerfilGrupo[];
  frequencia: FrequenciaGrupo;
  diaSemana?: number | null;
  horario?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  activeMembersCount: number;
  weeklyReportStatus: WeeklyReportStatus;
  leaders: GruposDocumentLeaderItem[];
}

export interface GruposDocumentAlertItem {
  grupoNome: string;
  membroNome: string;
  faltasSeguidas: number;
}

export interface GruposDocumentInput extends DocumentHeaderInput {
  tenantId: string;
  groupTerminology: GroupTerminology;
  groupTerminologyCustom?: string | null;
  isAdminOrStaff: boolean;
  filters: {
    search?: string;
    perfil?: PerfilGrupo;
    onlyMyGroups?: boolean;
  };
  summary: {
    gruposAtivos: number;
    mediaPresencaSemana: number | null;
    visitantesSemana: number;
    relatoriosPendentes: number;
    membrosSemGrupo: number;
  };
  groups: GruposDocumentGroupItem[];
  alertasAusencia: GruposDocumentAlertItem[];
}

export interface GruposRenderOptions {
  ifNoneMatch?: string;
  queryMs?: number;
}

export type GruposExportResult =
  | RenderedDocument
  | {
      kind: 'not-modified';
      etag: string;
      pageCount: number;
      notModified: true;
    };
