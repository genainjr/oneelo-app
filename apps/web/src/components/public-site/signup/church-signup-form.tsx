'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  Info,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { api, HttpError } from '@/lib/api';
import {
  SUBSCRIPTION_CONTRACT_VERSION,
  formatBillingDate,
  formatCurrencyBrl,
  formatDocumentMask,
  getCyclePriceFromCatalog,
  isValidCpfOrCnpj,
  normalizeDocument,
} from '@/lib/billing-utils';
import { PLAN_CATALOG, getPlanLabel } from '@/lib/plans-catalog';
import { saveCachedTenantPwa } from '@/lib/pwa-branding';
import { InternationalPhoneInput } from '@/components/app/international-phone-input';
import { cn } from '@/lib/utils';
import { TurnstileWidget } from './turnstile-widget';
import type { AuthUser, BillingCycle, Plano } from '@/types';

const TERMS_VERSION = '2026-11-30';

interface CheckSlugResponse {
  available: boolean;
  normalizedSlug: string;
  reason?: 'INVALID_FORMAT' | 'RESERVED' | 'TAKEN';
}

interface SignupConfigResponse {
  turnstileRequired: boolean;
  turnstileSiteKey: string | null;
}

interface SignupCheckoutInfo {
  plano: Plano;
  ciclo: BillingCycle;
  subscriptionId: string | null;
  invoiceUrl: string | null;
  graceEndsAt: string;
  error: string | null;
}

interface SignupResponse {
  message: string;
  user: AuthUser;
  checkout?: SignupCheckoutInfo | null;
}

export interface ChurchSignupFormProps {
  initialTurnstileSiteKey?: string;
  initialPlan?: Plano;
  initialCycle?: BillingCycle;
}

function slugifyChurchName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 48);
}

