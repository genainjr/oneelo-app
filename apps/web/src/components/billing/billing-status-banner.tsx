'use client';

import Link from 'next/link';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { useAuthUser } from '@/contexts/auth-user-context';

export function BillingStatusBanner() {
  const { user } = useAuthUser();

  if (!user || user.role !== 'ADMIN') return null;
  const billing = user.tenant?.billing;
  if (!billing || (!billing.overdue && !billing.suspended)) return null;

  const isSuspended = Boolean(billing.suspended);

  let daysLeftLabel = '';
  if (!isSuspended && billing.graceEndsAt) {
    const diffMs = new Date(billing.graceEndsAt).getTime() - Date.now();
    const daysLeft = Math.max(0, Math.ceil(diffMs / 86_400_000));
    daysLeftLabel =
      daysLeft === 0
        ? 'O prazo de carência encerra hoje.'
        : `Restam ${daysLeft} ${daysLeft === 1 ? 'dia' : 'dias'} de carência antes da suspensão.`;
  }

  return (
    <div
      className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
        isSuspended
          ? 'border-red-300 bg-red-50 text-red-900'
          : 'border-amber-300 bg-amber-50 text-amber-900'
      }`}
    >
      <div className="flex items-start gap-2.5">
        {isSuspended ? (
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
        ) : (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        )}
        <div>
          <p className="font-semibold">
            {isSuspended
              ? 'Assinatura suspensa por inadimplência'
              : 'Pagamento da assinatura em atraso'}
          </p>
          <p className="opacity-90">
            {isSuspended
              ? 'Os recursos pagos foram temporariamente limitados ao plano Gratuito, mas todos os seus dados estão preservados. Regularize a fatura pendente para reativar instantaneamente.'
              : `Identificamos uma cobrança pendente na sua assinatura. ${daysLeftLabel}`}
          </p>
        </div>
      </div>

      <Link
        href="/configuracoes/assinatura"
        className={`inline-flex shrink-0 items-center rounded-lg px-3.5 py-1.5 font-semibold text-white shadow-sm ${
          isSuspended
            ? 'bg-red-600 hover:bg-red-700'
            : 'bg-amber-600 hover:bg-amber-700'
        }`}
      >
        Regularizar assinatura
      </Link>
    </div>
  );
}
