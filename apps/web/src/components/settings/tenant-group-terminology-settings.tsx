'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Check, Lock, Sparkles, Users2 } from 'lucide-react';
import { useAuthUser } from '@/contexts/auth-user-context';
import { updateGroupTerminology } from '@/hooks/use-grupos';
import {
  GROUP_TERMINOLOGY_CUSTOM_MAX_LENGTH,
  GROUP_TERMINOLOGY_CUSTOM_MIN_LENGTH,
  getGroupTerminologyLabels,
  sanitizeCustomGroupTerminology,
} from '@/lib/group-terminology';
import { isPlanRestrictionError } from '@/lib/plans-catalog';
import type { GroupTerminology } from '@/types';

const TERMINOLOGY_OPTIONS: Array<{
  value: GroupTerminology;
  title: string;
  description: string;
}> = [
  {
    value: 'GRUPOS_CRESCIMENTO',
    title: 'Grupos de Crescimento',
    description: 'Nome padrão adotado no menu lateral, títulos e painel pastoral.',
  },
  {
    value: 'PEQUENOS_GRUPOS',
    title: 'Pequenos Grupos',
    description: 'Ideal para igrejas que utilizam o modelo de PGs nos lares.',
  },
  {
    value: 'CELULAS',
    title: 'Células',
    description: 'Adapta todo o módulo para a nomenclatura de Células.',
  },
  {
    value: 'PERSONALIZADO',
    title: 'Personalizado',
    description: 'Defina o termo oficial da sua igreja (ex.: GCeM, Tribo, Rede).',
  },
];

export function TenantGroupTerminologySettings() {
  const { user, refreshUser } = useAuthUser();
  const isEnabledByPlan = user?.tenant?.planCapabilities?.gruposCrescimento !== false;
  const currentTerminology: GroupTerminology =
    user?.tenant?.groupTerminology ?? 'GRUPOS_CRESCIMENTO';
  const currentCustom = user?.tenant?.groupTerminologyCustom ?? '';

  const [optimisticSelected, setOptimisticSelected] =
    useState<GroupTerminology | null>(null);
  const [customDraft, setCustomDraft] = useState<string | null>(null);
  const selected = optimisticSelected ?? currentTerminology;
  const customInput = customDraft ?? currentCustom;

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  async function persistTerminology(
    nextValue: GroupTerminology,
    nextCustom?: string | null,
  ) {
    setSaving(true);
    setFeedback(null);

    try {
      await updateGroupTerminology(nextValue, nextCustom);
      await refreshUser();
      setOptimisticSelected(null);
      if (nextValue !== 'PERSONALIZADO') {
        setCustomDraft(null);
      }
      setFeedback({
        type: 'success',
        message: 'Nomenclatura de grupos atualizada com sucesso.',
      });
    } catch (err) {
      setOptimisticSelected(null);
      setFeedback({
        type: 'error',
        message: isPlanRestrictionError(err)
          ? 'Recurso disponível a partir do plano Básico.'
          : err instanceof Error
            ? err.message
            : 'Não foi possível salvar a nomenclatura.',
      });
    } finally {
      setSaving(false);
    }
  }

  function handleSelectOption(nextValue: GroupTerminology) {
    if (!isEnabledByPlan || saving) return;
    setFeedback(null);

    if (nextValue === 'PERSONALIZADO') {
      setOptimisticSelected('PERSONALIZADO');
      return;
    }

    if (nextValue === currentTerminology && !optimisticSelected) return;
    setOptimisticSelected(nextValue);
    void persistTerminology(nextValue);
  }

  function handleSaveCustom(e: FormEvent) {
    e.preventDefault();
    if (!isEnabledByPlan || saving) return;

    const sanitized = sanitizeCustomGroupTerminology(customInput);
    if (!sanitized || sanitized.length < GROUP_TERMINOLOGY_CUSTOM_MIN_LENGTH) {
      setFeedback({
        type: 'error',
        message: `Informe um nome personalizado com ${GROUP_TERMINOLOGY_CUSTOM_MIN_LENGTH} a ${GROUP_TERMINOLOGY_CUSTOM_MAX_LENGTH} caracteres.`,
      });
      return;
    }

    setCustomDraft(sanitized);
    void persistTerminology('PERSONALIZADO', sanitized);
  }

  const sanitizedPreview = sanitizeCustomGroupTerminology(customInput);
  const previewLabels =
    sanitizedPreview && sanitizedPreview.length >= GROUP_TERMINOLOGY_CUSTOM_MIN_LENGTH
      ? getGroupTerminologyLabels('PERSONALIZADO', 'pt-BR', sanitizedPreview)
      : null;

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand/10 text-brand">
            <Users2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-gray-900">
              Nomenclatura de Grupos / Células
            </h3>
            <p className="text-sm text-gray-500">
              Escolha como a sua igreja chama os encontros semanais nos lares. A mudança reflete imediatamente no menu, cabeçalhos e relatórios.
            </p>
          </div>
        </div>
        {!isEnabledByPlan && (
          <Link
            href="/grupos"
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 transition"
          >
            <Lock className="h-3.5 w-3.5" />
            Disponível no plano Básico
          </Link>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        {TERMINOLOGY_OPTIONS.map((option) => {
          const active = selected === option.value;
          return (
            <button
              key={option.value}
              type="button"
              disabled={!isEnabledByPlan || saving}
              onClick={() => handleSelectOption(option.value)}
              className={`flex flex-col items-start rounded-xl border p-4 text-left transition ${
                active
                  ? 'border-brand bg-brand/5 ring-2 ring-brand/20'
                  : 'border-gray-200 bg-white hover:border-gray-300'
              } ${!isEnabledByPlan ? 'cursor-not-allowed opacity-60' : ''}`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-900">
                  {option.value === 'PERSONALIZADO' && (
                    <Sparkles className="h-3.5 w-3.5 text-brand" />
                  )}
                  {option.title}
                </span>
                {active && (
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand text-brand-foreground">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs text-gray-500">{option.description}</p>
            </button>
          );
        })}
      </div>

      {selected === 'PERSONALIZADO' && (
        <form
          onSubmit={handleSaveCustom}
          className="mt-4 rounded-xl border border-gray-200 bg-gray-50/70 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="custom-group-terminology-input"
              className="text-xs font-semibold text-gray-700"
            >
              Nome personalizado dos grupos
            </label>
            <span className="text-[11px] text-gray-400">
              {customInput.trim().length}/{GROUP_TERMINOLOGY_CUSTOM_MAX_LENGTH}
            </span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="custom-group-terminology-input"
              type="text"
              value={customInput}
              onChange={(e) => setCustomDraft(e.target.value)}
              maxLength={GROUP_TERMINOLOGY_CUSTOM_MAX_LENGTH}
              disabled={!isEnabledByPlan || saving}
              placeholder="Ex.: GCeM ou Grupo de Relacionamento"
              className="flex-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!isEnabledByPlan || saving}
              className="inline-flex items-center justify-center rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60 transition"
            >
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>

          {previewLabels && (
            <p className="text-xs text-gray-500">
              Prévia: <strong className="text-gray-700">{previewLabels.shortPlural}</strong> ·{' '}
              <span className="text-gray-600">{previewLabels.createCta}</span> ·{' '}
              <span className="text-gray-600">{previewLabels.unassignedLabel}</span>
            </p>
          )}
        </form>
      )}

      {feedback && (
        <div
          role="status"
          className={`mt-4 rounded-lg px-3.5 py-2.5 text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          {feedback.message}
        </div>
      )}
    </section>
  );
}
