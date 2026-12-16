'use client';

import { useState } from 'react';
import { Check, Copy, KeyRound, Loader2, Mail, MessageCircle, X } from 'lucide-react';
import { api, HttpError } from '@/lib/api';

interface PasswordRecoveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  nome: string;
  email?: string | null;
  whatsapp?: string | null;
}

type RecoveryResult = {
  resetLink: string;
  expiresAt: string;
  emailSent: boolean;
  hasEmail: boolean;
};

export function PasswordRecoveryModal({
  isOpen,
  onClose,
  userId,
  nome,
  email,
  whatsapp,
}: PasswordRecoveryModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<RecoveryResult | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  async function handleTrigger(sendEmail: boolean) {
    setLoading(true);
    setError('');
    setCopied(false);

    try {
      const data = await api.post<RecoveryResult>(
        `/api/auth/users/${userId}/password-recovery`,
        { sendEmail },
      );
      setResult(data);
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
            : 'Não foi possível gerar o link de recuperação.',
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!result?.resetLink) return;
    await navigator.clipboard.writeText(result.resetLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const cleanPhone = whatsapp?.replace(/\D/g, '') || '';
  const whatsappUrl =
    result?.resetLink && cleanPhone
      ? `https://wa.me/${cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`}?text=${encodeURIComponent(
          `Olá ${nome}, segue o link temporário (válido por 30 minutos) para redefinir sua senha de acesso: ${result.resetLink}`,
        )}`
      : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Recuperação de Acesso / Redefinir Senha
              </h2>
              <p className="text-xs text-slate-500">{nome}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!result ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Gere um link temporário de redefinição de senha (válido por 30 minutos) para enviar por WhatsApp ou dispare diretamente para o e-mail cadastrado.
            </p>

            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            ) : null}

            <div className="flex flex-col gap-2.5">
              {email ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleTrigger(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Mail className="h-4 w-4" />
                  )}
                  Disparar e-mail + gerar link
                </button>
              ) : null}

              <button
                type="button"
                disabled={loading}
                onClick={() => handleTrigger(false)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                Gerar apenas link copiável
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {result.emailSent ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
                E-mail de redefinição enviado para <strong>{email}</strong>.
              </div>
            ) : (
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm text-blue-900">
                Link temporário gerado com sucesso (expira em 30 minutos).
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Link de redefinição
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={result.resetLink}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar
                    </>
                  )}
                </button>
              </div>
            </div>

            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                Enviar via WhatsApp
              </a>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Fechar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
