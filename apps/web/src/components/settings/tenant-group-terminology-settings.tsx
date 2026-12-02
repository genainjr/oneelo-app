'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Lock, Users2 } from 'lucide-react';
import { useAuthUser } from '@/contexts/auth-user-context';
import { updateGroupTerminology } from '@/hooks/use-grupos';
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
];

export function TenantGroupTerminologySettings() {
  const { user, refreshUser } = useAuthUser();
  const isEnabledByPlan = user?.tenant?.planCapabilities?.gruposCrescimento !== false;
  const currentTerminology: GroupTerminology =
    user?.tenant?.groupTerminology ?? 'GRUPOS_CRESCIMENTO';

  const [optimisticSelected, setOptimisticSelected] =
    useState<GroupTerminology | null>(null);
  const selected = optimisticSelected ?? currentTerminology;
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  async function handleSave(nextValue: GroupTerminology) {
    if (!isEnabledByPlan || saving || nextValue === currentTerminology) return;
    setOptimisticSelected(nextValue);
    setSaving(true);
    setFeedback(null);

    try {
      await updateGroupTerminology(nextValue);
      await refreshUser();
      setOptimisticSelected(null);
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

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {TERMINOLOGY_OPTIONS.map((option) => {
          const active = selected === option.value;
          return (
            <button
              key={option.value}
              type="button"
              disabled={!isEnabledByPlan || saving}
              onClick={() => void handleSave(option.value)}
              className={`flex flex-col items-start rounded-xl border p-4 text-left transition ${
                active
                  ? 'border-brand bg-brand/5 ring-2 ring-brand/20'
                  : 'border-gray-200 bg-white hover:border-gray-300'
              } ${!isEnabledByPlan ? 'cursor-not-allowed opacity-60' : ''}`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-sm font-semibold text-gray-900">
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
