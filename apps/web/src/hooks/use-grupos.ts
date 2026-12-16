'use client';

import { useState, useEffect, useCallback } from 'react';
import { api, buildQuery } from '@/lib/api';
import type {
  FrequenciaGrupo,
  GrupoMembroRole,
  GroupTerminology,
  PerfilGrupo,
  StatusEncontroGrupo,
  StatusGrupo,
  StatusPresencaGrupo,
  StatusRelatorioSemanalGrupo,
} from '@/types';

export interface GrupoLeaderSummary {
  id: string;
  membroId: string;
  role: GrupoMembroRole;
  isHost: boolean;
  membro: {
    id: string;
    nome: string;
    nomeExibicao?: string | null;
    fotoUrl?: string | null;
    whatsapp?: string | null;
  };
}

export interface GrupoListItem {
  id: string;
  nome: string;
  descricao?: string | null;
  perfis: PerfilGrupo[];
  frequencia?: FrequenciaGrupo;
  status: StatusGrupo;
  diaSemana?: number | null;
  horario?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  endereco?: string | null;
  createdAt: string;
  updatedAt: string;
  activeMembersCount: number;
  membros?: GrupoLeaderSummary[];
  weeklyReportStatus: StatusRelatorioSemanalGrupo;
  lastMeetingDate?: string | null;
}

export interface GrupoDetail extends GrupoListItem {
  membros: Array<{
    id: string;
    grupoId: string;
    membroId: string;
    role: GrupoMembroRole;
    isHost: boolean;
    ativo: boolean;
    joinedAt: string;
    membro: {
      id: string;
      nome: string;
      nomeExibicao?: string | null;
      whatsapp?: string | null;
      email?: string | null;
      fotoUrl?: string | null;
      status: string;
    };
  }>;
  encontros: GrupoEncontroItem[];
}

export interface GrupoEncontroPresencaItem {
  id: string;
  encontroId: string;
  membroId?: string | null;
  isVisitor: boolean;
  visitanteNome?: string | null;
  visitanteWhatsapp?: string | null;
  visitanteEmail?: string | null;
  visitanteConsentiuLgpd: boolean;
  status: StatusPresencaGrupo;
  observacao?: string | null;
  membro?: {
    id: string;
    nome: string;
    nomeExibicao?: string | null;
    fotoUrl?: string | null;
    whatsapp?: string | null;
  } | null;
}

export interface GrupoEncontroItem {
  id: string;
  grupoId: string;
  dataEncontro: string;
  status: StatusEncontroGrupo;
  tema?: string | null;
  anotacoesPastorais?: string | null;
  registeredByUserId?: string | null;
  createdAt: string;
  updatedAt: string;
  presencas: GrupoEncontroPresencaItem[];
}

export interface ConsecutiveAbsenceAlert {
  grupoId: string;
  grupoNome: string;
  membroId: string;
  membroNome: string;
  membroWhatsapp?: string | null;
  faltasSeguidas: number;
  ultimoEncontro?: string | null;
}

export interface GruposMetrics {
  gruposAtivos: number;
  mediaPresencaSemana: number | null;
  visitantesSemana: number;
  relatoriosPendentes: number;
  membrosSemGrupo: number;
  alertasAusencia: ConsecutiveAbsenceAlert[];
}

export interface GrupoFilterParams {
  search?: string;
  status?: StatusGrupo | '';
  perfil?: PerfilGrupo | '';
  diaSemana?: number | '';
}

export interface SaveGrupoPayload {
  nome: string;
  descricao?: string | null;
  perfis?: PerfilGrupo[];
  frequencia?: FrequenciaGrupo;
  status?: StatusGrupo;
  diaSemana?: number | null;
  horario?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  endereco?: string | null;
}

export interface SaveEncontroPayload {
  dataEncontro: string;
  status: StatusEncontroGrupo;
  tema?: string | null;
  anotacoesPastorais?: string | null;
  presencas: Array<{
    membroId: string;
    status: StatusPresencaGrupo;
    observacao?: string;
  }>;
  visitantes?: Array<{
    nome: string;
    whatsapp?: string;
    cadastrarComoVisitante?: boolean;
    observacao?: string;
  }>;
}

