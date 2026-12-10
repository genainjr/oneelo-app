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
  PENDING: { label: 'Pendente', classes: 'bg-blue-50 text-blue-700' },
  CONFIRMED: { label: 'Confirmado', classes: 'bg-emerald-50 text-emerald-700' },
  RECEIVED: { label: 'Pago', classes: 'bg-emerald-50 text-emerald-700' },
  OVERDUE: { label: 'Em atraso', classes: 'bg-red-50 text-red-700' },
  REFUNDED: { label: 'Estornado', classes: 'bg-gray-100 text-gray-700' },
  CANCELED: { label: 'Cancelado', classes: 'bg-gray-100 text-gray-600' },
};

export function InvoicesTable({
  invoices,
  loading = false,
}: InvoicesTableProps) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/10 text-brand">
          <Receipt className="h-4 w-4" />
        </span>
        <h3 className="text-base font-semibold text-gray-900">
          Histórico de faturas e cobranças
        </h3>
      </div>

      {loading ? (
        <p className="py-6 text-center text-xs text-gray-500">
          Carregando faturas...
        </p>
      ) : invoices.length === 0 ? (
        <p className="py-6 text-center text-xs text-gray-500">
          Nenhuma cobrança registrada até o momento.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500">
                <th className="py-2 pr-3 font-medium">Vencimento</th>
                <th className="py-2 pr-3 font-medium">Tipo</th>
                <th className="py-2 pr-3 font-medium">Valor</th>
                <th className="py-2 pr-3 font-medium">Meio</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 text-right font-medium">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {invoices.map((inv) => {
                const badge = STATUS_MAP[inv.status] ?? {
                  label: inv.status,
                  classes: 'bg-gray-100 text-gray-700',
                };
                const linkUrl = inv.invoiceUrl || inv.bankSlipUrl;

                return (
                  <tr key={inv.id} className="hover:bg-gray-50/60">
                    <td className="py-2.5 pr-3 text-gray-900">
                      {formatBillingDate(inv.dueDate)}
                    </td>
                    <td className="py-2.5 pr-3 text-gray-600">
                      {inv.kind === 'UPGRADE_PRORATION'
                        ? 'Upgrade (pró-rata)'
                        : 'Assinatura'}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold tabular-nums text-gray-900">
                      {formatCurrencyBrl(inv.value)}
                    </td>
                    <td className="py-2.5 pr-3 text-gray-600">
                      {inv.billingType ?? 'PIX / Boleto / Cartão'}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${badge.classes}`}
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
                          className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                        >
                          {inv.status === 'CONFIRMED' ||
                          inv.status === 'RECEIVED'
                            ? 'Recibo'
                            : 'Abrir fatura / 2ª via'}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-gray-400">—</span>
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
