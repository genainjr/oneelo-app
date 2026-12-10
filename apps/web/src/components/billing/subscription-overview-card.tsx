'use client';

import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Crown,
  ExternalLink,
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
  onCancelClick: () => void;
  onUndoCancelClick: () => void;
  actionLoading?: boolean;
}

function getStatusBadge(summary: SubscriptionSummary) {
  const subStatus = summary.subscription?.status;
  if (summary.statusAssinatura === 'SUSPENSA' || subStatus === 'SUSPENDED') {
    return {
      label: 'Suspensa por inadimplência',
      classes: 'bg-red-100 text-red-700 border-red-200',
    };
  }
  if (subStatus === 'OVERDUE') {
    return {
      label: 'Pagamento em atraso (carência)',
      classes: 'bg-amber-100 text-amber-800 border-amber-200',
    };
  }
  if (subStatus === 'PENDING_PAYMENT') {
    return {
      label: 'Aguardando pagamento',
      classes: 'bg-blue-100 text-blue-700 border-blue-200',
    };
  }
  if (summary.subscription?.cancelAtPeriodEnd || subStatus === 'CANCELED') {
    return {
      label: 'Cancelamento agendado',
      classes: 'bg-slate-100 text-slate-700 border-slate-200',
    };
  }
  return {
    label: 'Ativa',
    classes: 'bg-emerald-100 text-emerald-700 border-emerald-200',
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
    <div className="rounded-xl border border-border bg-muted/30 p-3">
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
          <Icon className="h-3.5 w-3.5" />
          {label}
        </span>
        <span className="font-semibold text-foreground">
          {current} / {max ?? 'Ilimitado'}
        </span>
      </div>
      {max !== null ? (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={`h-full rounded-full transition-all ${
              pct >= 90 ? 'bg-amber-500' : 'bg-primary'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : (
        <p className="text-[11px] text-emerald-600">Sem limite neste plano</p>
      )}
    </div>
  );
}

export function SubscriptionOverviewCard({
  summary,
  onCancelClick,
  onUndoCancelClick,
  actionLoading = false,
}: SubscriptionOverviewCardProps) {
  const badge = getStatusBadge(summary);
  const sub = summary.subscription;
  const planName = getPlanLabel(summary.effectivePlano);
  const cycleLabel =
    sub?.billingCycle === 'ANUAL'
      ? 'Anual'
      : sub?.billingCycle === 'MENSAL'
        ? 'Mensal'
        : '—';

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Crown className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Plano atual
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-foreground">{planName}</h2>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.classes}`}
                >
                  {badge.label}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {summary.pendingInvoice?.invoiceUrl && (
            <a
              href={summary.pendingInvoice.invoiceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-90"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  Cancelar assinatura
                </button>
              )
            ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
        <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2">
          <CheckCircle2 className="h-4 w-4 text-primary" />
          <div>
            <span className="text-muted-foreground">Ciclo: </span>
            <strong className="text-foreground">{cycleLabel}</strong>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2">
          <CalendarClock className="h-4 w-4 text-primary" />
          <div>
            <span className="text-muted-foreground">
              {sub?.cancelAtPeriodEnd ? 'Acesso pago até: ' : 'Próxima renovação: '}
            </span>
            <strong className="text-foreground">
              {formatBillingDate(sub?.currentPeriodEnd ?? sub?.nextDueDate)}
            </strong>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2">
          {sub?.scheduledPlano ? (
            <>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <div>
                <span className="text-muted-foreground">Agendado: </span>
                <strong className="text-foreground">
                  {getPlanLabel(sub.scheduledPlano)} ({sub.scheduledCycle === 'ANUAL' ? 'Anual' : 'Mensal'})
                </strong>
              </div>
            </>
          ) : (
            <>
              <ShieldAlert className="h-4 w-4 text-muted-foreground" />
              <div>
                <span className="text-muted-foreground">Contrato: </span>
                <strong className="text-foreground">{summary.contractVersion}</strong>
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
    </div>
  );
}
