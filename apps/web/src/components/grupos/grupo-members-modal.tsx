'use client';

import { useState, useEffect, useCallback } from 'react';
import { Home, Loader2, Search, Trash2, UserPlus, X } from 'lucide-react';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import {
  getMembroPrintName,
  type MembroOption,
} from '@/components/app/membro-search-combobox';
import { includesNormalizedText } from '@/lib/utils';
import {
  addGrupoMembro,
  getGrupoDetail,
  getGrupoMembrosDisponiveis,
  removeGrupoMembro,
  updateGrupoMembro,
  type GrupoDetail,
} from '@/hooks/use-grupos';
import type { GrupoMembroRole } from '@/types';

interface SimpleMemberOption extends MembroOption {
  status: string;
}

const ROLE_ORDER: Record<GrupoMembroRole, number> = {
  LEADER: 0,
  CO_LEADER: 1,
  MEMBER: 2,
};

const ROLE_LABELS: Record<GrupoMembroRole, string> = {
  LEADER: 'Líder',
  CO_LEADER: 'Co-líder',
  MEMBER: 'Membro',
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
  const [selectedMembroIds, setSelectedMembroIds] = useState<string[]>([]);
  const [membroSearch, setMembroSearch] = useState('');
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
        getGrupoMembrosDisponiveis(grupoId),
      ]);
      setDetail(gDetail);
      setChurchMembers(Array.isArray(membersRes) ? membersRes : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao carregar membros.',
      );
    } finally {
      setLoading(false);
    }
  }, [grupoId]);

  useEffect(() => {
    if (open && grupoId) {
      queueMicrotask(() => {
        setSelectedMembroIds([]);
        setMembroSearch('');
        void loadData();
      });
    }
  }, [open, grupoId, loadData]);

  if (!open || !grupoId) return null;

  const activeMemberIds = new Set((detail?.membros ?? []).map((m) => m.membroId));
  const availableMembers = churchMembers
    .filter((m) => !activeMemberIds.has(m.id))
    .sort((a, b) =>
      getMembroPrintName(a).localeCompare(getMembroPrintName(b), 'pt-BR', {
        sensitivity: 'base',
      }),
    );
  const filteredAvailableMembers = membroSearch.trim()
    ? availableMembers.filter((m) =>
        includesNormalizedText(getMembroPrintName(m), membroSearch),
      )
    : availableMembers;
  const selectedIdSet = new Set(selectedMembroIds);
  const sortedGroupMembers = [...(detail?.membros ?? [])].sort((a, b) => {
    const roleDiff = ROLE_ORDER[a.role] - ROLE_ORDER[b.role];
    if (roleDiff !== 0) return roleDiff;
    return getMembroPrintName(a.membro).localeCompare(
      getMembroPrintName(b.membro),
      'pt-BR',
      { sensitivity: 'base' },
    );
  });

  function toggleMembroSelection(id: string) {
    setSelectedMembroIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function selectAllFiltered() {
    const filteredIds = filteredAvailableMembers.map((m) => m.id);
    setSelectedMembroIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  }

  async function handleAddMember() {
    if (!grupoId || selectedMembroIds.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      await addGrupoMembro(grupoId, {
        membroIds: selectedMembroIds,
        role: selectedRole,
        isHost: selectedIsHost,
      });
      setSelectedMembroIds([]);
      setMembroSearch('');
      setSelectedRole('MEMBER');
      setSelectedIsHost(false);
      await loadData();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar membros.');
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

  const [pendingRemoveMember, setPendingRemoveMember] = useState<{
    membroId: string;
    nome: string;
  } | null>(null);
  const [removingMember, setRemovingMember] = useState(false);

  async function handleRemoveMember(membroId: string) {
    if (!grupoId) return;
    setRemovingMember(true);
    try {
      await removeGrupoMembro(grupoId, membroId);
      await loadData();
      onUpdated();
      setPendingRemoveMember(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover membro.');
    } finally {
      setRemovingMember(false);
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
              Gerenciar Membros e Líderes {grupoNome ? `— ${grupoNome}` : ''}
            </h2>
            <p className="text-xs text-gray-500">
              Defina líderes, co-líderes, anfitriões e membros do grupo.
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

          {/* Adicionar membros em lote */}
          <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-700">
                Adicionar membros ativos
              </p>
              <div className="flex items-center gap-2 text-xs">
                {selectedMembroIds.length > 0 && (
                  <span className="rounded-full bg-brand/10 px-2.5 py-0.5 font-semibold text-brand">
                    {selectedMembroIds.length}{' '}
                    {selectedMembroIds.length === 1 ? 'selecionado' : 'selecionados'}
                  </span>
                )}
                {filteredAvailableMembers.length > 0 && (
                  <button
                    type="button"
                    onClick={selectAllFiltered}
                    className="font-medium text-brand hover:underline"
                  >
                    Selecionar visíveis
                  </button>
                )}
                {selectedMembroIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedMembroIds([])}
                    className="font-medium text-gray-500 hover:text-gray-700 hover:underline"
                  >
                    Limpar
                  </button>
                )}
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={membroSearch}
                onChange={(e) => setMembroSearch(e.target.value)}
                placeholder={loading ? 'Carregando membros...' : 'Buscar membro pelo nome...'}
                disabled={loading}
                className="w-full rounded-xl border border-gray-200 bg-white py-2 pl-9 pr-8 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-gray-100"
              />
              {membroSearch && (
                <button
                  type="button"
                  onClick={() => setMembroSearch('')}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-gray-400 hover:text-gray-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="max-h-44 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200 bg-white">
              {loading ? (
                <div className="flex items-center justify-center py-6 text-gray-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
              ) : filteredAvailableMembers.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-gray-500">
                  Nenhum membro disponível encontrado.
                </p>
              ) : (
                filteredAvailableMembers.map((m) => {
                  const checked = selectedIdSet.has(m.id);
                  return (
                    <label
                      key={m.id}
                      className={`flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-gray-50 ${
                        checked ? 'bg-brand/5' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMembroSelection(m.id)}
                        className="h-4 w-4 rounded border-gray-300 text-brand focus:ring-brand"
                      />
                      <span className="truncate font-medium text-gray-800">
                        {getMembroPrintName(m)}
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-40 space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-600">
                    Papel
                  </label>
                  <select
                    value={selectedRole}
                    onChange={(e) => setSelectedRole(e.target.value as GrupoMembroRole)}
                    className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none"
                  >
                    <option value="MEMBER">Membro</option>
                    <option value="CO_LEADER">Co-líder</option>
                    <option value="LEADER">Líder</option>
                  </select>
                </div>

                <label className="mt-4 inline-flex items-center gap-2 text-xs text-gray-600">
                  <input
                    type="checkbox"
                    checked={selectedIsHost}
                    onChange={(e) => setSelectedIsHost(e.target.checked)}
                    className="rounded border-gray-300 text-brand focus:ring-brand"
                  />
                  Marcar como anfitrião do encontro
                </label>
              </div>

              <button
                type="button"
                disabled={selectedMembroIds.length === 0 || submitting}
                onClick={() => void handleAddMember()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:opacity-95 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                {selectedMembroIds.length > 0
                  ? `Adicionar (${selectedMembroIds.length})`
                  : 'Adicionar'}
              </button>
            </div>
          </div>

          {/* Lista de membros */}
          {loading ? (
            <div className="flex items-center justify-center py-8 text-gray-400">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : (detail?.membros.length ?? 0) === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500">
              Nenhum membro vinculado a este grupo ainda.
            </p>
          ) : (
            <div className="max-h-[45vh] divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200">
              {sortedGroupMembers.map((gm) => (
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
                      <option value="MEMBER">Membro</option>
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
                      onClick={() =>
                        setPendingRemoveMember({
                          membroId: gm.membroId,
                          nome: getMembroPrintName(gm.membro),
                        })
                      }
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

      <ConfirmDialog
        isOpen={!!pendingRemoveMember}
        title="Remover membro do grupo"
        description={
          pendingRemoveMember ? (
            <>
              Tem certeza que deseja remover <strong>{pendingRemoveMember.nome}</strong> deste grupo?
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Remover"
        variant="danger"
        loading={removingMember}
        onConfirm={() => {
          if (pendingRemoveMember) {
            void handleRemoveMember(pendingRemoveMember.membroId);
          }
        }}
        onCancel={() => setPendingRemoveMember(null)}
      />
    </div>
  );
}
