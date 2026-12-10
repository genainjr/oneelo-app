'use client';

import { ExternalLink, Receipt } from 'lucide-react';
import { formatBillingDate, formatCurrencyBrl } from '@/lib/billing';
import type { BillingInvoice, BillingInvoiceStatus } from '@/types';

interface InvoicesTableProps {
  invoices: BillingInvoice[];
  loading?: boolean;
}

const STATUS_MAP: Record<
  BillingInvoiceStatus,
  { label: string; classes: string }
> = {
  PENDING: { label: 'Pendente', classes: 'bg-blue-100 text-blue-700' },
  CONFIRMED: { label: 'Confirmado', classes: 'bg-emerald-100 text-emerald-700' },
  RECEIVED: { label: 'Pago', classes: 'bg-emerald-100 text-emerald-700' },
  OVERDUE: { label: 'Em atraso', classes: 'bg-red-100 text-red-700' },
  REFUNDED: { label: 'Estornado', classes: 'bg-slate-100 text-slate-700' },
  CANCELED: { label: 'Cancelado', classes: 'bg-slate-100 text-slate-600' },
};

export function InvoicesTable({
  invoices,
  loading = false,
}: InvoicesTableProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        <Receipt className="h-4 w-4 text-primary" />
        <h3 className="text-base font-semibold text-foreground">
          Histórico de faturas e cobranças
        </h3>
      </div>

      {loading ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          Carregando faturas...
        </p>
      ) : invoices.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          Nenhuma cobrança registrada até o momento.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Vencimento</th>
                <th className="py-2 pr-3 font-medium">Tipo</th>
                <th className="py-2 pr-3 font-medium">Valor</th>
                <th className="py-2 pr-3 font-medium">Meio</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 text-right font-medium">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {invoices.map((inv) => {
                const badge = STATUS_MAP[inv.status] ?? {
                  label: inv.status,
                  classes: 'bg-slate-100 text-slate-700',
                };
                const linkUrl = inv.invoiceUrl || inv.bankSlipUrl;

                return (
                  <tr key={inv.id}>
                    <td className="py-2.5 pr-3 text-foreground">
                      {formatBillingDate(inv.dueDate)}
                    </td>
                    <td className="py-2.5 pr-3 text-muted-foreground">
                      {inv.kind === 'UPGRADE_PRORATION'
                        ? 'Upgrade (pró-rata)'
                        : 'Assinatura'}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-foreground">
                      {formatCurrencyBrl(inv.value)}
                    </td>
                    <td className="py-2.5 pr-3 text-muted-foreground">
                      {inv.billingType ?? 'PIX / Boleto / Cartão'}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      {linkUrl ? (
                        <a
                          href={linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          {inv.status === 'CONFIRMED' ||
                          inv.status === 'RECEIVED'
                            ? 'Recibo'
                            : 'Abrir fatura / 2ª via'}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
