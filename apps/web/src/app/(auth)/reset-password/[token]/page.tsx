'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
} from 'lucide-react';
import { api, HttpError } from '@/lib/api';

type ResetTokenDetails = {
  valid: boolean;
  expiresAt: string;
  tenant?: {
    nome: string;
    slug: string;
    logoUrl?: string | null;
  } | null;
};

export default function ResetPasswordPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const token = params.token;

  const [loading, setLoading] = useState(true);
  const [tokenError, setTokenError] = useState('');
  const [details, setDetails] = useState<ResetTokenDetails | null>(null);

  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let active = true;

    async function validateToken() {
      setLoading(true);
      setTokenError('');

      try {
        const data = await api.get<ResetTokenDetails>(
          `/api/auth/reset-password/${token}`,
        );
        if (active) setDetails(data);
      } catch (err) {
        if (!active) return;
        setTokenError(
          err instanceof Error
            ? err.message
            : 'Este link de redefinição expirou ou é inválido.',
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    if (token) {
      validateToken();
    }

    return () => {
      active = false;
    };
  }, [token]);

  const loginHref = details?.tenant?.slug
    ? `/login?igreja=${encodeURIComponent(details.tenant.slug)}`
    : '/login';

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError('');

    if (novaSenha.length < 6) {
      setSubmitError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    if (novaSenha !== confirmarSenha) {
      setSubmitError('A confirmação não confere com a nova senha.');
      return;
    }

    setSubmitting(true);

    try {
      await api.post<{ message: string }>(
        `/api/auth/reset-password/${token}`,
        { novaSenha, confirmarSenha },
      );
      setSuccess(true);
      setTimeout(() => {
        router.push(loginHref);
      }, 2000);
    } catch (err) {
      if (err instanceof HttpError) {
        setSubmitError(
          Array.isArray(err.data.message)
            ? err.data.message.join(' ')
            : err.data.message,
        );
      } else {
        setSubmitError(
          err instanceof Error
            ? err.message
            : 'Não foi possível redefinir sua senha.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Redefinir senha
            </h1>
            <p className="text-sm text-slate-500">
              {details?.tenant?.nome
                ? `Acesso para ${details.tenant.nome}`
                : 'Crie uma nova senha para sua conta'}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Validando link de recuperação...
          </div>
        ) : tokenError ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <p>{tokenError}</p>
              </div>
            </div>

            <Link
              href="/forgot-password"
              className="flex w-full items-center justify-center rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
            >
              Solicitar novo link de recuperação
            </Link>
          </div>
        ) : success ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">Senha redefinida com sucesso!</p>
                  <p className="mt-1 text-emerald-800">
                    Você será redirecionado para a tela de login em instantes.
                  </p>
                </div>
              </div>
            </div>

            <Link
              href={loginHref}
              className="flex w-full items-center justify-center rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
            >
              Ir para o login agora
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="novaSenha"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                Nova senha
              </label>
              <div className="relative">
                <input
                  id="novaSenha"
                  name="novaSenha"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={novaSenha}
                  onChange={(e) => setNovaSenha(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-4 pr-11 text-sm text-slate-900 placeholder-slate-400 transition focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:text-slate-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirmarSenha"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                Confirmar nova senha
              </label>
              <input
                id="confirmarSenha"
                name="confirmarSenha"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirmarSenha}
                onChange={(e) => setConfirmarSenha(e.target.value)}
                placeholder="Repita a nova senha"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            {submitError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {submitError}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Salvando...
                </>
              ) : (
                'Salvar nova senha'
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
