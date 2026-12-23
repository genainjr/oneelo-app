'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  MessageCircle,
  Minus,
  Sparkles,
} from 'lucide-react';
import {
  PLAN_CATALOG,
  PLAN_COMPARISON_SECTIONS,
  buildCommercialWhatsappUrl,
  buildSignupUrl,
} from '@/lib/plans-catalog';
import { cn } from '@/lib/utils';
import type { BillingCycle, Plano, PlatformContact } from '@/types';

export function LandingPricing({ contact }: { contact: PlatformContact }) {
  const [cycle, setCycle] = useState<BillingCycle>('ANUAL');
  const [comparisonOpen, setComparisonOpen] = useState(false);

  function handleSelectCommercialFallback(plano: Plano) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('oneelo:select-plan', {
          detail: { plano, ciclo: cycle },
        }),
      );
      const target = document.getElementById('contato');
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  return (
    <section id="pricing" className="scroll-mt-20 bg-white py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
            Preços Abertos e Transparentes
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Comece grátis e evolua no ritmo da sua igreja
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Sem reuniões obrigatórias para descobrir o preço, sem taxa de implantação e sem
            fidelidade no plano mensal.
          </p>

          {/* Toggle Mensal x Anual */}
          <div className="mt-7 inline-flex items-center rounded-2xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setCycle('MENSAL')}
              className={cn(
                'rounded-xl px-4 py-2 text-sm font-semibold transition',
                cycle === 'MENSAL'
                  ? 'bg-white text-[#0f2f73] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              Mensal (sem fidelidade)
            </button>
            <button
              type="button"
              onClick={() => setCycle('ANUAL')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition',
                cycle === 'ANUAL'
                  ? 'bg-[#0f2f73] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              <span>Anual</span>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[11px] font-bold',
                  cycle === 'ANUAL'
                    ? 'bg-sky-400/25 text-sky-100'
                    : 'bg-blue-100 text-blue-700',
                )}
              >
                ~17% off
              </span>
            </button>
          </div>
        </div>

        {/* Cards dos 3 Planos */}
        <div className="mt-10 grid gap-6 lg:grid-cols-3 lg:items-stretch">
          {PLAN_CATALOG.map((plan) => {
            const isHighlighted = Boolean(plan.highlighted);
            const displayPrice =
              cycle === 'ANUAL' ? plan.annualMonthlyPrice : plan.monthlyPrice;
            const whatsappUrl =
              plan.activationType === 'COMMERCIAL'
                ? buildCommercialWhatsappUrl({
                    whatsapp: contact.commercialWhatsapp,
                    template: contact.whatsappGreetingTemplate,
                    plano: plan.id,
                    ciclo: cycle,
                    igreja: 'minha igreja',
                  })
                : null;

            return (
              <div
                key={plan.id}
                className={cn(
                  'relative flex flex-col justify-between rounded-3xl border p-6 sm:p-8 transition',
                  isHighlighted
                    ? 'border-[#0f2f73] bg-gradient-to-b from-[#0f2f73] to-blue-900 text-white shadow-2xl shadow-blue-950/20 lg:-translate-y-2'
                    : 'border-slate-200 bg-white text-slate-900 shadow-xs hover:border-blue-200',
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={cn(
                        'text-xl font-extrabold',
                        isHighlighted ? 'text-white' : 'text-slate-950',
                      )}
                    >
                      {plan.name}
                    </h3>
                    {plan.badge && (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold',
                          isHighlighted
                            ? 'bg-sky-400/20 text-sky-200 ring-1 ring-sky-300/40'
                            : 'bg-blue-50 text-[#0f2f73]',
                        )}
                      >
                        {isHighlighted && <Sparkles className="h-3 w-3" />}
                        {plan.badge}
                      </span>
                    )}
                  </div>

                  <p
                    className={cn(
                      'mt-2 text-sm leading-relaxed',
                      isHighlighted ? 'text-blue-100' : 'text-slate-600',
                    )}
                  >
                    {plan.tagline}
                  </p>

                  {/* Preço */}
                  <div className="mt-6 flex items-baseline gap-1.5">
                    <span
                      className={cn(
                        'text-4xl font-extrabold tracking-tight',
                        isHighlighted ? 'text-white' : 'text-slate-950',
                      )}
                    >
                      R$ {displayPrice}
                    </span>
                    <span
                      className={cn(
                        'text-sm font-medium',
                        isHighlighted ? 'text-blue-200' : 'text-slate-500',
                      )}
                    >
                      /mês
                    </span>
                  </div>

                  <p
                    className={cn(
                      'mt-1.5 min-h-[20px] text-xs font-medium',
                      isHighlighted ? 'text-sky-200' : 'text-blue-700',
                    )}
                  >
                    {plan.id === 'GRATUITO'
                      ? 'Grátis para sempre · Sem cartão de crédito'
                      : cycle === 'ANUAL'
                        ? `Cobrado R$ ${plan.annualTotalPrice.toLocaleString('pt-BR')}/ano · ${plan.annualDiscountLabel}`
                        : 'Sem fidelidade · Cancele ou mude quando quiser'}
                  </p>

                  {/* Resumo de limites */}
                  <div
                    className={cn(
                      'mt-5 grid grid-cols-2 gap-2 rounded-2xl p-3 text-xs',
                      isHighlighted
                        ? 'bg-white/10 text-blue-50'
                        : 'bg-slate-50 text-slate-700',
                    )}
                  >
                    <span className="font-semibold">{plan.limitsSummary.activeMembers}</span>
                    <span className="font-semibold">{plan.limitsSummary.managers}</span>
                    <span>{plan.limitsSummary.ministries}</span>
                    <span>{plan.limitsSummary.visitors}</span>
                  </div>

                  {/* Destaques */}
                  <ul className="mt-6 space-y-3">
                    {plan.highlights.map((item) => (
                      <li
                        key={item.text}
                        className={cn(
                          'flex items-start gap-2.5 text-sm',
                          isHighlighted ? 'text-blue-50' : 'text-slate-700',
                        )}
                      >
                        <Check
                          className={cn(
                            'mt-0.5 h-4 w-4 shrink-0',
                            isHighlighted ? 'text-sky-300' : 'text-blue-600',
                          )}
                        />
                        <span>
                          {item.text}{' '}
                          {item.comingSoon && (
                            <span
                              className={cn(
                                'ml-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold align-middle',
                                isHighlighted
                                  ? 'bg-amber-400/20 text-amber-200'
                                  : 'bg-amber-100 text-amber-800',
                              )}
                            >
                              <Clock className="h-2.5 w-2.5" />
                              Em breve
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* CTA */}
                <div className="mt-8 space-y-2.5">
                  <Link
                    href={buildSignupUrl(plan.id, cycle)}
                    className={cn(
                      'inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold shadow-sm transition',
                      isHighlighted
                        ? 'bg-white text-[#0f2f73] hover:bg-sky-50'
                        : 'bg-[#0f2f73] text-white hover:bg-blue-700',
                    )}
                  >
                    {plan.ctaLabel}
                    <ArrowRight className="h-4 w-4" />
                  </Link>

                  {plan.activationType === 'COMMERCIAL' && (
                    whatsappUrl ? (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          'inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-semibold transition',
                          isHighlighted
                            ? 'text-blue-100 hover:text-white'
                            : 'text-slate-500 hover:text-[#0f2f73]',
                        )}
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Falar com consultor no WhatsApp
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSelectCommercialFallback(plan.id)}
                        className={cn(
                          'inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-semibold transition',
                          isHighlighted
                            ? 'text-blue-100 hover:text-white'
                            : 'text-slate-500 hover:text-[#0f2f73]',
                        )}
                      >
                        Falar com consultor
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Botão Matriz Comparativa Expansível */}
        <div className="mt-12 text-center">
          <button
            type="button"
            onClick={() => setComparisonOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-[#0f2f73] shadow-2xs transition hover:border-blue-400 hover:bg-blue-50/50"
          >
            <span>
              {comparisonOpen
                ? 'Ocultar tabela comparativa completa'
                : 'Comparar todos os recursos dos planos'}
            </span>
            {comparisonOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>

        {comparisonOpen && (
          <div className="mt-8 overflow-x-auto rounded-3xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-[640px] w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="px-5 py-4 font-bold text-slate-900">Recurso</th>
                  <th className="px-4 py-4 text-center font-bold text-slate-700">
                    Gratuito
                  </th>
                  <th className="px-4 py-4 text-center font-bold text-blue-700">
                    Essencial
                  </th>
                  <th className="px-4 py-4 text-center font-bold text-[#0f2f73]">
                    Profissional
                  </th>
                </tr>
              </thead>
              <tbody>
                {PLAN_COMPARISON_SECTIONS.map((section) => (
                  <SectionRows key={section.category} section={section} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function SectionRows({
  section,
}: {
  section: (typeof PLAN_COMPARISON_SECTIONS)[number];
}) {
  return (
    <>
      <tr className="border-y border-slate-200 bg-blue-50/50">
        <td
          colSpan={4}
          className="px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#0f2f73]"
        >
          {section.category}
        </td>
      </tr>
      {section.rows.map((row) => (
        <tr key={row.feature} className="border-b border-slate-100 last:border-b-0">
          <td className="px-5 py-3.5 font-medium text-slate-800">
            <span>{row.feature}</span>
            {row.comingSoon && (
              <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                <Clock className="h-2.5 w-2.5" />
                Em breve
              </span>
            )}
          </td>
          {(['GRATUITO', 'BASICO', 'PROFISSIONAL'] as const).map((planKey) => {
            const cell = row.values[planKey];
            return (
              <td key={planKey} className="px-4 py-3.5 text-center text-xs">
                {!cell.included ? (
                  <span className="inline-flex items-center justify-center text-slate-300">
                    <Minus className="h-4 w-4" aria-label="Não incluso" />
                  </span>
                ) : cell.comingSoon ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 ring-1 ring-amber-200">
                    {cell.label}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                    <Check className="h-3.5 w-3.5 text-blue-600" />
                    {cell.label}
                  </span>
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
