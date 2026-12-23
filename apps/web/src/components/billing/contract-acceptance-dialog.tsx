'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ExternalLink, FileText, Loader2, X } from 'lucide-react';
import {
  SUBSCRIPTION_CONTRACT_VERSION,
  formatCurrencyBrl,
  getCyclePriceFromCatalog,
} from '@/lib/billing';
import { getPlanLabel } from '@/lib/plans-catalog';
import type { BillingCycle, Plano } from '@/types';

interface ContractAcceptanceDialogProps {
  open: boolean;
  plano: Plano | null;
  cycle: BillingCycle;
  installmentCount?: number;
  contractVersion?: string;
  loading?: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function ContractAcceptanceDialog({
  open,
  plano,
  cycle,
  installmentCount = 1,
  contractVersion = SUBSCRIPTION_CONTRACT_VERSION,
  loading = false,
  onClose,
  onConfirm,
}: ContractAcceptanceDialogProps) {
  const [accepted, setAccepted] = useState(false);

  if (!open || !plano) return null;

  const price = getCyclePriceFromCatalog(plano, cycle);
  const isInstallmentAnnual = cycle === 'ANUAL' && installmentCount > 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="contract-modal-title"
        className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <h3
                id="contract-modal-title"
                className="text-base font-bold text-gray-900"
              >
                Aceite Eletrônico de Contrato
              </h3>
              <p className="text-xs text-gray-500">
                Versão {contractVersion} • Plano {getPlanLabel(plano)} (
                {cycle === 'ANUAL'
                  ? isInstallmentAnnual
                    ? `Anual — ${installmentCount}x de ${formatCurrencyBrl(price / installmentCount)} sem juros no cartão, total ${formatCurrencyBrl(price)}`
                    : `Anual — ${formatCurrencyBrl(price)}`
                  : `Mensal — ${formatCurrencyBrl(price)}`}
                )
              </p>
            </div>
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

        <div className="mb-4 space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-4 text-xs leading-relaxed text-gray-800">
          <p className="font-semibold text-gray-900">Resumo das condições principais:</p>
          <ul className="list-disc space-y-1.5 pl-4 text-gray-600">
            <li>
              Licenciamento SaaS do One Elo conforme recursos do plano{' '}
              <strong className="text-gray-900">{getPlanLabel(plano)}</strong>.
            </li>
            <li>
              <strong className="text-gray-900">Zero intermediação financeira:</strong> o One Elo não recebe nem retém dízimos ou ofertas da igreja.
            </li>
            <li>
              <strong className="text-gray-900">LGPD:</strong> a igreja é Controladora dos dados dos membros; o One Elo atua como Operador com isolamento multi-tenant.
            </li>
            <li>
              <strong className="text-gray-900">Inadimplência:</strong> 7 dias corridos de carência antes de eventual suspensão para o plano Gratuito, com 100% dos dados preservados.
            </li>
            <li>
              <strong className="text-gray-900">Cancelamento:</strong> sem fidelidade no ciclo mensal, mantendo acesso até o fim do período já pago.
            </li>
            {isInstallmentAnnual && (
              <li>
                <strong className="text-gray-900">Sem renovação automática:</strong> o pagamento anual parcelado em {installmentCount}x no cartão não renova automaticamente ao término dos 12 meses.
              </li>
            )}
          </ul>
          <Link
            href="/contrato-assinatura"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 pt-1 font-semibold text-blue-600 hover:underline"
          >
            Ler contrato integral
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>

        <label className="mb-5 flex cursor-pointer items-start gap-2.5 text-xs text-gray-700">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-600"
          />
          <span>
            Declaro que li e aceito integralmente os termos do Contrato de Licenciamento SaaS (versão {contractVersion}) em nome da igreja.
          </span>
        </label>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!accepted || loading}
            onClick={onConfirm}
            className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-brand-foreground shadow-sm hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Aceitar e ir para pagamento
          </button>
        </div>
      </div>
    </div>
  );
}
