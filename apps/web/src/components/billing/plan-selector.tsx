'use client';

import { Check, Loader2, Sparkles } from 'lucide-react';
import { PLAN_CATALOG, getPlanLabel } from '@/lib/plans-catalog';
import { formatCurrencyBrl } from '@/lib/billing';
import type { BillingCycle, Plano, SubscriptionSummary } from '@/types';

interface PlanSelectorProps {
  summary: SubscriptionSummary;
  selectedCycle: BillingCycle;
  onCycleChange: (cycle: BillingCycle) => void;
  onSelectPlan: (plano: Plano, cycle: BillingCycle) => void;
  loadingPlan?: Plano | null;
}

const PLAN_ORDER: Record<Plano, number> = {
  GRATUITO: 0,
  BASICO: 1,
  PROFISSIONAL: 2,
};

export function PlanSelector({
  summary,
  selectedCycle,
  onCycleChange,
  onSelectPlan,
  loadingPlan = null,
}: PlanSelectorProps) {
  const paidPlans = PLAN_CATALOG.filter((p) => p.id !== 'GRATUITO');
  const currentSub = summary.subscription;
  const hasActivePaidSub =
    currentSub &&
    currentSub.status !== 'ENDED' &&
    currentSub.status !== 'CANCELED';

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            Planos disponíveis
          </h3>
          <p className="text-xs text-muted-foreground">
            PIX, Boleto Bancário ou Cartão de Crédito. Sem fidelidade obrigatória no plano mensal.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-border bg-muted/50 p-1">
          <button
            type="button"
            onClick={() => onCycleChange('MENSAL')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              selectedCycle === 'MENSAL'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Mensal
          </button>
          <button
            type="button"
            onClick={() => onCycleChange('ANUAL')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              selectedCycle === 'ANUAL'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Anual <span className="ml-1 text-emerald-600">-17%</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {paidPlans.map((plan) => {
          const isCurrent =
            hasActivePaidSub &&
            currentSub?.plano === plan.id &&
            currentSub?.billingCycle === selectedCycle;
          const isUpgrade =
            hasActivePaidSub &&
            PLAN_ORDER[plan.id] > PLAN_ORDER[currentSub!.plano];
          const monthlyEq =
            selectedCycle === 'ANUAL'
              ? plan.annualMonthlyPrice
              : plan.monthlyPrice;
          const totalCycle =
            selectedCycle === 'ANUAL'
              ? plan.annualTotalPrice
              : plan.monthlyPrice;
          const isLoading = loadingPlan === plan.id;

          let actionLabel = `Contratar ${getPlanLabel(plan.id)}`;
          if (isCurrent) {
            actionLabel = 'Plano e ciclo atuais';
          } else if (hasActivePaidSub) {
            actionLabel = isUpgrade
              ? `Fazer upgrade (pró-rata)`
              : `Agendar troca para ${getPlanLabel(plan.id)}`;
          }

          return (
            <div
              key={plan.id}
              className={`flex flex-col justify-between rounded-xl border p-4 ${
                plan.highlighted
                  ? 'border-primary/50 bg-primary/[0.02]'
                  : 'border-border'
              }`}
            >
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h4 className="text-base font-bold text-foreground">
                    {plan.name}
                  </h4>
                  {plan.highlighted && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                      <Sparkles className="h-3 w-3" />
                      Mais escolhido
                    </span>
                  )}
                </div>

                <div className="mb-3">
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-foreground">
                      {formatCurrencyBrl(monthlyEq)}
                    </span>
                    <span className="text-xs text-muted-foreground">/mês</span>
                  </div>
                  {selectedCycle === 'ANUAL' && (
                    <p className="text-[11px] text-emerald-700">
                      Cobrança anual de {formatCurrencyBrl(totalCycle)} ({plan.annualDiscountLabel})
                    </p>
                  )}
                </div>

                <p className="mb-3 text-xs text-muted-foreground">
                  {plan.tagline}
                </p>

                <ul className="mb-4 space-y-1.5 text-xs text-foreground">
                  {plan.highlights.slice(0, 5).map((h) => (
                    <li key={h.text} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{h.text}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={isCurrent || isLoading || !summary.onlineEnabled}
                onClick={() => onSelectPlan(plan.id, selectedCycle)}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition ${
                  isCurrent
                    ? 'cursor-default border border-border bg-muted text-muted-foreground'
                    : plan.highlighted
                      ? 'bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50'
                      : 'border border-primary/40 bg-primary/10 text-primary hover:bg-primary/15 disabled:opacity-50'
                }`}
              >
                {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {summary.onlineEnabled
                  ? actionLabel
                  : 'Contratação online desabilitada'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
