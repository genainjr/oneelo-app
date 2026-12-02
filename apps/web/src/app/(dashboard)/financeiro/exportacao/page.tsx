'use client';

import { ExportField, ExportShell } from '@/components/app/export-shell';
import { PlanRestrictedNotice, PlanUpgradeGate } from '@/components/app/plan-upgrade-gate';
import { useAuthUser } from '@/contexts/auth-user-context';
import { useExport } from '@/hooks/use-export';
import { toExportDateValue } from '@/lib/export-formatters';
import {
  PAYMENT_METHOD_LABELS,
  TRANSACTION_SOURCE_LABELS,
  TRANSACTION_STATUS_LABELS,
  TRANSACTION_TYPE_LABELS,
  currencyFormatter,
  formatInstallmentLabel,
  useFinanceiroData,
} from '../financeiro-shared';

const ALL_FIELDS: ExportField[] = [
  { key: 'date', label: 'Data', type: 'date' },
  { key: 'paidAt', label: 'Liquidação', type: 'date' },
  { key: 'type', label: 'Tipo', type: 'text' },
  { key: 'status', label: 'Status', type: 'text' },
  { key: 'source', label: 'Origem', type: 'text' },
  { key: 'installment', label: 'Parcela', type: 'text' },
  { key: 'description', label: 'Descrição', type: 'text' },
  { key: 'account', label: 'Conta', type: 'text' },
  { key: 'category', label: 'Categoria', type: 'text' },
  { key: 'evento', label: 'Evento', type: 'text' },
  { key: 'amount', label: 'Valor', type: 'currency' },
  { key: 'paymentMethod', label: 'Pagamento', type: 'text' },
  { key: 'counterpartyName', label: 'Pessoa/fornecedor', type: 'text' },
  { key: 'payerName', label: 'Titular no comprovante', type: 'text' },
  { key: 'receipt', label: 'Comprovante', type: 'text' },
];

export default function FinanceiroExportacaoPage() {
  const { user: currentUser, loadingUser } = useAuthUser();
  const financePlanAllowed = Boolean(
    !loadingUser &&
      currentUser &&
      (currentUser.tenant?.planCapabilities?.financeiro ?? true),
  );
  const financePlanBlocked = Boolean(
    !loadingUser &&
      currentUser?.tenant?.planCapabilities &&
      !currentUser.tenant.planCapabilities.financeiro,
  );
  const {
    loadingPermission,
    loadingData,
    permissionError,
    dataError,
    transactions,
  } = useFinanceiroData({ limit: 500 }, { enabled: financePlanAllowed });

  const exportHook = useExport(
    ALL_FIELDS,
    transactions,
    'financeiro',
    (transaction, field) => {
      if (field.key === 'date') {
        return toExportDateValue(transaction.date, 'civil');
      }
      if (field.key === 'paidAt') {
        return toExportDateValue(transaction.paidAt, 'civil');
      }
      if (field.key === 'type') {
        return TRANSACTION_TYPE_LABELS[transaction.type] ?? transaction.type;
      }
      if (field.key === 'status') {
        return TRANSACTION_STATUS_LABELS[transaction.status] ?? transaction.status;
      }
      if (field.key === 'source') {
        return transaction.source
          ? (TRANSACTION_SOURCE_LABELS[transaction.source] ?? transaction.source)
          : 'Tesouraria';
      }
      if (field.key === 'installment') {
        return (
          formatInstallmentLabel(
            transaction.installmentNumber,
            transaction.totalInstallments,
          ) ?? ''
        );
      }
      if (field.key === 'account') return transaction.account.name;
      if (field.key === 'category') return transaction.category.name;
      if (field.key === 'evento') return transaction.evento?.titulo ?? '';
      if (field.key === 'amount') {
        const numericAmount = Math.abs(Number(transaction.amount));
        return {
          csv: currencyFormatter.format(numericAmount),
          xlsx: Number.isFinite(numericAmount) ? numericAmount : null,
        };
      }
      if (field.key === 'paymentMethod') {
        return transaction.paymentMethod
          ? PAYMENT_METHOD_LABELS[transaction.paymentMethod]
          : '';
      }
      if (field.key === 'counterpartyName') {
        return transaction.counterpartyName ?? '';
      }
      if (field.key === 'payerName') return transaction.payerName ?? '';
      if (field.key === 'receipt') {
        return transaction.hasReceipt
          ? transaction.receiptFileName || 'Sim'
          : 'Não';
      }
      return (
        ((transaction as unknown as Record<string, unknown>)[
          field.key
        ] as string) ?? ''
      );
    },
    { sheetName: 'Financeiro' },
  );

  if (financePlanBlocked) {
    return (
      <div className="p-4 sm:p-6">
        {currentUser?.role === 'ADMIN' ? (
          <PlanUpgradeGate
            feature="financeiro"
            currentPlan={currentUser.tenant?.plano}
            tenantName={currentUser.tenant?.nome}
          />
        ) : (
          <PlanRestrictedNotice
            fallbackHref={
              currentUser?.role === 'BASIC' ? '/personal-panel' : '/dashboard'
            }
          />
        )}
      </div>
    );
  }

  return (
    <ExportShell
      title="Exportação Financeira"
      description="Selecione os campos e baixe o extrato financeiro em CSV ou Excel (.xlsx)."
      fields={ALL_FIELDS}
      loading={loadingUser || loadingPermission || loadingData}
      totalItems={transactions.length}
      selectedFields={exportHook.selectedFields}
      onToggleField={exportHook.toggleField}
      onSelectAll={exportHook.selectAll}
      onClear={exportHook.clearAll}
      format={exportHook.format}
      onFormatChange={exportHook.setFormat}
      exporting={exportHook.exporting}
      onExport={exportHook.handleExport}
      error={permissionError || dataError || exportHook.error}
    />
  );
}
