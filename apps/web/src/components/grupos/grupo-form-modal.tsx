'use client';

import { useState, useEffect, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  createGrupo,
  updateGrupo,
  type GrupoListItem,
  type SaveGrupoPayload,
} from '@/hooks/use-grupos';
import type { FrequenciaGrupo, PerfilGrupo, StatusGrupo } from '@/types';

const PERFIL_OPTIONS: Array<{ value: PerfilGrupo; label: string }> = [
  { value: 'MISTO', label: 'Geral (sem público específico)' },
  { value: 'CASAIS', label: 'Casais' },
  { value: 'JOVENS', label: 'Jovens' },
  { value: 'ADOLESCENTES', label: 'Adolescentes (12–17)' },
  { value: 'MULHERES', label: 'Mulheres' },
  { value: 'HOMENS', label: 'Homens' },
  { value: 'SENIOR', label: 'Idosos (60+)' },
];

const FREQUENCIA_OPTIONS: Array<{ value: FrequenciaGrupo; label: string }> = [
  { value: 'SEMANAL', label: 'Semanal' },
  { value: 'QUINZENAL', label: 'Quinzenal' },
  { value: 'MENSAL', label: 'Mensal' },
  { value: 'SOB_DEMANDA', label: 'Sob demanda (sem cobrança)' },
];

const STATUS_OPTIONS: Array<{ value: StatusGrupo; label: string }> = [
  { value: 'ATIVO', label: 'Ativo' },
  { value: 'EM_PAUSA', label: 'Em pausa' },
  { value: 'ENCERRADO', label: 'Encerrado' },
];

const WEEKDAY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Sem dia fixo' },
  { value: '0', label: 'Domingo' },
  { value: '1', label: 'Segunda-feira' },
  { value: '2', label: 'Terça-feira' },
  { value: '3', label: 'Quarta-feira' },
  { value: '4', label: 'Quinta-feira' },
  { value: '5', label: 'Sexta-feira' },
  { value: '6', label: 'Sábado' },
];

interface GrupoFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  grupo?: GrupoListItem | null;
  singularLabel: string;
  createTitle?: string;
}

export function GrupoFormModal({
  open,
  onClose,
  onSaved,
  grupo,
  singularLabel,
  createTitle,
}: GrupoFormModalProps) {
  const isEditing = Boolean(grupo);

  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [perfis, setPerfis] = useState<PerfilGrupo[]>(['MISTO']);
  const [frequencia, setFrequencia] = useState<FrequenciaGrupo>('SEMANAL');
  const [status, setStatus] = useState<StatusGrupo>('ATIVO');
  const [diaSemana, setDiaSemana] = useState<string>('3');
  const [horario, setHorario] = useState('20:00');
  const [bairro, setBairro] = useState('');
  const [cidade, setCidade] = useState('');
  const [endereco, setEndereco] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      if (grupo) {
        setNome(grupo.nome ?? '');
        setDescricao(grupo.descricao ?? '');
        setPerfis(grupo.perfis && grupo.perfis.length > 0 ? grupo.perfis : ['MISTO']);
        setFrequencia(grupo.frequencia ?? 'SEMANAL');
        setStatus(grupo.status ?? 'ATIVO');
        setDiaSemana(
          grupo.diaSemana !== null && grupo.diaSemana !== undefined
            ? String(grupo.diaSemana)
            : '',
        );
        setHorario(grupo.horario ?? '');
        setBairro(grupo.bairro ?? '');
        setCidade(grupo.cidade ?? '');
        setEndereco(grupo.endereco ?? '');
      } else {
        setNome('');
        setDescricao('');
        setPerfis(['MISTO']);
        setFrequencia('SEMANAL');
        setStatus('ATIVO');
        setDiaSemana('3');
        setHorario('20:00');
        setBairro('');
        setCidade('');
        setEndereco('');
      }
      setError(null);
    });
  }, [open, grupo]);

  if (!open) return null;

  function togglePerfil(value: PerfilGrupo) {
    if (value === 'MISTO') {
      setPerfis(['MISTO']);
      return;
    }
    setPerfis((prev) => {
      const withoutMisto = prev.filter((p) => p !== 'MISTO');
      const next = withoutMisto.includes(value)
        ? withoutMisto.filter((p) => p !== value)
        : [...withoutMisto, value];
      return next.length > 0 ? next : ['MISTO'];
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim()) {
      setError('Informe o nome.');
      return;
    }

    setSaving(true);
    setError(null);
    const payload: SaveGrupoPayload = {
      nome: nome.trim(),
      descricao: descricao.trim() || null,
      perfis,
      frequencia,
      status,
      diaSemana: diaSemana === '' ? null : Number(diaSemana),
      horario: horario.trim() || null,
      bairro: bairro.trim() || null,
      cidade: cidade.trim() || null,
      endereco: endereco.trim() || null,
    };

    try {
      if (isEditing && grupo) {
        await updateGrupo(grupo.id, payload);
      } else {
        await createGrupo(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao salvar informações.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="grupo-form-modal-title"
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h2 id="grupo-form-modal-title" className="text-base font-semibold text-gray-900">
            {isEditing ? `Editar ${singularLabel}` : createTitle ?? `Novo ${singularLabel}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">
              Nome *
            </label>
            <input
              type="text"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder={`Ex.: ${singularLabel} Vida Nova`}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              required
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-gray-700">
                Perfil (opcional)
              </label>
              <span className="text-[11px] text-gray-400">
                Selecione um ou mais públicos
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PERFIL_OPTIONS.map((opt) => {
                const selected = perfis.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => togglePerfil(opt.value)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                      selected
                        ? 'border-brand bg-brand/10 text-brand'
                        : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Frequência
              </label>
              <select
                value={frequencia}
                onChange={(e) => setFrequencia(e.target.value as FrequenciaGrupo)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm bg-white focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              >
                {FREQUENCIA_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StatusGrupo)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm bg-white focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Dia da Semana
              </label>
              <select
                value={diaSemana}
                onChange={(e) => setDiaSemana(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm bg-white focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              >
                {WEEKDAY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Horário
              </label>
              <input
                type="time"
                value={horario}
                onChange={(e) => setHorario(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Bairro / Região (público)
              </label>
              <input
                type="text"
                value={bairro}
                onChange={(e) => setBairro(e.target.value)}
                placeholder="Ex.: Centro"
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Cidade (público)
              </label>
              <input
                type="text"
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                placeholder="Ex.: São Paulo"
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">
              Endereço completo (restrito a membros e liderança)
            </label>
            <input
              type="text"
              value={endereco}
              onChange={(e) => setEndereco(e.target.value)}
              placeholder="Rua, número e complemento do anfitrião"
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">
              Descrição (opcional)
            </label>
            <textarea
              rows={2}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Breve descrição do perfil e propósito do grupo..."
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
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
              type="submit"
              disabled={saving}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:opacity-95 disabled:opacity-60"
            >
              {saving ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Criar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
