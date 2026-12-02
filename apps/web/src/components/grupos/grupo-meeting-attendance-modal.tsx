'use client';

import { useState, useEffect } from 'react';
import { Check, Loader2, Plus, Trash2, UserCheck, X } from 'lucide-react';
import {
  getGrupoDetail,
  saveGrupoEncontro,
  type GrupoDetail,
  type GrupoEncontroItem,
  type SaveEncontroPayload,
} from '@/hooks/use-grupos';
import type { StatusEncontroGrupo, StatusPresencaGrupo } from '@/types';

interface VisitorDraft {
  id: string;
  visitanteNome: string;
  visitanteWhatsapp: string;
  visitanteEmail: string;
  visitanteConsentiuLgpd: boolean;
}

interface GrupoMeetingAttendanceModalProps {
  open: boolean;
  grupoId: string | null;
  grupoNome?: string;
  initialEncontro?: GrupoEncontroItem | null;
  onClose: () => void;
  onSaved: () => void;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function GrupoMeetingAttendanceModal({
  open,
  grupoId,
  grupoNome,
  initialEncontro,
  onClose,
  onSaved,
}: GrupoMeetingAttendanceModalProps) {
  const [detail, setDetail] = useState<GrupoDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [dataEncontro, setDataEncontro] = useState(getTodayIso());
  const [status, setStatus] = useState<StatusEncontroGrupo>('REALIZADO');
  const [tema, setTema] = useState('');
  const [anotacoesPastorais, setAnotacoesPastorais] = useState('');
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, StatusPresencaGrupo>
  >({});
  const [visitors, setVisitors] = useState<VisitorDraft[]>([]);
  const [newVisitorName, setNewVisitorName] = useState('');
  const [newVisitorWhatsapp, setNewVisitorWhatsapp] = useState('');
  const [newVisitorEmail, setNewVisitorEmail] = useState('');
  const [newVisitorLgpd, setNewVisitorLgpd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !grupoId) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setLoading(true);
      setError(null);
      setDataEncontro(
        initialEncontro?.dataEncontro
          ? initialEncontro.dataEncontro.slice(0, 10)
          : getTodayIso(),
      );
      setStatus(initialEncontro?.status ?? 'REALIZADO');
      setTema(initialEncontro?.tema ?? '');
      setAnotacoesPastorais(initialEncontro?.anotacoesPastorais ?? '');
      setVisitors(
        initialEncontro
          ? initialEncontro.presencas
              .filter((p) => p.isVisitor)
              .map((p) => ({
                id: p.id,
                visitanteNome: p.visitanteNome || p.membro?.nome || 'Visitante',
                visitanteWhatsapp: p.visitanteWhatsapp || p.membro?.whatsapp || '',
                visitanteEmail: p.visitanteEmail || '',
                visitanteConsentiuLgpd: p.visitanteConsentiuLgpd,
              }))
          : [],
      );
      setNewVisitorName('');
      setNewVisitorWhatsapp('');
      setNewVisitorEmail('');
      setNewVisitorLgpd(false);

      getGrupoDetail(grupoId)
        .then((res) => {
          if (cancelled) return;
          setDetail(res);
          const initial: Record<string, StatusPresencaGrupo> = {};
          for (const gm of res.membros) {
            const existingPresence = initialEncontro?.presencas.find(
              (p) => !p.isVisitor && p.membroId === gm.membroId,
            );
            initial[gm.membroId] = existingPresence?.status ?? 'PRESENTE';
          }
          setAttendanceMap(initial);
        })
        .catch((err) => {
          if (cancelled) return;
          setError(
            err instanceof Error ? err.message : 'Erro ao carregar participantes.',
          );
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [open, grupoId, initialEncontro]);

  if (!open || !grupoId) return null;

  function handleAddVisitor() {
    if (!newVisitorName.trim()) return;
    setVisitors((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random()}`,
        visitanteNome: newVisitorName.trim(),
        visitanteWhatsapp: newVisitorWhatsapp.trim(),
        visitanteEmail: newVisitorEmail.trim(),
        visitanteConsentiuLgpd: newVisitorLgpd,
      },
    ]);
    setNewVisitorName('');
    setNewVisitorWhatsapp('');
    setNewVisitorEmail('');
    setNewVisitorLgpd(false);
  }

  async function handleSave() {
    if (!grupoId) return;
    setSaving(true);
    setError(null);

    const memberPresences: SaveEncontroPayload['presencas'] =
      status === 'REALIZADO'
        ? (detail?.membros ?? []).map((gm) => ({
            membroId: gm.membroId,
            status: attendanceMap[gm.membroId] ?? 'PRESENTE',
          }))
        : [];

    const allVisitors = [...visitors];
    if (newVisitorName.trim()) {
      allVisitors.push({
        id: `pending-${Date.now()}`,
        visitanteNome: newVisitorName.trim(),
        visitanteWhatsapp: newVisitorWhatsapp.trim(),
        visitanteEmail: newVisitorEmail.trim(),
        visitanteConsentiuLgpd: newVisitorLgpd,
      });
    }

    const visitantes: NonNullable<SaveEncontroPayload['visitantes']> =
      status === 'REALIZADO'
        ? allVisitors.map((v) => ({
            nome: v.visitanteNome,
            whatsapp: v.visitanteWhatsapp || undefined,
            cadastrarComoVisitante: v.visitanteConsentiuLgpd,
          }))
        : [];

    try {
      await saveGrupoEncontro(grupoId, {
        dataEncontro,
        status,
        tema: tema.trim() || null,
        anotacoesPastorais: anotacoesPastorais.trim() || null,
        presencas: memberPresences,
        visitantes,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar encontro.');
    } finally {
      setSaving(false);
    }
  }

  const presentCount = Object.values(attendanceMap).filter(
    (s) => s === 'PRESENTE',
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="grupo-attendance-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[94vh] overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <h2
              id="grupo-attendance-modal-title"
              className="text-base font-semibold text-gray-900"
            >
              Chamada em 30s {grupoNome ? `— ${grupoNome}` : ''}
            </h2>
            <p className="text-xs text-gray-500">
              Registre rapidamente a realização do encontro, presenças e visitantes.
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Data do Encontro
              </label>
              <input
                type="date"
                value={dataEncontro}
                onChange={(e) => setDataEncontro(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StatusEncontroGrupo)}
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none"
              >
                <option value="REALIZADO">Encontro Realizado</option>
                <option value="CANCELADO">Não houve encontro / Cancelado</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Tema / Palavra (opcional)
              </label>
              <input
                type="text"
                value={tema}
                onChange={(e) => setTema(e.target.value)}
                placeholder="Ex.: Fé e Comunhão"
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-brand focus:outline-none"
              />
            </div>
          </div>

          {status === 'REALIZADO' && (
            <>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Participantes ({presentCount}/{detail?.membros.length ?? 0} presentes)
                  </span>
                </div>

                {loading ? (
                  <div className="flex items-center justify-center py-8 text-gray-400">
                    <Loader2 className="h-5 w-5 animate-spin" />
                  </div>
                ) : (detail?.membros.length ?? 0) === 0 ? (
                  <p className="rounded-xl border border-dashed border-gray-200 py-5 text-center text-xs text-gray-500">
                    Nenhum participante fixo vinculado. Você ainda pode registrar visitantes abaixo.
                  </p>
                ) : (
                  <div className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                    {detail!.membros.map((gm) => {
                      const current = attendanceMap[gm.membroId] ?? 'PRESENTE';
                      return (
                        <div
                          key={gm.membroId}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                        >
                          <span className="text-sm font-medium text-gray-900">
                            {gm.membro.nomeExibicao || gm.membro.nome}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {(
                              [
                                ['PRESENTE', 'Presente', 'bg-emerald-600 text-white border-emerald-600'],
                                ['AUSENTE', 'Ausente', 'bg-red-600 text-white border-red-600'],
                                ['JUSTIFICADO', 'Justificado', 'bg-amber-500 text-white border-amber-500'],
                              ] as const
                            ).map(([val, label, activeCls]) => (
                              <button
                                key={val}
                                type="button"
                                onClick={() =>
                                  setAttendanceMap((prev) => ({
                                    ...prev,
                                    [gm.membroId]: val,
                                  }))
                                }
                                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                                  current === val
                                    ? activeCls
                                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Visitantes */}
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                  <UserCheck className="h-4 w-4 text-brand" />
                  Visitantes no encontro ({visitors.length})
                </p>

                {visitors.length > 0 && (
                  <div className="mb-3 space-y-1.5">
                    {visitors.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-gray-900">
                            {v.visitanteNome}
                          </span>
                          {v.visitanteWhatsapp && (
                            <span className="ml-2 text-gray-500">
                              {v.visitanteWhatsapp}
                            </span>
                          )}
                          {v.visitanteConsentiuLgpd && (
                            <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                              LGPD OK
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setVisitors((prev) => prev.filter((item) => item.id !== v.id))
                          }
                          className="text-gray-400 hover:text-red-600"
                          aria-label="Remover visitante"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    value={newVisitorName}
                    onChange={(e) => setNewVisitorName(e.target.value)}
                    placeholder="Nome do visitante"
                    className="sm:col-span-5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm focus:border-brand focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newVisitorWhatsapp}
                    onChange={(e) => setNewVisitorWhatsapp(e.target.value)}
                    placeholder="WhatsApp (opcional)"
                    className="sm:col-span-4 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm focus:border-brand focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!newVisitorName.trim()}
                    onClick={handleAddVisitor}
                    className="sm:col-span-3 inline-flex items-center justify-center gap-1 rounded-xl border border-brand bg-white px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand/5 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Visitante
                  </button>
                </div>

                <label className="mt-2 inline-flex items-center gap-2 text-xs text-gray-600">
                  <input
                    type="checkbox"
                    checked={newVisitorLgpd}
                    onChange={(e) => setNewVisitorLgpd(e.target.checked)}
                    className="rounded border-gray-300 text-brand focus:ring-brand"
                  />
                  Visitante autorizou contato pastoral (cadastra como VISITANTE sem duplicar)
                </label>
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">
              Anotações pastorais do encontro (opcional — visível apenas para liderança)
            </label>
            <textarea
              rows={2}
              value={anotacoesPastorais}
              onChange={(e) => setAnotacoesPastorais(e.target.value)}
              placeholder="Pedidos de oração, encaminhamentos ou motivo do cancelamento..."
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-brand focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-gray-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:opacity-95 disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              {saving ? 'Salvando...' : 'Confirmar Chamada'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
