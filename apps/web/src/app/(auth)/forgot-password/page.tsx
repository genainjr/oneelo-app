'use client';

import { FormEvent, Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { ChurchBrandMark } from '@/components/public-site/church-brand-mark';
import { api, HttpError } from '@/lib/api';
import { buildTenantBrandThemeStyle } from '@/lib/brand-theme';
import { syncThemeColorMeta } from '@/lib/pwa-branding';

type PublicTenant = {
  nome: string;
  slug: string;
  logoUrl?: string | null;
  themePalette?: string | null;
  primaryColor?: string | null;
};

function ForgotPasswordContent() {
  const searchParams = useSearchParams();
  const slug = searchParams.get('igreja') || searchParams.get('church') || '';

  const [church, setChurch] = useState<PublicTenant | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedMessage, setSubmittedMessage] = useState('');

  useEffect(() => {
    let active = true;
    if (!slug) {
      setChurch(null);
      return;
    }

    api
      .get<{ tenant: PublicTenant }>(`/api/public/site/${encodeURIComponent(slug)}`)
      .then((data) => {
        if (active) setChurch(data?.tenant ?? null);
      })
      .catch(() => {
        if (active) setChurch(null);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const isChurchBranded = Boolean(church || slug);

  useEffect(() => {
    syncThemeColorMeta(isChurchBranded ? '#09090b' : '#0f2f73');
  }, [isChurchBranded]);

  const loginHref = slug
    ? `/login?igreja=${encodeURIComponent(slug)}`
    : '/login';

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');

    if (!identifier.trim()) {
      setError('Informe seu e-mail ou telefone/WhatsApp.');
      return;
    }

    setSubmitting(true);

    try {
      const response = await api.post<{ message: string }>(
        '/api/auth/forgot-password',
        { identifier: identifier.trim() },
      );
      setSubmittedMessage(response.message);
    } catch (err) {
      if (err instanceof HttpError) {
        setError(
          Array.isArray(err.data.message)
            ? err.data.message.join(' ')
            : err.data.message,
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Não foi possível processar sua solicitação. Tente novamente.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={isChurchBranded ? buildTenantBrandThemeStyle(church) : undefined}
      className={
        isChurchBranded
          ? 'flex min-h-screen items-center justify-center bg-zinc-950 px-4 py-12 text-white'
          : 'flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12'
      }
    >
      <div
        className={
          isChurchBranded
            ? 'w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 shadow-xl sm:p-8'
            : 'w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8'
        }
      >
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link
            href={loginHref}
            className={
              isChurchBranded
                ? 'inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 transition hover:text-white'
                : 'inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-slate-800'
            }
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar para o login
          </Link>
          {church ? (
            <ChurchBrandMark
              churchName={church.nome}
              logoUrl={church.logoUrl}
              size="sm"
            />
          ) : null}
        </div>

        <div className="mb-6 flex items-center gap-3">
          <div
            className={
              isChurchBranded
                ? 'flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--site-accent-border)] bg-[var(--site-accent-tint)] text-[var(--site-accent-text)]'
                : 'flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700'
            }
          >
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1
              className={
                isChurchBranded
                  ? 'text-xl font-bold text-white'
                  : 'text-xl font-bold text-slate-900'
              }
            >
              Esqueci minha senha
            </h1>
            <p
              className={
                isChurchBranded
                  ? 'text-sm text-zinc-400'
                  : 'text-sm text-slate-500'
              }
            >
              {church?.nome
                ? `Recuperação de acesso · ${church.nome}`
                : 'Informe seu e-mail ou telefone/WhatsApp cadastrado.'}
            </p>
          </div>
        </div>

        {submittedMessage ? (
          <div className="space-y-4">
            <div
              className={
                isChurchBranded
                  ? 'rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200'
                  : 'rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900'
              }
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500"
                  aria-hidden="true"
                />
                <p>{submittedMessage}</p>
              </div>
            </div>

            <Link
              href={loginHref}
              className={
                isChurchBranded
                  ? 'flex w-full items-center justify-center rounded-xl bg-[var(--site-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--site-accent-foreground)] transition hover:bg-[var(--site-accent-hover)]'
                  : 'flex w-full items-center justify-center rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800'
              }
            >
              Voltar para o login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="identifier"
                className={
                  isChurchBranded
                    ? 'mb-1.5 block text-sm font-medium text-zinc-300'
                    : 'mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700'
                }
              >
                E-mail ou Telefone / WhatsApp
              </label>
              <input
                id="identifier"
                name="identifier"
                type="text"
                autoComplete="username"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="seu@email.com ou (11) 99999-9999"
                className={
                  isChurchBranded
                    ? 'w-full rounded-xl border border-zinc-800 bg-zinc-900/90 px-4 py-2.5 text-sm text-white placeholder-zinc-500 transition focus:border-[var(--site-accent-ring)] focus:outline-none focus:ring-2 focus:ring-[var(--site-accent-border)]'
                    : 'w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15'
                }
              />
            </div>

            {error ? (
              <div
                className={
                  isChurchBranded
                    ? 'rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-200'
                    : 'rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700'
                }
              >
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className={
                isChurchBranded
                  ? 'flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--site-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--site-accent-foreground)] transition hover:bg-[var(--site-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60'
                  : 'flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60'
              }
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Enviando...
                </>
              ) : (
                'Enviar link de recuperação'
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
        </div>
      }
    >
      <ForgotPasswordContent />
    </Suspense>
  );
}
