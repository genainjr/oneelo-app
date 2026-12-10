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
  contractVersion?: string;
  loading?: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function ContractAcceptanceDialog({
  open,
  plano,
  cycle,
  contractVersion = SUBSCRIPTION_CONTRACT_VERSION,
  loading = false,
  onClose,
  onConfirm,
}: ContractAcceptanceDialogProps) {
  const [accepted, setAccepted] = useState(false);

  if (!open || !plano) return null;

  const price = getCyclePriceFromCatalog(plano, cycle);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Aceite Eletrônico de Contrato
              </h3>
              <p className="text-xs text-muted-foreground">
                Versão {contractVersion} • Plano {getPlanLabel(plano)} (
                {cycle === 'ANUAL' ? 'Anual' : 'Mensal'} — {formatCurrencyBrl(price)})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 space-y-2 rounded-xl border border-border bg-muted/40 p-4 text-xs leading-relaxed text-foreground">
          <p className="font-semibold">Resumo das condições principais:</p>
          <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
            <li>
              Licenciamento SaaS do One Elo conforme recursos do plano{' '}
              <strong>{getPlanLabel(plano)}</strong>.
            </li>
            <li>
              <strong>Zero intermediação financeira:</strong> o One Elo não recebe nem retém dízimos ou ofertas da igreja.
            </li>
            <li>
              <strong>LGPD:</strong> a igreja é Controladora dos dados dos membros; o One Elo atua como Operador com isolamento multi-tenant.
            </li>
            <li>
              <strong>Inadimplência:</strong> 7 dias corridos de carência antes de eventual suspensão para o plano Gratuito, com 100% dos dados preservados.
            </li>
            <li>
              <strong>Cancelamento:</strong> sem fidelidade no ciclo mensal, mantendo acesso até o fim do período já pago.
            </li>
          </ul>
          <Link
            href="/contrato-assinatura"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 pt-1 font-medium text-primary hover:underline"
          >
            Ler contrato integral
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>

        <label className="mb-5 flex cursor-pointer items-start gap-2.5 text-xs text-foreground">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-border text-primary focus:ring-primary"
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
            className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!accepted || loading}
            onClick={onConfirm}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Aceitar e ir para pagamento
          </button>
        </div>
      </div>
    </div>
  );
}
