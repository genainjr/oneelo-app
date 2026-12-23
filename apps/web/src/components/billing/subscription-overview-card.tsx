'use client';

import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Crown,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Users,
  Layers,
  UserCheck,
} from 'lucide-react';
import { formatBillingDate, formatCurrencyBrl } from '@/lib/billing';
import { getPlanLabel } from '@/lib/plans-catalog';
import type { SubscriptionSummary } from '@/types';

interface SubscriptionOverviewCardProps {
  summary: SubscriptionSummary;
  missingContractFields?: Array<'cnpj' | 'address' | 'representativeCpf'>;
  downloadingPdf?: boolean;
  onDownloadContractPdf: () => void;
  onCancelClick: () => void;
  onUndoCancelClick: () => void;
  actionLoading?: boolean;
}

function getStatusBadge(summary: SubscriptionSummary) {
  const subStatus = summary.subscription?.status;
  if (summary.statusAssinatura === 'SUSPENSA' || subStatus === 'SUSPENDED') {
    return {
      label: 'Suspensa por inadimplência',
      classes: 'bg-red-50 text-red-700 border-red-200',
    };
  }
  if (subStatus === 'OVERDUE') {
    return {
      label: 'Pagamento em atraso (carência)',
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  if (subStatus === 'PENDING_PAYMENT') {
    return {
      label: 'Aguardando pagamento',
      classes: 'bg-blue-50 text-blue-700 border-blue-200',
    };
  }
  if (summary.subscription?.cancelAtPeriodEnd || subStatus === 'CANCELED') {
    return {
      label: 'Cancelamento agendado',
      classes: 'bg-gray-100 text-gray-700 border-gray-200',
    };
  }
  return {
    label: 'Ativa',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
}

function UsageBar({
  label,
  current,
  max,
  icon: Icon,
}: {
  label: string;
  current: number;
  max: number | null;
  icon: typeof Users;
}) {
  const pct = max ? Math.min(100, Math.round((current / max) * 100)) : 0;
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 font-medium text-gray-600">
          <Icon className="h-3.5 w-3.5 text-gray-500" />
          {label}
        </span>
        <span className="font-semibold tabular-nums text-gray-900">
          {current} / {max ?? 'Ilimitado'}
        </span>
      </div>
      {max !== null ? (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
          <div
            className={`h-full rounded-full transition-all ${
              pct >= 90 ? 'bg-amber-500' : 'bg-brand'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : (
        <p className="text-[11px] font-medium text-emerald-700">Sem limite neste plano</p>
      )}
    </div>
  );
}

export function SubscriptionOverviewCard({
  summary,
  missingContractFields = [],
  downloadingPdf = false,
  onDownloadContractPdf,
  onCancelClick,
  onUndoCancelClick,
  actionLoading = false,
}: SubscriptionOverviewCardProps) {
  const badge = getStatusBadge(summary);
  const sub = summary.subscription;
  const planName = getPlanLabel(summary.effectivePlano);
  const cycleLabel =
    sub?.billingCycle === 'ANUAL'
      ? (sub.installmentCount ?? 1) > 1
        ? `Anual (${sub.installmentCount}x no cartão)`
        : 'Anual'
      : sub?.billingCycle === 'MENSAL'
        ? 'Mensal'
        : '—';
  const hasNoAutoRenewal =
    sub?.hasAutoRenewal === false || (sub?.installmentCount ?? 1) > 1;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand/10 text-brand">
            <Crown className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
              Plano atual
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-gray-900">{planName}</h2>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.classes}`}
              >
                {badge.label}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={onDownloadContractPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50 disabled:opacity-50"
          >
            {downloadingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Baixar Contrato (PDF)
          </button>

          {summary.pendingInvoice?.invoiceUrl && (
            <a
              href={summary.pendingInvoice.invoiceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-brand-foreground shadow-sm transition hover:opacity-90"
            >
              Pagar fatura ({formatCurrencyBrl(summary.pendingInvoice.value)})
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}

          {sub &&
            summary.onlineEnabled &&
            sub.status !== 'ENDED' &&
            (sub.cancelAtPeriodEnd ? (
              <button
                type="button"
                disabled={actionLoading}
                onClick={onUndoCancelClick}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Desfazer cancelamento
              </button>
            ) : (
              sub.status === 'ACTIVE' && (
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={onCancelClick}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  Cancelar assinatura
                </button>
              )
            ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
        <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
          <CheckCircle2 className="h-4 w-4 text-brand" />
          <div>
            <span className="text-gray-500">Ciclo: </span>
            <strong className="text-gray-900">{cycleLabel}</strong>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
          <CalendarClock className="h-4 w-4 text-brand" />
          <div>
            <span className="text-gray-500">
              {sub?.cancelAtPeriodEnd
                ? 'Acesso pago até: '
                : hasNoAutoRenewal
                  ? 'Vigência até (sem renovação automática): '
                  : 'Próxima renovação: '}
            </span>
            <strong className="text-gray-900">
              {formatBillingDate(sub?.currentPeriodEnd ?? sub?.nextDueDate)}
            </strong>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
          {sub?.scheduledPlano ? (
            <>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <div>
                <span className="text-gray-500">Agendado: </span>
                <strong className="text-gray-900">
                  {getPlanLabel(sub.scheduledPlano)} (
                  {sub.scheduledCycle === 'ANUAL' ? 'Anual' : 'Mensal'})
                </strong>
              </div>
            </>
          ) : (
            <>
              <ShieldAlert className="h-4 w-4 text-gray-500" />
              <div>
                <span className="text-gray-500">Contrato: </span>
                <strong className="text-gray-900">{summary.contractVersion}</strong>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <UsageBar
          label="Membros ativos"
          current={summary.usage.activeMembers}
          max={summary.usage.maxActiveMembers}
          icon={Users}
        />
        <UsageBar
          label="Gestores (ADMIN + STAFF)"
          current={summary.usage.adminStaffUsers}
          max={summary.usage.maxAdminStaffUsers}
          icon={UserCheck}
        />
        <UsageBar
          label="Ministérios ativos"
          current={summary.usage.activeMinistries}
          max={summary.usage.maxActiveMinistries}
          icon={Layers}
        />
      </div>

      {missingContractFields.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
          <span>
            Para emitir o contrato em PDF completo, informe os dados pendentes da igreja (
            {[
              missingContractFields.includes('cnpj') && 'CNPJ',
              missingContractFields.includes('address') && 'endereço',
              missingContractFields.includes('representativeCpf') &&
                'CPF do representante legal',
            ]
              .filter(Boolean)
              .join(', ')}
            ).
          </span>
          <a
            href="#dados-cobranca"
            className="font-semibold text-amber-950 underline hover:opacity-80"
          >
            Completar dados abaixo
          </a>
        </div>
      )}
    </div>
  );
}
