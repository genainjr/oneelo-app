'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { api } from '@/lib/api';
import { getPostLoginTarget } from '@/lib/auth-redirect';
import { saveCachedTenantPwa } from '@/lib/pwa-branding';
import type { AuthUser } from '@/types';

interface PendingLink {
  provider: 'GOOGLE' | 'APPLE';
  email: string;
  displayName?: string;
  avatarUrl?: string;
  userId: string;
  userEmail: string;
  userName: string;
  redirectPath: string;
  expiresInMs: number;
}

interface ConfirmLinkResponse {
  user: AuthUser;
  redirectPath: string;
}

function providerLabel(provider: PendingLink['provider']) {
  if (provider === 'GOOGLE') return 'Google';
  if (provider === 'APPLE') return 'Apple';
  return provider;
}

export default function SocialLinkPage() {
  const searchParams = useSearchParams();
  const oauthErrorMessage = searchParams.get('message');
  const oauthErrorProvider = searchParams.get('provider') === 'APPLE' ? 'APPLE' : 'GOOGLE';
  const [pending, setPending] = useState<PendingLink | null>(null);
  const [loading, setLoading] = useState(!oauthErrorMessage);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState(oauthErrorMessage || '');

  useEffect(() => {
    if (oauthErrorMessage) {
      return;
    }

    api
      .get<PendingLink>('/api/auth/oauth/google/pending-link')
      .then(setPending)
      .catch((err: unknown) => {
        const message =
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar a confirmação de vínculo.';
        setError(message);
      })
      .finally(() => setLoading(false));
  }, [oauthErrorMessage]);

  async function confirmLink() {
    setError('');
    setConfirming(true);

    try {
      const response = await api.post<ConfirmLinkResponse>('/api/auth/oauth/google/confirm-link');
      saveCachedTenantPwa(response.user?.tenant);
      window.location.href = getPostLoginTarget(response.user, response.redirectPath);
    } catch (err: unknown) {
      const label = pending ? providerLabel(pending.provider) : 'o provedor';
      const message =
        err instanceof Error
          ? err.message
          : `Não foi possível confirmar o vínculo com ${label}.`;
      setError(message);
      setConfirming(false);
    }
  }

  async function cancelLink() {
    setCancelling(true);

    try {
      await api.post('/api/auth/oauth/google/cancel-link');
    } finally {
      window.location.href = '/login';
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="One Elo"
              className="h-9 w-9 rounded-xl object-cover shadow-xs ring-1 ring-slate-200"
            />
            <div>
              <span className="block text-lg font-extrabold leading-none tracking-tight text-[#0f2f73]">
                One Elo
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                Gestão para Comunidades e Igrejas
              </span>
            </div>
          </Link>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition hover:text-[#0f2f73]"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar ao login
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-6 w-2/3 rounded bg-slate-200" />
              <div className="h-20 rounded-xl bg-slate-100" />
              <div className="h-10 rounded-xl bg-slate-100" />
            </div>
          ) : oauthErrorMessage ? (
            <>
              <h1 className="text-xl font-extrabold text-slate-900">
                Não foi possível entrar com {providerLabel(oauthErrorProvider)}
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                A conta escolhida não pode ser usada para acessar o One Elo neste momento.
              </p>
              {error && (
                <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
                  {error}
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  window.location.href = '/login';
                }}
                className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-[#0f2f73] px-4 py-3 text-sm font-bold text-white shadow-md shadow-blue-900/15 transition hover:bg-blue-700"
              >
                Voltar para login
              </button>
            </>
          ) : pending ? (
            <>
              <h1 className="text-xl font-extrabold text-slate-900">
                Confirmar login com {providerLabel(pending.provider)}
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Encontramos um usuário do One Elo com o mesmo e-mail da sua conta{' '}
                {providerLabel(pending.provider)}. Confirme abaixo para vincular esta conta e entrar
                no sistema.
              </p>

              <div className="mt-6 space-y-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Conta {providerLabel(pending.provider)}
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    {pending.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={pending.avatarUrl}
                        alt={pending.displayName || pending.email}
                        className="h-11 w-11 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-[#0f2f73]">
                        {pending.email.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {pending.displayName || pending.email}
                      </p>
                      <p className="truncate text-xs text-slate-500">{pending.email}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Usuário One Elo
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">{pending.userName}</p>
                  <p className="text-xs text-slate-500">{pending.userEmail}</p>
                </div>
              </div>

              {error && (
                <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
                  {error}
                </p>
              )}

              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={confirmLink}
                  disabled={confirming || cancelling}
                  className="inline-flex flex-1 items-center justify-center rounded-xl bg-[#0f2f73] px-4 py-3 text-sm font-bold text-white shadow-md shadow-blue-900/15 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {confirming ? 'Confirmando...' : 'Confirmar e entrar'}
                </button>
                <button
                  type="button"
                  onClick={cancelLink}
                  disabled={confirming || cancelling}
                  className="inline-flex flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {cancelling ? 'Cancelando...' : 'Cancelar'}
                </button>
              </div>
            </>
          ) : (
            <>
              <h1 className="text-xl font-extrabold text-slate-900">Confirmação indisponível</h1>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Não encontramos uma confirmação pendente de vínculo. Inicie o login social
                novamente.
              </p>
              {error && (
                <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
                  {error}
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  window.location.href = '/login';
                }}
                className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-[#0f2f73] px-4 py-3 text-sm font-bold text-white shadow-md shadow-blue-900/15 transition hover:bg-blue-700"
              >
                Voltar para login
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
