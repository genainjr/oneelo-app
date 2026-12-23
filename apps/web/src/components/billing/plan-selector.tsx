'use client';

import { useState } from 'react';
import { Check, CreditCard, Info, Loader2, Sparkles } from 'lucide-react';
import { PLAN_CATALOG, getPlanLabel } from '@/lib/plans-catalog';
import { formatBillingDate, formatCurrencyBrl } from '@/lib/billing';
import type { BillingCycle, Plano, SubscriptionSummary } from '@/types';

interface PlanSelectorProps {
  summary: SubscriptionSummary;
  selectedCycle: BillingCycle;
  onCycleChange: (cycle: BillingCycle) => void;
  onSelectPlan: (plano: Plano, cycle: BillingCycle, installmentCount: number) => void;
  loadingPlan?: Plano | null;
}

type AnnualPaymentMethod = 'PIX_BOLETO' | 'CREDIT_CARD';
const INSTALLMENT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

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
  const [annualMethod, setAnnualMethod] =
    useState<AnnualPaymentMethod>('PIX_BOLETO');
  const [cardInstallments, setCardInstallments] = useState<number>(12);

  const paidPlans = PLAN_CATALOG.filter((p) => p.id !== 'GRATUITO');
  const currentSub = summary.subscription;
  const hasActivePaidSub =
    currentSub &&
    currentSub.status !== 'ENDED' &&
    currentSub.status !== 'CANCELED';

  const effectiveInstallmentCount =
    selectedCycle === 'ANUAL' && annualMethod === 'CREDIT_CARD'
      ? cardInstallments
      : 1;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-gray-900">
            Planos disponíveis
          </h3>
          <p className="text-xs text-gray-500">
            PIX, Boleto Bancário ou Cartão de Crédito. Sem fidelidade obrigatória no plano mensal.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-gray-200 bg-gray-100 p-1">
          <button
            type="button"
            onClick={() => onCycleChange('MENSAL')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              selectedCycle === 'MENSAL'
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Mensal
          </button>
          <button
            type="button"
            onClick={() => onCycleChange('ANUAL')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              selectedCycle === 'ANUAL'
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Anual <span className="ml-1 font-bold text-emerald-600">-17%</span>
          </button>
        </div>
      </div>

      {selectedCycle === 'ANUAL' && (
        <div className="mb-5 rounded-xl border border-gray-200 bg-gray-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-gray-800">
              <CreditCard className="h-4 w-4 text-brand" />
              <span>Forma de pagamento no plano anual:</span>
            </div>
            <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setAnnualMethod('PIX_BOLETO')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  annualMethod === 'PIX_BOLETO'
                    ? 'bg-brand text-brand-foreground shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                PIX / Boleto (à vista)
              </button>
              <button
                type="button"
                onClick={() => setAnnualMethod('CREDIT_CARD')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  annualMethod === 'CREDIT_CARD'
                    ? 'bg-brand text-brand-foreground shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Cartão de Crédito (até 12x)
              </button>
            </div>
          </div>

          {annualMethod === 'CREDIT_CARD' && (
            <div className="mt-3 space-y-2 border-t border-gray-200 pt-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label
                  htmlFor="annual-installments-select"
                  className="font-medium text-gray-700"
                >
                  Parcelamento no cartão:
                </label>
                <select
                  id="annual-installments-select"
                  value={cardInstallments}
                  onChange={(e) => setCardInstallments(Number(e.target.value))}
                  className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-900 focus:border-brand focus:outline-none"
                >
                  {INSTALLMENT_OPTIONS.map((count) => (
                    <option key={count} value={count}>
                      {count === 1
                        ? '1x (à vista — renovação anual)'
                        : `${count}x sem juros`}
                    </option>
                  ))}
                </select>
              </div>

              {cardInstallments > 1 && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>
                    <strong>Sem renovação automática:</strong> a cobrança parcelada no cartão em {cardInstallments}x não renova automaticamente ao final dos 12 meses.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {paidPlans.map((plan) => {
          const isCurrent =
            hasActivePaidSub &&
            currentSub?.plano === plan.id &&
            currentSub?.billingCycle === selectedCycle &&
            (currentSub?.status !== 'PENDING_PAYMENT' ||
              (currentSub?.installmentCount ?? 1) === effectiveInstallmentCount);
          const isAlreadyScheduled =
            hasActivePaidSub &&
            currentSub?.scheduledPlano === plan.id &&
            currentSub?.scheduledCycle === selectedCycle;
          const isPlanUpgrade =
            hasActivePaidSub &&
            PLAN_ORDER[plan.id] > PLAN_ORDER[currentSub!.plano];
          const isPlanDowngrade =
            hasActivePaidSub &&
            PLAN_ORDER[plan.id] < PLAN_ORDER[currentSub!.plano];
          const isAnnualSwitchSamePlan =
            hasActivePaidSub &&
            plan.id === currentSub!.plano &&
            currentSub!.billingCycle === 'MENSAL' &&
            selectedCycle === 'ANUAL';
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
          } else if (isAlreadyScheduled) {
            actionLabel = `Agendado para ${formatBillingDate(currentSub?.currentPeriodEnd)}`;
          } else if (currentSub?.status === 'PENDING_PAYMENT') {
            actionLabel = `Trocar para ${getPlanLabel(plan.id)}`;
          } else if (hasActivePaidSub) {
            if (isPlanUpgrade) {
              actionLabel = 'Fazer upgrade (cobrar diferença)';
            } else if (isAnnualSwitchSamePlan) {
              actionLabel = 'Mudar para ciclo anual (cobrar diferença)';
            } else if (isPlanDowngrade) {
              actionLabel = `Fazer downgrade para ${getPlanLabel(plan.id)}`;
            } else {
              actionLabel = 'Mudar para ciclo mensal (próxima renovação)';
            }
          }

          return (
            <div
              key={plan.id}
              className={`flex flex-col justify-between rounded-xl border p-5 transition ${
                plan.highlighted
                  ? 'border-blue-300 bg-blue-50/40 ring-1 ring-blue-200'
                  : 'border-gray-200 bg-white'
              }`}
            >
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h4 className="text-base font-bold text-gray-900">
                    {plan.name}
                  </h4>
                  {plan.highlighted && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      <Sparkles className="h-3 w-3" />
                      Mais escolhido
                    </span>
                  )}
                </div>

                <div className="mb-3">
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-extrabold tabular-nums text-gray-900">
                      {formatCurrencyBrl(monthlyEq)}
                    </span>
                    <span className="text-xs text-gray-500">/mês</span>
                  </div>
                  {selectedCycle === 'ANUAL' && (
                    <p className="mt-0.5 text-[11px] font-medium text-emerald-700">
                      {effectiveInstallmentCount > 1
                        ? `${effectiveInstallmentCount}x de ${formatCurrencyBrl(totalCycle / effectiveInstallmentCount)} sem juros no cartão (total ${formatCurrencyBrl(totalCycle)})`
                        : `Cobrança anual de ${formatCurrencyBrl(totalCycle)} (${plan.annualDiscountLabel})`}
                    </p>
                  )}
                </div>

                <p className="mb-3 text-xs text-gray-600">{plan.tagline}</p>

                <ul className="mb-5 space-y-2 text-xs text-gray-700">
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
                disabled={
                  isCurrent ||
                  isAlreadyScheduled ||
                  isLoading ||
                  !summary.onlineEnabled
                }
                onClick={() =>
                  onSelectPlan(plan.id, selectedCycle, effectiveInstallmentCount)
                }
                className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition ${
                  isCurrent || isAlreadyScheduled
                    ? 'cursor-default border border-gray-200 bg-gray-100 text-gray-500'
                    : plan.highlighted
                      ? 'bg-brand text-brand-foreground shadow-sm hover:opacity-90 disabled:opacity-50'
                      : 'border border-gray-300 bg-white text-gray-900 hover:bg-gray-50 disabled:opacity-50'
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
