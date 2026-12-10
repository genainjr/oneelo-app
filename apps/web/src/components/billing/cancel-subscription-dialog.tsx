'use client';

import { AlertTriangle, Loader2, X } from 'lucide-react';
import { formatBillingDate } from '@/lib/billing';

interface CancelSubscriptionDialogProps {
  open: boolean;
  currentPeriodEnd?: string | null;
  loading?: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function CancelSubscriptionDialog({
  open,
  currentPeriodEnd,
  loading = false,
  onClose,
  onConfirm,
}: CancelSubscriptionDialogProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <h3 className="text-base font-bold text-gray-900">
              Cancelar assinatura ao fim do ciclo?
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-5 text-xs leading-relaxed text-gray-600">
          Seu plano pago continuará ativo até{' '}
          <strong className="text-gray-900">
            {formatBillingDate(currentPeriodEnd)}
          </strong>
          . Após essa data, a igreja retornará automaticamente ao plano{' '}
          <strong className="text-gray-900">Gratuito</strong>, mantendo 100% dos dados preservados.
        </p>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Manter assinatura
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Confirmar cancelamento
          </button>
        </div>
      </div>
    </div>
  );
}
