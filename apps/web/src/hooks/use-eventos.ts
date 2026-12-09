'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, buildQuery, HttpError } from '@/lib/api';
import {
  Evento,
  EventoInscricao,
  EventoInscricoesListResponse,
  EventoMembroDisponivelOption,
  EventoMinisterioInput,
  EventosEmLoteInput,
  EventosEmLoteResponse,
  MinhaInscricaoEvento,
  NotificarAgendaPublico,
  NotificarAgendaResponse,
} from '@/types';

export type { EventoInscricoesListResponse };

export interface FilterEventos {
  dataInicio?: string;
  dataFim?: string;
  status?: string;
  tipo?: string;
  ministerioId?: string;
}

export interface UseEventosOptions {
  scope?: 'PUBLIC' | 'MANAGE';
}

export type EventoInput = Partial<Omit<Evento, 'ministerios'>> & {
  ministerios?: EventoMinisterioInput[];
  ministerioIds?: string[];
  notificarMembros?: boolean;
};

export function useEventos(initialFilter: FilterEventos = {}, options: UseEventosOptions = {}) {
  const scope = options.scope ?? 'PUBLIC';
  const [rawEventos, setRawEventos] = useState<Evento[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterEventos>(initialFilter);
  const fetchedPeriodRef = useRef<{ dataInicio?: string; dataFim?: string }>({
    dataInicio: initialFilter.dataInicio,
    dataFim: initialFilter.dataFim,
  });

  const fetchEventos = useCallback(async (f: FilterEventos = filter) => {
    setLoading(true);
    setError(null);
    fetchedPeriodRef.current = {
      dataInicio: f.dataInicio,
      dataFim: f.dataFim,
    };
    try {
      const data = await api.get<Evento[]>(
        `/api/eventos${buildQuery({
          dataInicio: f.dataInicio,
          dataFim: f.dataFim,
          scope,
        })}`,
      );
      setRawEventos(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof HttpError ? err.message : 'Erro ao carregar eventos.');
    } finally {
      setLoading(false);
    }
  }, [filter, scope]);

  useEffect(() => {
    // The initial request intentionally runs once; subsequent requests use applyFilter.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchEventos(initialFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const eventos = useMemo(() => {
    return rawEventos.filter((evento) => {
      if (filter.status && evento.status !== filter.status) {
        return false;
      }
      if (filter.tipo && evento.tipo !== filter.tipo) {
        return false;
      }
      if (filter.ministerioId) {
        const hasMinisterio = (evento.ministerios || []).some(
          (item) => item.ministerioId === filter.ministerioId || item.ministerio?.id === filter.ministerioId,
        );
        if (!hasMinisterio) return false;
      }
      return true;
    });
  }, [rawEventos, filter.status, filter.tipo, filter.ministerioId]);

  async function createEvento(data: EventoInput) {
    const created = await api.post<Evento>('/api/eventos', data);
    setRawEventos((prev) => [created, ...prev]);
    return created;
  }

  async function createEventosEmLote(data: EventosEmLoteInput) {
    const response = await api.post<EventosEmLoteResponse>('/api/eventos/lote', data);
    setRawEventos((prev) => [...response.eventos, ...prev].sort(
      (a, b) => new Date(a.dataInicio).getTime() - new Date(b.dataInicio).getTime(),
    ));
    return response;
  }

  async function updateEvento(id: string, data: EventoInput) {
    const updated = await api.patch<Evento>(`/api/eventos/${id}`, data);
    setRawEventos((prev) => prev.map((e) => (e.id === id ? updated : e)));
    return updated;
  }

  async function deleteEvento(id: string, options?: { notificarMembros?: boolean }) {
    const query =
      options?.notificarMembros === false ? '?notificarMembros=false' : '';
    await api.delete(`/api/eventos/${id}${query}`);
    setRawEventos((prev) => prev.filter((e) => e.id !== id));
  }

  async function uploadBanner(eventoId: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post<{ bannerUrl: string; bannerKey: string }>(
      `/api/eventos/${eventoId}/banner`,
      formData,
    );
    setRawEventos((prev) =>
      prev.map((e) =>
        e.id === eventoId
          ? { ...e, bannerUrl: res.bannerUrl, bannerKey: res.bannerKey }
          : e,
      ),
    );
    return res;
  }

  async function removeBanner(eventoId: string) {
    await api.delete(`/api/eventos/${eventoId}/banner`);
    setRawEventos((prev) =>
      prev.map((e) =>
        e.id === eventoId ? { ...e, bannerUrl: null, bannerKey: null } : e,
      ),
    );
  }

  async function confirmarPresenca(eventoId: string) {
    const res = await api.post<{
      alreadyRegistered: boolean;
      inscricao: MinhaInscricaoEvento;
    }>(`/api/eventos/${eventoId}/inscricoes`, {});
    await fetchEventos(filter);
    return res;
  }

  async function cancelarMinhaInscricao(eventoId: string) {
    const res = await api.delete<{ cancelled: boolean }>(
      `/api/eventos/${eventoId}/inscricoes/minha`,
    );
    await fetchEventos(filter);
    return res;
  }

  async function notificarAgenda(
    eventoId: string,
    publicoAlvo?: NotificarAgendaPublico,
  ) {
    return api.post<NotificarAgendaResponse>(
      `/api/eventos/${eventoId}/notificar-agenda`,
      publicoAlvo ? { publicoAlvo } : {},
    );
  }

  const applyFilter = useCallback(
    (newFilter: FilterEventos) => {
      setFilter((prev) => {
        const merged = { ...prev, ...newFilter };
        const periodChanged =
          (merged.dataInicio ?? '') !== (fetchedPeriodRef.current.dataInicio ?? '') ||
          (merged.dataFim ?? '') !== (fetchedPeriodRef.current.dataFim ?? '');
        if (periodChanged) {
          void fetchEventos(merged);
        }
        return merged;
      });
    },
    [fetchEventos],
  );

  return {
    eventos,
    loading,
    error,
    filter,
    applyFilter,
    refetch: () => fetchEventos(filter),
    createEvento,
    createEventosEmLote,
    updateEvento,
    deleteEvento,
    uploadBanner,
    removeBanner,
    confirmarPresenca,
    cancelarMinhaInscricao,
    notificarAgenda,
  };
}

export interface InscricoesFilterState {
  search?: string;
  origem?: '' | 'MEMBRO' | 'PUBLICO';
  status?: '' | 'CONFIRMADA' | 'PRESENTE' | 'CANCELADA';
}

export function useEventoInscricoes(eventoId: string | null) {
  const [data, setData] = useState<EventoInscricoesListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<InscricoesFilterState>({});

  const fetchInscricoes = useCallback(
    async (nextFilters: InscricoesFilterState = filters) => {
      if (!eventoId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await api.get<EventoInscricoesListResponse>(
          `/api/eventos/${eventoId}/inscricoes${buildQuery({
            search: nextFilters.search?.trim() || undefined,
            origem: nextFilters.origem || undefined,
            status: nextFilters.status || undefined,
          })}`,
        );
        setData(res);
      } catch (err) {
        setError(
          err instanceof HttpError
            ? err.message
            : 'Erro ao carregar inscritos do evento.',
        );
      } finally {
        setLoading(false);
      }
    },
    [eventoId, filters],
  );

  useEffect(() => {
    if (eventoId) {
      void fetchInscricoes(filters);
    } else {
      setData(null);
    }
  }, [eventoId, filters, fetchInscricoes]);

  async function realizarCheckin(payload: {
    inscricaoId?: string;
    codigoConfirmacao?: string;
    token?: string;
    qrPayload?: string;
  }) {
    if (!eventoId) throw new Error('Evento não selecionado.');
    const res = await api.post<{
      alreadyCheckedIn: boolean;
      checkedInAt: string;
      message: string;
      inscricao: EventoInscricao;
    }>(`/api/eventos/${eventoId}/checkin`, payload);
    await fetchInscricoes(filters);
    return res;
  }

  async function converterVisitante(inscricaoId: string) {
    if (!eventoId) throw new Error('Evento não selecionado.');
    const res = await api.post<{
      alreadyLinked?: boolean;
      createdNewVisitor?: boolean;
      membroId: string;
      inscricao: EventoInscricao;
    }>(`/api/eventos/${eventoId}/inscricoes/${inscricaoId}/converter-visitante`, {});
    await fetchInscricoes(filters);
    return res;
  }

  async function listarMembrosDisponiveis(search?: string) {
    if (!eventoId) throw new Error('Evento não selecionado.');
    return api.get<EventoMembroDisponivelOption[]>(
      `/api/eventos/${eventoId}/membros-disponiveis${buildQuery({
        search: search?.trim() || undefined,
      })}`,
    );
  }

  async function inscreverMembroAssistido(membroId: string) {
    if (!eventoId) throw new Error('Evento não selecionado.');
    const res = await api.post<{
      message: string;
      inscricao: EventoInscricao;
    }>(`/api/eventos/${eventoId}/inscricoes/assistida`, { membroId });
    await fetchInscricoes(filters);
    return res;
  }

  return {
    data,
    loading,
    error,
    filters,
    setFilters,
    refetch: () => fetchInscricoes(filters),
    realizarCheckin,
    converterVisitante,
    listarMembrosDisponiveis,
    inscreverMembroAssistido,
  };
}

export function useMinhasInscricoes() {
  const [inscricoes, setInscricoes] = useState<MinhaInscricaoEvento[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<MinhaInscricaoEvento[]>(
        '/api/eventos/minhas-inscricoes',
      );
      setInscricoes(Array.isArray(res) ? res : []);
    } catch (err) {
      setError(
        err instanceof HttpError
          ? err.message
          : 'Erro ao carregar suas inscrições.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  async function cancelar(eventoId: string) {
    await api.delete(`/api/eventos/${eventoId}/inscricoes/minha`);
    await refetch();
  }

  return {
    inscricoes,
    loading,
    error,
    refetch,
    cancelar,
  };
}
