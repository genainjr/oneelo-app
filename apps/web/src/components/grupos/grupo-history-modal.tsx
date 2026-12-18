'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Loader2,
  Pencil,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import {
  deleteGrupoEncontro,
  getGrupoEncontros,
  type GrupoEncontroItem,
} from '@/hooks/use-grupos';

interface GrupoHistoryModalProps {
  open: boolean;
  grupoId: string | null;
  grupoNome?: string;
  onClose: () => void;
  onEditEncontro: (encontro: GrupoEncontroItem) => void;
  onChanged: () => void;
}

function formatDateBr(iso: string): string {
  const key = iso.slice(0, 10);
  const [y, m, d] = key.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function GrupoHistoryModal({
  open,
  grupoId,
  grupoNome,
  onClose,
  onEditEncontro,
  onChanged,
}: GrupoHistoryModalProps) {
  const [encontros, setEncontros] = useState<GrupoEncontroItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadEncontros = useCallback(async () => {
    if (!grupoId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getGrupoEncontros(grupoId);
      setEncontros(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao carregar histórico.',
      );
    } finally {
      setLoading(false);
    }
  }, [grupoId]);

  useEffect(() => {
    if (open && grupoId) {
      queueMicrotask(() => {
        void loadEncontros();
      });
    }
  }, [open, grupoId, loadEncontros]);

  const [pendingDeleteEncontro, setPendingDeleteEncontro] = useState<{
    id: string;
    label: string;
  } | null>(null);

  if (!open || !grupoId) return null;

  async function handleDelete(encontroId: string) {
    if (!grupoId) return;
    setDeletingId(encontroId);
    setError(null);
    try {
      await deleteGrupoEncontro(grupoId, encontroId);
      await loadEncontros();
      onChanged();
      setPendingDeleteEncontro(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao excluir encontro.',
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="grupo-history-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <h2
              id="grupo-history-modal-title"
              className="text-base font-semibold text-gray-900"
            >
              Histórico de Encontros {grupoNome ? `— ${grupoNome}` : ''}
            </h2>
            <p className="text-xs text-gray-500">
              Consulte chamadas lançadas, visitantes e anotações pastorais.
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

        <div className="space-y-3 p-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-10 text-gray-400">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : encontros.length === 0 ? (
            <p className="rounded-xl border border-dashed border-gray-200 py-8 text-center text-sm text-gray-500">
              Nenhum encontro registrado para este grupo ainda.
            </p>
          ) : (
            encontros.map((enc) => {
              const memberPresences = enc.presencas.filter((p) => !p.isVisitor);
              const visitors = enc.presencas.filter((p) => p.isVisitor);
              const presentCount = memberPresences.filter(
                (p) => p.status === 'PRESENTE',
              ).length;
              const absentCount = memberPresences.filter(
                (p) => p.status === 'AUSENTE',
              ).length;

              return (
                <div
                  key={enc.id}
                  className="rounded-xl border border-gray-200 bg-gray-50/50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-900">
                        <Calendar className="h-4 w-4 text-brand" />
                        {formatDateBr(enc.dataEncontro)}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                          enc.status === 'REALIZADO'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-gray-200 bg-gray-100 text-gray-600'
                        }`}
                      >
                        {enc.status === 'REALIZADO' ? 'Realizado' : 'Cancelado'}
                      </span>
                      {enc.tema && (
                        <span className="text-xs font-medium text-gray-700">
                          · {enc.tema}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditEncontro(enc)}
                        title="Editar"
                        aria-label="Editar encontro"
                        className="p-2 border border-gray-200 hover:border-blue-200 rounded-xl bg-white hover:bg-blue-50 text-blue-600 transition-all flex items-center justify-center"
                      >
                        <Pencil className="w-4 h-4 text-blue-600" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === enc.id}
                        onClick={() =>
                          setPendingDeleteEncontro({
                            id: enc.id,
                            label: formatDateBr(enc.dataEncontro),
                          })
                        }
                        title="Excluir"
                        aria-label="Excluir encontro"
                        className="p-2 border border-gray-200 hover:border-red-200 rounded-xl bg-white hover:bg-red-50 text-red-500 transition-all flex items-center justify-center disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </button>
                    </div>
                  </div>

                  {enc.status === 'REALIZADO' && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-gray-600">
                      <span>
                        <strong className="text-emerald-700">{presentCount}</strong> presentes
                      </span>
                      <span>
                        <strong className="text-red-600">{absentCount}</strong> ausentes
                      </span>
                      {visitors.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-indigo-700">
                          <UserCheck className="h-3.5 w-3.5" />
                          <strong>{visitors.length}</strong>{' '}
                          {visitors.length === 1 ? 'visitante' : 'visitantes'}:{' '}
                          {visitors
                            .map((v) => v.visitanteNome || v.membro?.nome || 'Visitante')
                            .join(', ')}
                        </span>
                      )}
                    </div>
                  )}

                  {enc.anotacoesPastorais && (
                    <p className="mt-2 rounded-lg border border-amber-200/70 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                      <strong>Anotações pastorais:</strong> {enc.anotacoesPastorais}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={!!pendingDeleteEncontro}
        title="Excluir encontro"
        description={
          pendingDeleteEncontro ? (
            <>
              Tem certeza que deseja excluir o encontro de{' '}
              <strong>{pendingDeleteEncontro.label}</strong>?
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Excluir"
        variant="danger"
        loading={!!pendingDeleteEncontro && deletingId === pendingDeleteEncontro.id}
        onConfirm={() => {
          if (pendingDeleteEncontro) {
            void handleDelete(pendingDeleteEncontro.id);
          }
        }}
        onCancel={() => setPendingDeleteEncontro(null)}
      />
    </div>
  );
}
