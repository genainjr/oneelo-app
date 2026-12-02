'use client';

import { useState, useEffect, useCallback } from 'react';
import { Home, Loader2, Trash2, UserPlus, X } from 'lucide-react';
import { api } from '@/lib/api';
import {
  addGrupoMembro,
  getGrupoDetail,
  removeGrupoMembro,
  updateGrupoMembro,
  type GrupoDetail,
} from '@/hooks/use-grupos';
import type { GrupoMembroRole, PaginatedItemsResponse } from '@/types';

interface SimpleMemberOption {
  id: string;
  nome: string;
  nomeExibicao?: string | null;
  status: string;
}

const ROLE_LABELS: Record<GrupoMembroRole, string> = {
  LEADER: 'Líder',
  CO_LEADER: 'Co-líder',
  MEMBER: 'Participante',
};

interface GrupoMembersModalProps {
  open: boolean;
  grupoId: string | null;
  grupoNome?: string;
  onClose: () => void;
  onUpdated: () => void;
}

export function GrupoMembersModal({
  open,
  grupoId,
  grupoNome,
  onClose,
  onUpdated,
}: GrupoMembersModalProps) {
  const [detail, setDetail] = useState<GrupoDetail | null>(null);
  const [churchMembers, setChurchMembers] = useState<SimpleMemberOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedMembroId, setSelectedMembroId] = useState('');
  const [selectedRole, setSelectedRole] = useState<GrupoMembroRole>('MEMBER');
  const [selectedIsHost, setSelectedIsHost] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!grupoId) return;
    setLoading(true);
    setError(null);
    try {
      const [gDetail, membersRes] = await Promise.all([
        getGrupoDetail(grupoId),
        api.get<PaginatedItemsResponse<SimpleMemberOption> | SimpleMemberOption[]>(
          '/api/membros?status=ATIVO',
        ),
      ]);
      setDetail(gDetail);
      const list = Array.isArray(membersRes) ? membersRes : membersRes.items ?? [];
      setChurchMembers(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao carregar participantes.',
      );
    } finally {
      setLoading(false);
    }
  }, [grupoId]);

  useEffect(() => {
    if (open && grupoId) {
      queueMicrotask(() => {
        void loadData();
      });
    }
  }, [open, grupoId, loadData]);

  if (!open || !grupoId) return null;

  const activeMemberIds = new Set((detail?.membros ?? []).map((m) => m.membroId));
  const availableMembers = churchMembers.filter((m) => !activeMemberIds.has(m.id));

  async function handleAddMember() {
    if (!grupoId || !selectedMembroId) return;
    setSubmitting(true);
    setError(null);
    try {
      await addGrupoMembro(grupoId, {
        membroId: selectedMembroId,
        role: selectedRole,
        isHost: selectedIsHost,
      });
      setSelectedMembroId('');
      setSelectedRole('MEMBER');
      setSelectedIsHost(false);
      await loadData();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar participante.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleChangeRole(membroId: string, role: GrupoMembroRole) {
    if (!grupoId) return;
    try {
      await updateGrupoMembro(grupoId, membroId, { role });
      await loadData();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar papel.');
    }
  }

  async function handleToggleHost(membroId: string, currentHost: boolean) {
    if (!grupoId) return;
    try {
      await updateGrupoMembro(grupoId, membroId, { isHost: !currentHost });
      await loadData();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar anfitrião.');
    }
  }

  async function handleRemoveMember(membroId: string) {
    if (!grupoId) return;
    try {
      await removeGrupoMembro(grupoId, membroId);
      await loadData();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover participante.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="grupo-members-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <h2 id="grupo-members-modal-title" className="text-base font-semibold text-gray-900">
              Gerenciar Participantes e Líderes {grupoNome ? `— ${grupoNome}` : ''}
            </h2>
            <p className="text-xs text-gray-500">
              Defina líderes, co-líderes, anfitriões e participantes do grupo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Adicionar participante */}
          <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
            <p className="mb-2.5 text-xs font-semibold text-gray-700">
              Adicionar membro ativo
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <select
                value={selectedMembroId}
                onChange={(e) => setSelectedMembroId(e.target.value)}
                className="sm:col-span-6 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none"
              >
                <option value="">Selecione um membro...</option>
                {availableMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nomeExibicao || m.nome}
                  </option>
                ))}
              </select>

              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as GrupoMembroRole)}
                className="sm:col-span-3 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none"
              >
                <option value="MEMBER">Participante</option>
                <option value="CO_LEADER">Co-líder</option>
                <option value="LEADER">Líder</option>
              </select>

              <button
                type="button"
                disabled={!selectedMembroId || submitting}
                onClick={() => void handleAddMember()}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-sm font-medium text-brand-foreground hover:opacity-95 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                Adicionar
              </button>
            </div>
            <label className="mt-2.5 inline-flex items-center gap-2 text-xs text-gray-600">
              <input
                type="checkbox"
                checked={selectedIsHost}
                onChange={(e) => setSelectedIsHost(e.target.checked)}
                className="rounded border-gray-300 text-brand focus:ring-brand"
              />
              Marcar como anfitrião do encontro
            </label>
          </div>

          {/* Lista de participantes */}
          {loading ? (
            <div className="flex items-center justify-center py-8 text-gray-400">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : (detail?.membros.length ?? 0) === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500">
              Nenhum participante vinculado a este grupo ainda.
            </p>
          ) : (
            <div className="divide-y divide-gray-100 rounded-xl border border-gray-200">
              {detail!.membros.map((gm) => (
                <div
                  key={gm.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-gray-900">
                        {gm.membro.nomeExibicao || gm.membro.nome}
                      </span>
                      {gm.isHost && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 border border-amber-200">
                          <Home className="h-3 w-3" />
                          Anfitrião
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      {ROLE_LABELS[gm.role]}
                      {gm.membro.whatsapp ? ` · ${gm.membro.whatsapp}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={gm.role}
                      onChange={(e) =>
                        void handleChangeRole(gm.membroId, e.target.value as GrupoMembroRole)
                      }
                      aria-label={`Papel de ${gm.membro.nome}`}
                      className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs focus:border-brand focus:outline-none"
                    >
                      <option value="LEADER">Líder</option>
                      <option value="CO_LEADER">Co-líder</option>
                      <option value="MEMBER">Participante</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => void handleToggleHost(gm.membroId, gm.isHost)}
                      title={gm.isHost ? 'Remover anfitrião' : 'Definir como anfitrião'}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        gm.isHost
                          ? 'border-amber-300 bg-amber-50 text-amber-800'
                          : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      Anfitrião
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleRemoveMember(gm.membroId)}
                      title="Remover do grupo"
                      className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
