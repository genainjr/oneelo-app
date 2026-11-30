'use client';

import { ExportShell } from '@/components/app/export-shell';
import { PlanRestrictedNotice, PlanUpgradeGate } from '@/components/app/plan-upgrade-gate';
import { useAuthUser } from '@/contexts/auth-user-context';
import { useExport } from '@/hooks/use-export';
import {
  PAYMENT_METHOD_LABELS,
  TRANSACTION_SOURCE_LABELS,
  TRANSACTION_STATUS_LABELS,
  TRANSACTION_TYPE_LABELS,
  currencyFormatter,
  dateFormatter,
  formatInstallmentLabel,
  useFinanceiroData,
} from '../financeiro-shared';

const ALL_FIELDS = [
  { key: 'date', label: 'Data' },
  { key: 'paidAt', label: 'Liquidação' },
  { key: 'type', label: 'Tipo' },
  { key: 'status', label: 'Status' },
  { key: 'source', label: 'Origem' },
  { key: 'installment', label: 'Parcela' },
  { key: 'description', label: 'Descrição' },
  { key: 'account', label: 'Conta' },
  { key: 'category', label: 'Categoria' },
  { key: 'evento', label: 'Evento' },
  { key: 'amount', label: 'Valor' },
  { key: 'paymentMethod', label: 'Pagamento' },
  { key: 'counterpartyName', label: 'Pessoa/fornecedor' },
  { key: 'payerName', label: 'Titular no comprovante' },
  { key: 'receipt', label: 'Comprovante' },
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
      if (field.key === 'date') return dateFormatter.format(new Date(transaction.date));
      if (field.key === 'paidAt') return transaction.paidAt ? dateFormatter.format(new Date(transaction.paidAt)) : '';
      if (field.key === 'type') return TRANSACTION_TYPE_LABELS[transaction.type] ?? transaction.type;
      if (field.key === 'status') return TRANSACTION_STATUS_LABELS[transaction.status] ?? transaction.status;
      if (field.key === 'source') return transaction.source ? (TRANSACTION_SOURCE_LABELS[transaction.source] ?? transaction.source) : 'Tesouraria';
      if (field.key === 'installment') return formatInstallmentLabel(transaction.installmentNumber, transaction.totalInstallments) ?? '';
      if (field.key === 'account') return transaction.account.name;
      if (field.key === 'category') return transaction.category.name;
      if (field.key === 'evento') return transaction.evento?.titulo ?? '';
      if (field.key === 'amount') return currencyFormatter.format(transaction.amount);
      if (field.key === 'paymentMethod') return transaction.paymentMethod ? PAYMENT_METHOD_LABELS[transaction.paymentMethod] : '';
      if (field.key === 'counterpartyName') return transaction.counterpartyName ?? '';
      if (field.key === 'payerName') return transaction.payerName ?? '';
      if (field.key === 'receipt') return transaction.hasReceipt ? (transaction.receiptFileName || 'Sim') : 'Não';
      return (transaction as unknown as Record<string, unknown>)[field.key] as string ?? '';
    },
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
            fallbackHref={currentUser?.role === 'BASIC' ? '/personal-panel' : '/dashboard'}
          />
        )}
      </div>
    );
  }

  return (
    <ExportShell
      title="Exportação Financeira"
      description="Selecione os campos e baixe o extrato financeiro em CSV."
      fields={ALL_FIELDS}
      loading={loadingUser || loadingPermission || loadingData}
      totalItems={transactions.length}
      selectedFields={exportHook.selectedFields}
      onToggleField={exportHook.toggleField}
      onSelectAll={exportHook.selectAll}
      onClear={exportHook.clearAll}
      onExport={exportHook.handleExport}
      error={permissionError || dataError || exportHook.error}
    />
  );
}