export function useGrupos(filters: GrupoFilterParams = {}, enabled = true) {
  const [items, setItems] = useState<GrupoListItem[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = buildQuery({
        search: filters.search?.trim() || undefined,
        status: filters.status || undefined,
        perfil: filters.perfil || undefined,
        diaSemana:
          filters.diaSemana !== '' && filters.diaSemana !== undefined
            ? Number(filters.diaSemana)
            : undefined,
      });
      const data = await api.get<GrupoListItem[]>(`/api/grupos${qs}`);
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar grupos');
    } finally {
      setLoading(false);
    }
  }, [enabled, filters.search, filters.status, filters.perfil, filters.diaSemana]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void refetch();
    });
    return () => {
      cancelled = true;
    };
  }, [refetch]);

  return { items, loading, error, refetch };
}

export function useGruposMetrics(enabled = true) {
  const [metrics, setMetrics] = useState<GruposMetrics | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<GruposMetrics>('/api/grupos/resumo-saude');
      setMetrics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar indicadores');
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void refetch();
    });
    return () => {
      cancelled = true;
    };
  }, [refetch]);

  return { metrics, loading, error, refetch };
}

export function useGruposVisualizacao(enabled = true) {
  const [items, setItems] = useState<GrupoListItem[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<GrupoListItem[]>('/api/grupos/visualizacao');
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar grupos');
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void refetch();
    });
    return () => {
      cancelled = true;
    };
  }, [refetch]);

  return { items, loading, error, refetch };
}

export interface AvailableGrupoMembroOption {
  id: string;
  nome: string;
  nomeExibicao?: string | null;
  status: string;
}

export interface MembroSemGrupoItem {
  id: string;
  nome: string;
  nomeExibicao?: string | null;
  email?: string | null;
  whatsapp?: string | null;
  fotoUrl?: string | null;
}

export async function getMembrosSemGrupo(): Promise<MembroSemGrupoItem[]> {
  return api.get<MembroSemGrupoItem[]>('/api/grupos/membros-sem-grupo');
}

export async function getGrupoDetail(id: string): Promise<GrupoDetail> {
  return api.get<GrupoDetail>(`/api/grupos/${id}`);
}

export async function getGrupoMembrosDisponiveis(
  id: string,
): Promise<AvailableGrupoMembroOption[]> {
  return api.get<AvailableGrupoMembroOption[]>(
    `/api/grupos/${id}/membros-disponiveis`,
  );
}

export async function getGrupoEncontros(id: string): Promise<GrupoEncontroItem[]> {
  return api.get<GrupoEncontroItem[]>(`/api/grupos/${id}/encontros`);
}

export async function createGrupo(payload: SaveGrupoPayload) {
  return api.post<GrupoListItem>('/api/grupos', payload);
}

export async function updateGrupo(id: string, payload: Partial<SaveGrupoPayload>) {
  return api.patch<GrupoListItem>(`/api/grupos/${id}`, payload);
}

export async function deleteGrupo(id: string) {
  return api.delete<{ deleted: boolean }>(`/api/grupos/${id}`);
}

export async function addGrupoMembro(
  grupoId: string,
  payload: {
    membroId?: string;
    membroIds?: string[];
    role: GrupoMembroRole;
    isHost?: boolean;
  },
) {
  return api.post(`/api/grupos/${grupoId}/membros`, payload);
}

export async function updateGrupoMembro(
  grupoId: string,
  membroId: string,
  payload: { role?: GrupoMembroRole; isHost?: boolean },
) {
  return api.patch(`/api/grupos/${grupoId}/membros/${membroId}`, payload);
}

export async function removeGrupoMembro(grupoId: string, membroId: string) {
  return api.delete(`/api/grupos/${grupoId}/membros/${membroId}`);
}

export async function saveGrupoEncontro(grupoId: string, payload: SaveEncontroPayload) {
  return api.post<GrupoEncontroItem>(`/api/grupos/${grupoId}/encontros`, payload);
}

export async function deleteGrupoEncontro(grupoId: string, encontroId: string) {
  return api.delete(`/api/grupos/${grupoId}/encontros/${encontroId}`);
}

export async function updateGroupTerminology(
  groupTerminology: GroupTerminology,
  groupTerminologyCustom?: string | null,
) {
  return api.patch<{
    groupTerminology: GroupTerminology;
    groupTerminologyCustom: string | null;
  }>('/api/auth/tenant/group-terminology', {
    groupTerminology,
    ...(groupTerminology === 'PERSONALIZADO'
      ? { groupTerminologyCustom: groupTerminologyCustom ?? '' }
      : {}),
  });
}
