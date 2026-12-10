'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Crown,
  ExternalLink,
  Loader2,
  Lock,
  MessageCircle,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { api, HttpError } from '@/lib/api';
import { useAuthUser } from '@/contexts/auth-user-context';
import {
  PLAN_CATALOG,
  PLAN_FEATURE_GATE_COPY,
  PLAN_LIMIT_GATE_COPY,
  buildCommercialWhatsappUrl,
  getNextUpgradePlan,
  getPlanLabel,
} from '@/lib/plans-catalog';
import { cn } from '@/lib/utils';
import type {
  BillingCycle,
  PlanFeatureKey,
  PlanLimitKey,
  Plano,
  PlatformContact,
} from '@/types';

export interface PlanUpgradeGateProps {
  variant?: 'page' | 'card' | 'modal';
  open?: boolean;
  onClose?: () => void;
  feature?: PlanFeatureKey;
  limit?: PlanLimitKey;
  requiredPlan?: Plano;
  currentPlan?: Plano | null;
  tenantName?: string | null;
  title?: string;
  description?: string;
  currentCount?: number;
  maxCount?: number;
  className?: string;
}

export function PlanUpgradeGate({
  variant = 'page',
  open = true,
  onClose,
  feature,
  limit,
  requiredPlan,
  currentPlan = 'GRATUITO',
  tenantName,
  title,
  description,
  currentCount,
  maxCount,
  className,
}: PlanUpgradeGateProps) {
  const copy = feature
    ? PLAN_FEATURE_GATE_COPY[feature]
    : limit
      ? PLAN_LIMIT_GATE_COPY[limit]
      : null;

  const targetPlan: Plano =
    requiredPlan ??
    (limit ? getNextUpgradePlan(currentPlan) : copy?.requiredPlan ?? 'BASICO');

  const [cycle, setCycle] = useState<BillingCycle>('ANUAL');
  const { user } = useAuthUser();
  const canOnlineCheckout =
    user?.role === 'ADMIN' && Boolean(user?.tenant?.billing?.onlineEnabled);
  const [contact, setContact] = useState<PlatformContact | null>(null);
  const [loadingContact, setLoadingContact] = useState(true);
  const [showLeadForm, setShowLeadForm] = useState(false);

  const [selectedPlan, setSelectedPlan] = useState<Plano>(
    targetPlan === 'GRATUITO' ? 'BASICO' : targetPlan,
  );
  const [telefone, setTelefone] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (variant === 'modal' && !open) return;
    let active = true;
    api
      .get<PlatformContact>('/api/public/platform-contact')
      .then((res) => {
        if (active) setContact(res);
      })
      .catch(() => {
        if (active) {
          setContact({
            commercialWhatsapp: null,
            commercialEmail: null,
            whatsappGreetingTemplate: '',
          });
        }
      })
      .finally(() => {
        if (active) setLoadingContact(false);
      });

    return () => {
      active = false;
    };
  }, [variant, open]);

  if (variant === 'modal' && !open) {
    return null;
  }

  const displayTitle = title ?? copy?.title ?? 'Recurso disponível em um plano superior';
  const displayDescription =
    description ??
    copy?.description ??
    `Faça upgrade para o plano ${getPlanLabel(targetPlan)} para desbloquear este recurso para sua igreja.`;

  const whatsappUrl = buildCommercialWhatsappUrl({
    whatsapp: contact?.commercialWhatsapp,
    template: contact?.whatsappGreetingTemplate,
    plano: selectedPlan,
    ciclo: cycle,
    igreja: tenantName,
  });

  const shouldShowInlineForm = !loadingContact && (!whatsappUrl || showLeadForm);

  async function handleSubmitLead(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await api.post('/api/leads/upgrade', {
        planoInteresse: selectedPlan,
        ciclo: cycle,
        telefone: telefone.trim() || undefined,
        mensagem:
          mensagem.trim() ||
          `Interesse em upgrade para o plano ${getPlanLabel(selectedPlan)} (${cycle === 'ANUAL' ? 'Anual' : 'Mensal'}) — ${displayTitle}.`,
      });
      setSubmitted(true);
    } catch (err) {
      if (err instanceof HttpError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Não foi possível enviar sua solicitação. Tente novamente.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const cardBody = (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm',
        variant === 'page' && 'mx-auto my-6 max-w-3xl',
        variant === 'modal' && 'w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl',
        className,
      )}
    >
      {/* Top gradient banner */}
      <div className="relative bg-gradient-to-br from-[#0f2f73] via-blue-700 to-blue-600 px-6 py-6 text-white sm:px-8">
        {variant === 'modal' && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="absolute right-4 top-4 rounded-lg p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-100">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm">
            <Crown className="h-3.5 w-3.5 text-amber-300" />
            Disponível no plano {getPlanLabel(targetPlan)}
          </span>
          {currentPlan && (
            <span className="rounded-full bg-slate-950/25 px-2.5 py-1 text-blue-100">
              Seu plano atual: {getPlanLabel(currentPlan)}
            </span>
          )}
        </div>

        <h2 className="mt-3 text-xl font-bold tracking-tight sm:text-2xl">
          {displayTitle}
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-blue-100/95">
          {displayDescription}
        </p>

        {typeof currentCount === 'number' && typeof maxCount === 'number' && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-medium text-white">
            <Lock className="h-4 w-4 text-amber-300" />
            <span>
              Uso atual: <strong>{currentCount}</strong> de <strong>{maxCount}</strong> permitidos no plano{' '}
              {getPlanLabel(currentPlan)}.
            </span>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="space-y-6 p-6 sm:p-8">
        {copy && copy.highlights.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              O que você libera ao fazer upgrade
            </p>
            <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {copy.highlights.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-sm text-slate-700"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-blue-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Plan & cycle selector */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600" />
              <span className="text-sm font-semibold text-slate-900">
                Escolha o plano desejado
              </span>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setCycle('MENSAL')}
                className={cn(
                  'rounded-md px-3 py-1 transition',
                  cycle === 'MENSAL'
                    ? 'bg-[#0f2f73] text-white'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                Mensal
              </button>
              <button
                type="button"
                onClick={() => setCycle('ANUAL')}
                className={cn(
                  'rounded-md px-3 py-1 transition',
                  cycle === 'ANUAL'
                    ? 'bg-[#0f2f73] text-white'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                Anual (~17% off)
              </button>
            </div>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {PLAN_CATALOG.filter((p) => p.id !== 'GRATUITO').map((plan) => {
              const isSelected = selectedPlan === plan.id;
              const isDisabledByRequirement =
                targetPlan === 'PROFISSIONAL' && plan.id === 'BASICO';
              const displayPrice =
                cycle === 'ANUAL' ? plan.annualMonthlyPrice : plan.monthlyPrice;

              return (
                <button
                  key={plan.id}
                  type="button"
                  disabled={isDisabledByRequirement}
                  onClick={() => setSelectedPlan(plan.id)}
                  className={cn(
                    'flex flex-col items-start rounded-xl border p-3.5 text-left transition',
                    isSelected
                      ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white hover:border-slate-300',
                    isDisabledByRequirement && 'cursor-not-allowed opacity-50',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {plan.name}
                    </span>
                    {plan.highlighted && (
                      <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                        Mais escolhido
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-lg font-extrabold text-slate-900">
                      R$ {displayPrice}
                    </span>
                    <span className="text-xs text-slate-500">/mês</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {plan.limitsSummary.activeMembers} · {plan.limitsSummary.managers}
                  </p>
                </button>
              );
            })}
          </div>

          <p className="mt-2.5 text-xs text-slate-500">
            Zero fidelidade no plano mensal · Dados e membros preservados na mudança de plano.
          </p>
        </div>

        {/* Action area */}
        {loadingContact ? (
          <div className="flex items-center justify-center py-4 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Carregando canais comerciais...
          </div>
        ) : submitted ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-600" />
              <div>
                <p className="font-semibold">
                  Solicitação de upgrade enviada com sucesso!
                </p>
                <p className="mt-1 text-emerald-800">
                  Nossa equipe comercial da One Elo recebeu o pedido para o plano{' '}
                  <strong>{getPlanLabel(selectedPlan)}</strong> e entrará em contato em breve.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {canOnlineCheckout && (
              <Link
                href={`/configuracoes/assinatura?plano=${selectedPlan}&ciclo=${cycle}`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
              >
                <Crown className="h-4 w-4" />
                Contratar agora ({getPlanLabel(selectedPlan)})
              </Link>
            )}
            {whatsappUrl && (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                >
                  <MessageCircle className="h-4 w-4" />
                  Falar no WhatsApp Comercial
                  <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                </a>
                <button
                  type="button"
                  onClick={() => setShowLeadForm((prev) => !prev)}
                  className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  {showLeadForm ? 'Ocultar formulário' : 'Solicitar contato por aqui'}
                </button>
              </div>
            )}

            {shouldShowInlineForm && (
              <form
                onSubmit={handleSubmitLead}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4"
              >
                <p className="text-sm font-semibold text-slate-800">
                  {whatsappUrl
                    ? 'Prefere deixar seu pedido registrado no painel?'
                    : `Solicite o upgrade para o plano ${getPlanLabel(selectedPlan)}`}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      WhatsApp para retorno (opcional)
                    </label>
                    <input
                      type="text"
                      value={telefone}
                      onChange={(e) => setTelefone(e.target.value)}
                      placeholder="+55 (11) 99999-9999"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Observação (opcional)
                    </label>
                    <input
                      type="text"
                      value={mensagem}
                      onChange={(e) => setMensagem(e.target.value)}
                      placeholder="Ex: Melhor horário para falarmos"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <p className="text-xs font-medium text-red-600">{errorMsg}</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {contact?.commercialEmail ? (
                    <span className="text-xs text-slate-500">
                      Ou escreva para{' '}
                      <a
                        href={`mailto:${contact.commercialEmail}`}
                        className="font-medium text-blue-700 underline"
                      >
                        {contact.commercialEmail}
                      </a>
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500">
                      Ativação rápida sem perda de dados.
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0f2f73] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Solicitar Upgrade ({getPlanLabel(selectedPlan)})
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (variant === 'modal') {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
      >
        {cardBody}
      </div>
    );
  }

  return cardBody;
}

export function PlanRestrictedNotice({
  title = 'Módulo indisponível no plano atual',
  description = 'Este recurso não está habilitado no plano atual da igreja. Caso precise de acesso, fale com o administrador da sua igreja.',
  fallbackHref = '/dashboard',
  fallbackLabel = 'Voltar ao início',
}: {
  title?: string;
  description?: string;
  fallbackHref?: string;
  fallbackLabel?: string;
}) {
  return (
    <div className="mx-auto my-10 max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-600">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
      <Link
        href={fallbackHref}
        className="mt-6 inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
      >
        {fallbackLabel}
      </Link>
    </div>
  );
}
