'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, HttpError } from '@/lib/api';
import { Ministerio, MinistryRole } from '@/types';

export interface CreateMinisterioDto {
  nome: string;
  descricao?: string;
  funcoes?: string[];
  usaEscalas?: boolean;
}

export interface UpdateMinisterioFuncaoDto {
  id?: string;
  nome: string;
}

export interface UpdateMinisterioDto {
  nome?: string;
  descricao?: string;
  ativo?: boolean;
  funcoes?: string[];
  funcoesDetalhadas?: UpdateMinisterioFuncaoDto[];
  usaEscalas?: boolean;
}

export function useMinisterios() {
  const [ministerios, setMinisterios] = useState<Ministerio[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<Ministerio[]>('/api/ministerios');
      setMinisterios(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof HttpError ? err.message : 'Erro ao carregar ministérios.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch();
  }, []);

  const syncMinisterio = useCallback((updated: Ministerio) => {
    setMinisterios((prev) =>
      prev.map((m) =>
        m.id === updated.id
          ? {
              ...m,
              ...updated,
              _count: {
                ...m._count,
                ...updated._count,
                membros:
                  updated._count?.membros ??
                  (Array.isArray(updated.membros)
                    ? updated.membros.length
                    : (m._count?.membros ?? 0)),
              },
            }
          : m,
      ),
    );
  }, []);

  async function createMinisterio(data: CreateMinisterioDto) {
    const created = await api.post<Ministerio>('/api/ministerios', data);
    await fetch();
    return created;
  }

  async function updateMinisterio(id: string, data: UpdateMinisterioDto) {
    const updated = await api.patch<Ministerio>(`/api/ministerios/${id}`, data);
    syncMinisterio(updated);
    return updated;
  }

  async function deleteMinisterio(id: string) {
    await api.delete(`/api/ministerios/${id}`);
    await fetch();
  }

  async function addMembro(
    ministerioId: string,
    membroId: string,
    role?: MinistryRole,
    podeSerEscalado?: boolean,
    options?: { refetch?: boolean },
  ) {
    await api.post(`/api/ministerios/${ministerioId}/membros`, { membroId, role, podeSerEscalado });
    if (options?.refetch !== false) {
      await fetch();
    }
  }

  async function removeMembro(
    ministerioId: string,
    membroId: string,
    options?: { refetch?: boolean },
  ) {
    await api.delete(`/api/ministerios/${ministerioId}/membros/${membroId}`);
    if (options?.refetch !== false) {
      await fetch();
    }
  }

  async function updateMembroRole(
    ministerioId: string,
    membroId: string,
    role?: MinistryRole,
    funcaoIds?: string[],
    podeSerEscalado?: boolean,
    options?: { refetch?: boolean },
  ) {
    await api.patch(`/api/ministerios/${ministerioId}/membros/${membroId}`, { role, funcaoIds, podeSerEscalado });
    if (options?.refetch !== false) {
      await fetch();
    }
  }

  return {
    ministerios,
    loading,
    error,
    refetch: fetch,
    syncMinisterio,
    createMinisterio,
    updateMinisterio,
    deleteMinisterio,
    addMembro,
    removeMembro,
    updateMembroRole,
  };
}
