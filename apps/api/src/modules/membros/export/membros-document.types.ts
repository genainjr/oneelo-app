import type { StatusMembro } from '@prisma/client';
import type { DocumentHeaderInput, RenderedDocument } from '../../../common/export';

export interface MembrosDocumentMinisterioItem {
  nome: string;
  role: string;
}

export interface MembrosDocumentItem {
  id: string;
  nome: string;
  status: StatusMembro;
  whatsapp?: string | null;
  email?: string | null;
  dataNascimento?: Date | string | null;
  tags: string[];
  ministerios: MembrosDocumentMinisterioItem[];
}

export interface MembrosDocumentInput extends DocumentHeaderInput {
  tenantId: string;
  isAdminOrStaff: boolean;
  filters: {
    nome?: string;
    status?: StatusMembro;
    ministerioNome?: string;
    aniversarioMes?: string;
    semTelefone?: boolean;
    tags?: string;
    ordenacao?: 'nome' | 'dataNascimento';
  };
  summary: {
    total: number;
    ativos: number;
    comMinisterio: number;
    aniversariantes: number;
    semTelefone: number;
  };
  membros: MembrosDocumentItem[];
}

export interface MembrosRenderOptions {
  ifNoneMatch?: string;
  queryMs?: number;
}

export type MembrosExportResult =
  | RenderedDocument
  | {
      kind: 'not-modified';
      etag: string;
      pageCount: number;
      notModified: true;
    };