export function ChurchSignupForm({
  initialTurnstileSiteKey,
  initialPlan = 'GRATUITO',
  initialCycle = 'MENSAL',
}: ChurchSignupFormProps = {}) {
  const [selectedPlan, setSelectedPlan] = useState<Plano>(initialPlan);
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>(initialCycle);
  const isPaidPlan = selectedPlan !== 'GRATUITO';

  const [resolvedSiteKey, setResolvedSiteKey] = useState(
    () =>
      initialTurnstileSiteKey?.trim() ||
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
      '',
  );
  const [turnstileRequiredByApi, setTurnstileRequiredByApi] = useState(false);

  const turnstileEnabled = Boolean(resolvedSiteKey);
  const missingSiteKeyWhenRequired =
    turnstileRequiredByApi && !resolvedSiteKey;

  const [hasActiveSession, setHasActiveSession] = useState(false);

  const [nomeIgreja, setNomeIgreja] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [slugStatus, setSlugStatus] = useState<
    'idle' | 'checking' | 'available' | 'unavailable'
  >('idle');
  const [slugReason, setSlugReason] = useState<string | null>(null);

  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [document, setDocument] = useState('');
  const [legalName, setLegalName] = useState('');
  const [legalNameEditedManually, setLegalNameEditedManually] = useState(false);
  const [acceptContract, setAcceptContract] = useState(false);
  const [website, setWebsite] = useState(''); // Honeypot

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [checkoutResult, setCheckoutResult] = useState<
    (SignupCheckoutInfo & { churchName: string }) | null
  >(null);
  const [error, setError] = useState<{
    message: string;
    isConflict?: boolean;
  } | null>(null);

  // Detecta discretamente se já existe sessão ativa no navegador e sincroniza config pública de Turnstile
  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', { credentials: 'include' })
      .then((res) => {
        if (active && res.ok) {
          setHasActiveSession(true);
        }
      })
      .catch(() => undefined);

    api
      .get<SignupConfigResponse>('/api/public/signup/config')
      .then((cfg) => {
        if (!active || !cfg) return;
        setTurnstileRequiredByApi(Boolean(cfg.turnstileRequired));
        if (cfg.turnstileSiteKey?.trim()) {
          setResolvedSiteKey((prev) => prev || cfg.turnstileSiteKey!.trim());
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  // Validação debounced do slug via GET /api/public/signup/check-slug
  useEffect(() => {
    const clean = slugifyChurchName(slug);
    if (!clean) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSlugStatus('checking');
      setSlugReason(null);
      api
        .get<CheckSlugResponse>(
          `/api/public/signup/check-slug?slug=${encodeURIComponent(clean)}`,
        )
        .then((res) => {
          if (cancelled) return;
          if (res.available) {
            setSlugStatus('available');
            setSlugReason(null);
          } else {
            setSlugStatus('unavailable');
            if (res.reason === 'RESERVED') {
              setSlugReason('Este endereço é reservado pela plataforma. Escolha outro.');
            } else if (res.reason === 'TAKEN') {
              setSlugReason('Este endereço já está em uso. Tente outra combinação.');
            } else {
              setSlugReason(
                'Use entre 3 e 48 caracteres (letras minúsculas, números e hífen).',
              );
            }
          }
        })
        .catch(() => {
          if (!cancelled) {
            setSlugStatus('idle');
          }
        });
    }, 400);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [slug]);

  function handleChurchNameChange(value: string) {
    setNomeIgreja(value);
    if (!slugEditedManually) {
      const next = slugifyChurchName(value);
      setSlug(next);
      if (!next) {
        setSlugStatus('idle');
        setSlugReason(null);
      }
    }
    if (!legalNameEditedManually) {
      setLegalName(value);
    }
  }

  function handleSlugChange(value: string) {
    setSlugEditedManually(true);
    const cleaned = value
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .slice(0, 48);
    setSlug(cleaned);
    if (!cleaned) {
      setSlugStatus('idle');
      setSlugReason(null);
    }
  }

  const normalizedSlugPreview = slugifyChurchName(slug);
  const passwordsMismatch =
    confirmarSenha.length > 0 && senha !== confirmarSenha;
  const documentDigits = normalizeDocument(document);
  const documentInvalid =
    isPaidPlan && documentDigits.length > 0 && !isValidCpfOrCnpj(documentDigits);
  const selectedCyclePrice = isPaidPlan
    ? getCyclePriceFromCatalog(selectedPlan, selectedCycle)
    : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (senha.length < 8) {
      setError({ message: 'A senha deve ter pelo menos 8 caracteres.' });
      return;
    }
    if (senha !== confirmarSenha) {
      setError({ message: 'As senhas informadas não coincidem.' });
      return;
    }
    if (isPaidPlan) {
      if (!isValidCpfOrCnpj(documentDigits)) {
        setError({
          message: 'Informe um CPF ou CNPJ válido para faturamento no Asaas.',
        });
        return;
      }
      if (legalName.trim().length < 2) {
        setError({
          message: 'Informe a Razão Social ou Nome Completo para cobrança.',
        });
        return;
      }
      if (!acceptContract) {
        setError({
          message:
            'Aceite o contrato eletrônico de licenciamento para contratar o plano pago.',
        });
        return;
      }
    }
    if (!acceptTerms) {
      setError({
        message:
          'Você precisa aceitar os Termos de Uso e a Política de Privacidade para continuar.',
      });
      return;
    }
    if (missingSiteKeyWhenRequired) {
      setError({
        message:
          'A chave pública de verificação (NEXT_PUBLIC_TURNSTILE_SITE_KEY) ainda não foi exposta neste ambiente. Verifique as variáveis na Vercel (Preview/Production) e refaça o deploy.',
      });
      return;
    }
    if (turnstileEnabled && !turnstileToken) {
      setError({
        message: 'Conclua a verificação de segurança antes de criar sua igreja.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post<SignupResponse>('/api/public/signup', {
        plano: selectedPlan,
        ...(isPaidPlan
          ? {
              ciclo: selectedCycle,
              document: documentDigits,
              legalName: legalName.trim(),
              acceptContract: true,
              contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
            }
          : {}),
        nomeIgreja: nomeIgreja.trim(),
        slug: normalizedSlugPreview,
        nome: nome.trim(),
        email: email.trim(),
        whatsapp: whatsapp.trim(),
        senha,
        confirmarSenha,
        acceptTerms: true,
        termsVersion: TERMS_VERSION,
        turnstileToken: turnstileToken || undefined,
        website,
      });

      if (res.user?.tenant) {
        saveCachedTenantPwa(res.user.tenant);
      }

      if (res.checkout) {
        setCheckoutResult({
          ...res.checkout,
          churchName: res.user?.tenant?.nome || nomeIgreja.trim(),
        });
        return;
      }

      window.location.href = '/dashboard';
    } catch (err) {
      if (turnstileEnabled) {
        setTurnstileToken('');
        setTurnstileResetSignal((prev) => prev + 1);
      }

      if (err instanceof HttpError) {
        if (err.status === 409) {
          setError({ message: err.message, isConflict: true });
        } else if (err.status === 429) {
          setError({
            message:
              'Muitas tentativas em sequência. Aguarde um minuto e tente novamente.',
          });
        } else if (err.status === 503) {
          setError({
            message:
              err.message ||
              'Verificação de segurança temporariamente indisponível. Tente novamente em instantes.',
          });
        } else {
          setError({ message: err.message });
        }
      } else {
        setError({
          message:
            'Não foi possível criar sua igreja agora. Verifique sua conexão e tente novamente.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (checkoutResult) {
    const planName = getPlanLabel(checkoutResult.plano);
    const cycleLabel = checkoutResult.ciclo === 'ANUAL' ? 'Anual' : 'Mensal';
    const graceDateLabel = formatBillingDate(checkoutResult.graceEndsAt);

    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Ambiente criado e autenticado
              </p>
              <h2 className="text-lg font-extrabold text-slate-950">
                {checkoutResult.churchName} já está no plano {planName} ({cycleLabel})
              </h2>
              <p className="text-xs leading-relaxed text-slate-700">
                Liberamos acesso imediato com <strong>7 dias de carência</strong> (até{' '}
                <strong>{graceDateLabel}</strong>). Conclua o pagamento da primeira fatura
                via PIX, Boleto ou Cartão para confirmar sua assinatura.
              </p>
            </div>
          </div>
        </div>

        {checkoutResult.invoiceUrl ? (
          <a
            href={checkoutResult.invoiceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f2f73] px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-blue-900/15 transition hover:bg-blue-700"
          >
            <CreditCard className="h-4 w-4" />
            Pagar agora no Asaas (PIX, Boleto ou Cartão)
            <ExternalLink className="h-4 w-4" />
          </a>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <p className="font-semibold">
              Sua igreja já foi criada e está liberada na carência inicial.
            </p>
            <p className="mt-1 leading-relaxed">
              {checkoutResult.error ||
                'Não foi possível abrir o link de cobrança agora. Acesse Configurações > Assinatura no painel para gerar a fatura.'}
            </p>
          </div>
        )}

        <div className="grid gap-2.5 sm:grid-cols-2">
          <Link
            href="/configuracoes/assinatura"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:border-blue-300 hover:text-[#0f2f73]"
          >
            Ver Assinatura e Faturas
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800"
          >
            Acessar Painel da Igreja
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {/* Seletor de Plano e Ciclo */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Plano escolhido
          </span>
          {isPaidPlan && (
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setSelectedCycle('MENSAL')}
                className={cn(
                  'rounded-lg px-2.5 py-1 transition',
                  selectedCycle === 'MENSAL'
                    ? 'bg-[#0f2f73] text-white'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                Mensal
              </button>
              <button
                type="button"
                onClick={() => setSelectedCycle('ANUAL')}
                className={cn(
                  'rounded-lg px-2.5 py-1 transition',
                  selectedCycle === 'ANUAL'
                    ? 'bg-[#0f2f73] text-white'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                Anual (~17% off)
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {PLAN_CATALOG.map((plan) => {
            const active = selectedPlan === plan.id;
            const unitPrice =
              plan.id === 'GRATUITO'
                ? 0
                : selectedCycle === 'ANUAL'
                  ? plan.annualMonthlyPrice
                  : plan.monthlyPrice;

            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => setSelectedPlan(plan.id)}
                className={cn(
                  'rounded-xl border px-2.5 py-2 text-left transition',
                  active
                    ? 'border-[#0f2f73] bg-white ring-2 ring-[#0f2f73]/15'
                    : 'border-slate-200 bg-white/70 hover:border-blue-200',
                )}
              >
                <span className="block text-xs font-extrabold text-slate-900">
                  {plan.name}
                </span>
                <span className="mt-0.5 block text-[11px] font-semibold text-[#0f2f73]">
                  {unitPrice === 0 ? 'R$ 0/mês' : `R$ ${unitPrice}/mês`}
                </span>
              </button>
            );
          })}
        </div>

        {isPaidPlan && (
          <p className="text-[11px] text-slate-600">
            Total na fatura:{' '}
            <strong className="text-slate-900">
              {formatCurrencyBrl(selectedCyclePrice)}
              {selectedCycle === 'ANUAL' ? '/ano' : '/mês'}
            </strong>{' '}
            · Liberação imediata com 7 dias de carência para pagamento no Asaas.
          </p>
        )}
      </div>

      {hasActiveSession && (
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs text-blue-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          <p className="leading-relaxed">
            Você já possui uma sessão ativa neste navegador. Ao criar uma nova igreja
            abaixo, sua sessão será alternada automaticamente para ela.
          </p>
        </div>
      )}

      {/* Honeypot invisível */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-[9999px] top-0 h-0 w-0 overflow-hidden opacity-0"
      >
        <label htmlFor="signup-website">Website</label>
        <input
          id="signup-website"
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      {/* Bloco 1: Igreja */}
      <div className="space-y-4">
        <div>
          <label
            htmlFor="signup-church-name"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
          >
            Nome da Igreja *
          </label>
          <input
            id="signup-church-name"
            type="text"
            required
            value={nomeIgreja}
            onChange={(e) => handleChurchNameChange(e.target.value)}
            placeholder="Ex: Igreja Batista Esperança"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div>
          <label
            htmlFor="signup-church-slug"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
          >
            Identificador da Igreja (Endereço) *
          </label>
          <div className="relative">
            <input
              id="signup-church-slug"
              type="text"
              required
              value={slug}
              onChange={(e) => handleSlugChange(e.target.value)}
              placeholder="igreja-esperanca"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
              {slugStatus === 'checking' && (
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              )}
              {slugStatus === 'available' && (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
              {slugStatus === 'unavailable' && (
                <XCircle className="h-4 w-4 text-rose-500" />
              )}
            </div>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">
              Link de boas-vindas:{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-[#0f2f73]">
                /{normalizedSlugPreview || 'sua-igreja'}/cadastro
              </code>
            </span>
            {slugStatus === 'available' && (
              <span className="font-semibold text-emerald-700">
                Endereço disponível
              </span>
            )}
          </div>
          {slugReason && (
            <p className="mt-1 text-xs font-medium text-rose-600">{slugReason}</p>
          )}
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4 space-y-4">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Seus dados de Administrador
        </p>

        <div>
          <label
            htmlFor="signup-admin-name"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
          >
            Seu Nome Completo *
          </label>
          <input
            id="signup-admin-name"
            type="text"
            required
            autoComplete="name"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex: Pastor Lucas Silva"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="signup-admin-email"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              E-mail de Acesso *
            </label>
            <input
              id="signup-admin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="pastor@suaigreja.org"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <InternationalPhoneInput
              id="signup-admin-whatsapp"
              label="WhatsApp"
              countryLabel="País"
              value={whatsapp}
              onChange={setWhatsapp}
              required
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="signup-password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Senha (mín. 8 caracteres) *
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-confirm-password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Confirmar Senha *
            </label>
            <input
              id="signup-confirm-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmarSenha}
              onChange={(e) => setConfirmarSenha(e.target.value)}
              placeholder="••••••••"
              className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                passwordsMismatch
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                  : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
              }`}
            />
            {passwordsMismatch && (
              <p className="mt-1 text-xs font-medium text-rose-600">
                As senhas não conferem.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Dados de Cobrança e Contrato (apenas planos pagos) */}
      {isPaidPlan && (
        <div className="space-y-4 rounded-2xl border border-blue-200 bg-blue-50/40 p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#0f2f73]" />
            <p className="text-xs font-bold uppercase tracking-wider text-[#0f2f73]">
              Dados de Cobrança e Contrato ({getPlanLabel(selectedPlan)})
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="signup-billing-document"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                CPF ou CNPJ *
              </label>
              <input
                id="signup-billing-document"
                type="text"
                inputMode="numeric"
                required={isPaidPlan}
                value={document}
                onChange={(e) => setDocument(formatDocumentMask(e.target.value))}
                placeholder="000.000.000-00 ou 00.000.000/0001-00"
                className={cn(
                  'w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2',
                  documentInvalid
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20',
                )}
              />
              {documentInvalid && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="signup-billing-legal-name"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Razão Social / Nome Completo *
              </label>
              <input
                id="signup-billing-legal-name"
                type="text"
                required={isPaidPlan}
                value={legalName}
                onChange={(e) => {
                  setLegalNameEditedManually(true);
                  setLegalName(e.target.value);
                }}
                placeholder="Nome jurídico da igreja ou responsável"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-blue-200/80 bg-white p-3 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptContract}
              onChange={(e) => setAcceptContract(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span className="leading-relaxed">
              <FileCheck2 className="mr-1 inline h-3.5 w-3.5 text-[#0f2f73]" />
              Li e aceito o{' '}
              <Link
                href="/terms"
                target="_blank"
                className="font-semibold text-blue-700 underline"
              >
                Contrato de Licenciamento SaaS One Elo
              </Link>{' '}
              (versão {SUBSCRIPTION_CONTRACT_VERSION}), ciente da cobrança via Asaas e da
              carência inicial de 7 dias.
            </span>
          </label>
        </div>
      )}

      {/* Aceite LGPD */}
      <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-600 cursor-pointer">
        <input
          type="checkbox"
          checked={acceptTerms}
          onChange={(e) => setAcceptTerms(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
        />
        <span className="leading-relaxed">
          Li e concordo com os{' '}
          <Link
            href="/terms"
            target="_blank"
            className="font-semibold text-blue-700 underline"
          >
            Termos de Uso
          </Link>{' '}
          e com a{' '}
          <Link
            href="/privacy"
            target="_blank"
            className="font-semibold text-blue-700 underline"
          >
            Política de Privacidade (LGPD)
          </Link>{' '}
          da <strong>One Elo</strong>.
        </span>
      </label>

      {missingSiteKeyWhenRequired && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <strong>Atenção de ambiente:</strong> a API exige Cloudflare Turnstile, mas{' '}
          <code>NEXT_PUBLIC_TURNSTILE_SITE_KEY</code> não foi encontrada neste ambiente web
          (confira se está marcada para <strong>Preview</strong> na Vercel ou defina{' '}
          <code>TURNSTILE_SITE_KEY</code> na API).
        </div>
      )}

      <TurnstileWidget
        siteKey={resolvedSiteKey}
        onVerify={(token) => {
          setTurnstileToken(token);
          setError(null);
        }}
        onExpire={() => setTurnstileToken('')}
        onError={(errorCode) => {
          setTurnstileToken('');
          if (errorCode?.startsWith('110200')) {
            setError({
              message:
                'Domínio atual não autorizado no Cloudflare Turnstile (erro 110200). Adicione este domínio na lista de Hostnames do widget na Cloudflare.',
            });
            return;
          }
          setError({
            message:
              'Falha ao carregar a verificação de segurança. Verifique bloqueadores de conteúdo ou recarregue a página.',
          });
        }}
        resetSignal={turnstileResetSignal}
      />

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div className="space-y-1.5">
              <p className="font-medium">{error.message}</p>
              {error.isConflict && (
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0f2f73] underline"
                >
                  Já possui conta? Ir para o login
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={
          submitting ||
          slugStatus === 'unavailable' ||
          passwordsMismatch ||
          documentInvalid ||
          !acceptTerms ||
          (isPaidPlan && !acceptContract)
        }
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f2f73] px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-blue-900/15 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            {isPaidPlan
              ? 'Criando igreja e gerando cobrança...'
              : 'Criando ambiente da sua igreja...'}
          </>
        ) : (
          <>
            {isPaidPlan
              ? `Criar Igreja e Ir para Pagamento (${getPlanLabel(selectedPlan)})`
              : 'Criar Igreja Grátis Agora'}
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>

      <p className="text-center text-xs text-slate-500">
        Já tem conta na One Elo?{' '}
        <Link href="/login" className="font-semibold text-blue-700 hover:underline">
          Entrar agora
        </Link>
      </p>
    </form>
  );
}
