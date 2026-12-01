'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { ChurchBrandMark } from '@/components/public-site/church-brand-mark';
import { api, HttpError } from '@/lib/api';
import { getPostLoginTarget } from '@/lib/auth-redirect';
import { saveCachedTenantPwa, syncThemeColorMeta } from '@/lib/pwa-branding';
import { buildTenantBrandThemeStyle } from '@/lib/brand-theme';
import { AuthUser } from '@/types';

type ActivationDetails = {
  user: {
    id: string;
    nome: string;
    email: string;
  };
  tenant?: {
    nome: string;
    slug: string;
    logoUrl?: string | null;
    themePalette?: string | null;
    primaryColor?: string | null;
  } | null;
  expiresAt: string;
};

type ActivationResponse = {
  user: AuthUser;
};

export default function ActivateAccountPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [details, setDetails] = useState<ActivationDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadActivation() {
      setLoading(true);
      setError('');

      try {
        const data = await api.get<ActivationDetails>(`/api/auth/activation/${token}`);
        if (active) setDetails(data);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Este link expirou ou nao e mais valido.');
      } finally {
        if (active) setLoading(false);
      }
    }

    if (token) {
      loadActivation();
    }

    return () => {
      active = false;
    };
  }, [token]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');

    if (senha.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    if (senha !== confirmarSenha) {
      setError('A confirmacao nao confere com a senha.');
      return;
    }

    setSubmitting(true);

    try {
      const response = await api.post<ActivationResponse>(
        `/api/auth/activation/${token}/password`,
        { senha, confirmarSenha },
      );
      saveCachedTenantPwa(response.user?.tenant);
      window.location.href = getPostLoginTarget(response.user);
    } catch (err) {
      if (err instanceof HttpError) {
        setError(Array.isArray(err.data.message) ? err.data.message.join(' ') : err.data.message);
      } else {
        setError(err instanceof Error ? err.message : 'Nao foi possivel ativar sua conta.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleGoogleActivation() {
    if (details?.tenant) {
      saveCachedTenantPwa(details.tenant);
    }
    window.location.href = `/api/auth/oauth/google/start?activationToken=${encodeURIComponent(token)}`;
  }

  const logoUrl = details?.tenant?.logoUrl || '/logo.jpg';
  const hasTenant = !loading && Boolean(details?.tenant);

  useEffect(() => {
    if (loading) return;
    syncThemeColorMeta(details?.tenant ? '#09090b' : '#0f2f73');
  }, [loading, details]);

  return (
    <div
      data-brand-theme={hasTenant ? 'church' : undefined}
      style={hasTenant ? buildTenantBrandThemeStyle(details?.tenant) : undefined}
      className={
        loading
          ? 'flex min-h-screen w-full items-center justify-center bg-zinc-950 py-8 text-zinc-100'
          : hasTenant
            ? 'public-site-root relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-zinc-950 py-8 text-zinc-100'
            : 'flex min-h-screen w-full items-center justify-center bg-slate-50 py-8 text-slate-900'
      }
    >
      {hasTenant && (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute left-1/2 top-0 h-80 w-80 -translate-x-1/2 rounded-full bg-[var(--site-accent-glow)] blur-3xl" />
          <div
            className="absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage:
                'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
          />
        </div>
      )}
      <main className="relative z-10 w-full max-w-md px-6">
        <div className="mb-8 text-center">
          {loading ? (
            <>
              <div className="mx-auto mb-4 h-16 w-16 animate-pulse rounded-2xl bg-zinc-800/80" />
              <div className="mx-auto h-8 w-44 animate-pulse rounded-lg bg-zinc-800/80" />
              <div className="mx-auto mt-2 h-4 w-32 animate-pulse rounded bg-zinc-800/60" />
            </>
          ) : hasTenant ? (
            <>
              <div className="mx-auto mb-4 flex justify-center">
                <ChurchBrandMark
                  logoUrl={details?.tenant?.logoUrl}
                  churchName={details?.tenant?.nome || 'Igreja'}
                  size="lg"
                />
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-white">Ativar conta</h1>
              <p className="mt-1 text-sm text-[var(--site-accent-text)]">{details?.tenant?.nome}</p>
            </>
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoUrl}
                alt="One Elo"
                className="mx-auto mb-4 h-16 w-16 rounded-2xl object-cover shadow-sm ring-1 ring-slate-200"
              />
              <h1 className="text-3xl font-extrabold tracking-tight text-[#0f2f73]">
                Ativar conta
              </h1>
              <p className="mt-1 text-sm text-slate-500">One Elo</p>
            </>
          )}
        </div>

        <section
          className={
            loading || hasTenant
              ? 'rounded-2xl border border-zinc-800 bg-[#121216] p-8 shadow-2xl'
              : 'rounded-3xl border border-slate-200 bg-white p-8 shadow-sm'
          }
        >
          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-5 rounded bg-zinc-800" />
              <div className="h-10 rounded-xl bg-zinc-800" />
              <div className="h-10 rounded-xl bg-zinc-800" />
            </div>
          ) : details ? (
            <>
              <div className="mb-6">
                <p
                  className={
                    hasTenant
                      ? 'text-sm font-semibold uppercase tracking-wide text-[var(--site-accent-text)]'
                      : 'text-sm font-semibold uppercase tracking-wide text-blue-700'
                  }
                >
                  Bem-vindo
                </p>
                <h2
                  className={
                    hasTenant
                      ? 'mt-1 text-xl font-semibold text-white'
                      : 'mt-1 text-xl font-bold text-slate-900'
                  }
                >
                  {details.user.nome}
                </h2>
                <p className={hasTenant ? 'mt-1 text-sm text-zinc-400' : 'mt-1 text-sm text-slate-500'}>
                  {details.user.email}
                </p>
              </div>

            <div className="mb-6 space-y-4">
              <button
                type="button"
                onClick={handleGoogleActivation}
                className={
                  hasTenant
                    ? 'flex w-full items-center justify-center gap-3 rounded-xl border border-white/20 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-lg shadow-black/10 transition hover:bg-gray-50'
                    : 'flex w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50'
                }
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                    <path fill="#4285F4" d="M21.805 10.023h-9.58v3.955h5.515c-.238 1.27-.96 2.348-2.044 3.066v2.55h3.31c1.937-1.784 3.054-4.414 3.054-7.524 0-.714-.064-1.402-.255-2.047z" />
                    <path fill="#34A853" d="M12.225 22c2.766 0 5.09-.916 6.786-2.486l-3.31-2.55c-.916.615-2.088.98-3.476.98-2.67 0-4.932-1.802-5.74-4.227H3.07v2.63C4.758 19.7 8.224 22 12.225 22z" />
                    <path fill="#FBBC05" d="M6.485 13.717a5.994 5.994 0 0 1 0-3.834v-2.63H3.07a10.004 10.004 0 0 0 0 9.094l3.415-2.63z" />
                    <path fill="#EA4335" d="M12.225 5.856c1.504 0 2.854.517 3.916 1.532l2.934-2.934C17.3 2.8 14.98 1.8 12.225 1.8c-4 0-7.467 2.3-9.155 5.453l3.415 2.63c.808-2.425 3.07-4.027 5.74-4.027z" />
                  </svg>
                </span>
                Continuar com Google
              </button>

              <div className="flex items-center gap-3">
                <div className={hasTenant ? 'h-px flex-1 bg-zinc-800' : 'h-px flex-1 bg-slate-200'} />
                <span
                  className={
                    hasTenant
                      ? 'text-xs font-semibold uppercase tracking-wide text-zinc-500'
                      : 'text-xs font-semibold uppercase tracking-wide text-slate-400'
                  }
                >
                  ou crie uma senha
                </span>
                <div className={hasTenant ? 'h-px flex-1 bg-zinc-800' : 'h-px flex-1 bg-slate-200'} />
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="senha"
                  className={
                    hasTenant
                      ? 'mb-1.5 block text-sm font-medium text-zinc-300'
                      : 'mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700'
                  }
                >
                  Criar senha
                </label>
                <input
                  id="senha"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={senha}
                  onChange={(event) => setSenha(event.target.value)}
                  className={
                    hasTenant
                      ? 'w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-white placeholder-zinc-500 outline-none transition focus:border-[var(--site-accent-ring)] focus:ring-2 focus:ring-[var(--site-accent-border)]'
                      : 'w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/15'
                  }
                  placeholder="Minimo 6 caracteres"
                />
              </div>

              <div>
                <label
                  htmlFor="confirmar-senha"
                  className={
                    hasTenant
                      ? 'mb-1.5 block text-sm font-medium text-zinc-300'
                      : 'mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700'
                  }
                >
                  Confirmar senha
                </label>
                <input
                  id="confirmar-senha"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={confirmarSenha}
                  onChange={(event) => setConfirmarSenha(event.target.value)}
                  className={
                    hasTenant
                      ? 'w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-white placeholder-zinc-500 outline-none transition focus:border-[var(--site-accent-ring)] focus:ring-2 focus:ring-[var(--site-accent-border)]'
                      : 'w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/15'
                  }
                  placeholder="Repita a senha"
                />
              </div>

              {error && (
                <div
                  className={
                    hasTenant
                      ? 'rounded-xl border border-red-400/30 bg-red-500/20 p-3 text-sm text-red-100'
                      : 'rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800'
                  }
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className={
                  hasTenant
                    ? 'flex w-full items-center justify-center rounded-xl bg-[var(--site-accent)] px-4 py-2.5 font-semibold text-[var(--site-accent-foreground)] shadow-[0_10px_25px_-5px_var(--theme-brand-shadow)] transition hover:bg-[var(--site-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60'
                    : 'flex w-full items-center justify-center rounded-xl bg-[#0f2f73] px-4 py-3 text-sm font-bold text-white shadow-md shadow-blue-900/15 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60'
                }
              >
                {submitting ? 'Ativando...' : 'Ativar conta'}
              </button>
            </form>
          </>
        ) : (
          <div className="space-y-4">
            <h2 className={hasTenant ? 'text-xl font-semibold text-white' : 'text-xl font-bold text-slate-900'}>
              Link indisponível
            </h2>
            <p className={hasTenant ? 'text-sm text-zinc-300' : 'text-sm text-slate-600'}>
              {error || 'Este link expirou ou não é mais válido. Solicite um novo link ao administrador.'}
            </p>
          </div>
        )}
        </section>
      </main>
    </div>
  );
}
