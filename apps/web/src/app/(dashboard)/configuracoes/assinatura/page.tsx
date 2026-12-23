'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuthUser } from '@/contexts/auth-user-context';
import { PageHeader } from '@/components/app/page-header';
import {
  cancelBillingSubscription,
  changeBillingPlan,
  downloadBillingContractPdf,
  getBillingContractPreview,
  getBillingContractStatus,
  getBillingProfile,
  getSubscriptionSummary,
  listBillingInvoices,
  startBillingCheckout,
  undoCancelBillingSubscription,
} from '@/lib/billing';
import { SubscriptionOverviewCard } from '@/components/billing/subscription-overview-card';
import { PlanSelector } from '@/components/billing/plan-selector';
import { BillingProfileForm } from '@/components/billing/billing-profile-form';
import { ContractAcceptanceDialog } from '@/components/billing/contract-acceptance-dialog';
import { InvoicesTable } from '@/components/billing/invoices-table';
import { CancelSubscriptionDialog } from '@/components/billing/cancel-subscription-dialog';
import type {
  BillingCycle,
  BillingInvoice,
  BillingProfile,
  ContractDocumentPreview,
  Plano,
  SubscriptionSummary,
} from '@/types';

export default function AssinaturaConfiguracaoPage() {
  const { user, loadingUser: authLoading, refreshUser: refreshSession } = useAuthUser();
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialCycleParam = searchParams.get('ciclo');
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>(
    initialCycleParam === 'MENSAL' ? 'MENSAL' : 'ANUAL',
  );
  const [summary, setSummary] = useState<SubscriptionSummary | null>(null);
  const [profile, setProfile] = useState<BillingProfile | null>(null);
  const [contractPreview, setContractPreview] =
    useState<ContractDocumentPreview | null>(null);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [loadingPlan, setLoadingPlan] = useState<Plano | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [contractModal, setContractModal] = useState<{
    open: boolean;
    plano: Plano | null;
    cycle: BillingCycle;
    installmentCount: number;
    mode: 'CHECKOUT' | 'CHANGE';
  }>({
    open: false,
    plano: null,
    cycle: 'ANUAL',
    installmentCount: 1,
    mode: 'CHECKOUT',
  });
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

  const prevEffectivePlanoRef = useRef<Plano | null>(null);
  const hadPendingPaymentRef = useRef<boolean>(false);

  const tenantSlug = user?.tenant?.slug;

  const loadData = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [subData, profData, invData, previewData] = await Promise.all([
        getSubscriptionSummary(),
        getBillingProfile(),
        listBillingInvoices(1, 15),
        getBillingContractPreview().catch(() => null),
      ]);

      const isNowPending =
        subData.subscription?.status === 'PENDING_PAYMENT' ||
        Boolean(subData.pendingInvoice);

      if (
        hadPendingPaymentRef.current &&
        !isNowPending &&
        subData.subscription?.status === 'ACTIVE'
      ) {
        setFeedback({
          type: 'success',
          text: 'Pagamento confirmado! Seu plano foi ativado com sucesso.',
        });
        refreshSession().catch(() => undefined);
      }
      hadPendingPaymentRef.current = isNowPending;

      if (
        prevEffectivePlanoRef.current &&
        prevEffectivePlanoRef.current !== subData.effectivePlano
      ) {
        // Revalida sessão e cache do site público quando o plano efetivo mudar
        refreshSession().catch(() => undefined);
        if (tenantSlug) {
          fetch('/api/site/revalidate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slug: tenantSlug }),
          }).catch(() => undefined);
        }
      }
      prevEffectivePlanoRef.current = subData.effectivePlano;

      setSummary(subData);
      setProfile(profData);
      setContractPreview(previewData);
      setInvoices(invData.items);
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Erro ao carregar dados da assinatura.',
      });
    } finally {
      setLoading(false);
    }
  }, [refreshSession, tenantSlug]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== 'ADMIN') {
      router.replace('/dashboard');
      return;
    }
    Promise.resolve().then(() => loadData());
  }, [authLoading, user, router, loadData]);

  // Atualiza automaticamente ao retornar da aba do Asaas e faz polling curto enquanto houver cobrança pendente
  const hasPendingCharge =
    summary?.subscription?.status === 'PENDING_PAYMENT' ||
    Boolean(summary?.pendingInvoice);

  useEffect(() => {
    if (authLoading || user?.role !== 'ADMIN') return;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void loadData(false);
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const intervalId = hasPendingCharge
      ? setInterval(() => {
          void loadData(false);
        }, 4000)
      : null;

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      if (intervalId) clearInterval(intervalId);
    };
  }, [authLoading, user?.role, hasPendingCharge, loadData]);

  const handleSelectPlan = async (
    plano: Plano,
    cycle: BillingCycle,
    installmentCount = 1,
  ) => {
    setFeedback(null);
    if (!profile) {
      setFeedback({
        type: 'error',
        text: 'Preencha e salve os Dados de Cobrança (CPF/CNPJ, razão social e e-mail) antes de continuar.',
      });
      return;
    }

    const currentSub = summary?.subscription;
    const isNewCheckout =
      !currentSub ||
      currentSub.status === 'ENDED' ||
      currentSub.status === 'CANCELED';

    if (isNewCheckout) {
      setContractModal({
        open: true,
        plano,
        cycle,
        installmentCount,
        mode: 'CHECKOUT',
      });
      return;
    }

    if (cycle === 'ANUAL' && currentSub.billingCycle !== 'ANUAL') {
      const contract = await getBillingContractStatus('ANUAL').catch(() => ({
        accepted: false,
      }));
      if (!contract.accepted) {
        setContractModal({
          open: true,
          plano,
          cycle,
          installmentCount,
          mode: 'CHANGE',
        });
        return;
      }
    }

    await executePlanChange(plano, cycle, false, installmentCount);
  };

  const executePlanChange = async (
    plano: Plano,
    cycle: BillingCycle,
    acceptContract: boolean,
    installmentCount = 1,
  ) => {
    setLoadingPlan(plano);
    try {
      const res = await changeBillingPlan({
        plano,
        ciclo: cycle,
        acceptContract,
        contractVersion: summary?.contractVersion,
        installmentCount,
      });

      if (
        (res.mode === 'PRORATION_CHARGE' || res.mode === 'PENDING_UPDATED') &&
        res.invoiceUrl
      ) {
        setFeedback({
          type: 'success',
          text:
            res.mode === 'PENDING_UPDATED'
              ? 'Cobrança atualizada! Conclua o pagamento na fatura aberta para ativar o plano.'
              : 'Cobrança da diferença gerada! Conclua o pagamento na fatura aberta para liberar o upgrade.',
        });
        window.open(res.invoiceUrl, '_blank', 'noopener,noreferrer');
      } else if (res.mode === 'SCHEDULED') {
        setFeedback({
          type: 'success',
          text: 'Alteração agendada para a próxima renovação.',
        });
        document
          .querySelector('[data-dashboard-scroll-container]')
          ?.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setFeedback({
          type: 'success',
          text: 'Plano atualizado com sucesso!',
        });
        document
          .querySelector('[data-dashboard-scroll-container]')
          ?.scrollTo({ top: 0, behavior: 'smooth' });
      }
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao alterar plano.',
      });
    } finally {
      setLoadingPlan(null);
    }
  };

  const handleConfirmContract = async () => {
    if (!contractModal.plano) return;
    setActionLoading(true);
    try {
      if (contractModal.mode === 'CHECKOUT') {
        const res = await startBillingCheckout({
          plano: contractModal.plano,
          ciclo: contractModal.cycle,
          acceptContract: true,
          contractVersion: summary?.contractVersion ?? '2026-12-v1',
          installmentCount: contractModal.installmentCount,
        });
        setContractModal((prev) => ({ ...prev, open: false }));
        if (res.invoiceUrl) {
          window.open(res.invoiceUrl, '_blank', 'noopener,noreferrer');
        }
        setFeedback({
          type: 'success',
          text:
            contractModal.installmentCount > 1
              ? `Cobrança anual em ${contractModal.installmentCount}x no cartão criada! Conclua o pagamento na fatura aberta.`
              : 'Assinatura criada! Conclua o pagamento via PIX, Boleto ou Cartão na fatura aberta.',
        });
        await loadData();
      } else {
        setContractModal((prev) => ({ ...prev, open: false }));
        await executePlanChange(
          contractModal.plano,
          contractModal.cycle,
          true,
          contractModal.installmentCount,
        );
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao iniciar checkout.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmCancel = async () => {
    setActionLoading(true);
    try {
      await cancelBillingSubscription();
      setCancelModalOpen(false);
      setFeedback({
        type: 'success',
        text: 'Cancelamento agendado para o fim do ciclo vigente.',
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao cancelar assinatura.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleUndoCancel = async () => {
    setActionLoading(true);
    try {
      await undoCancelBillingSubscription();
      setFeedback({
        type: 'success',
        text: 'Cancelamento desfeito! Sua assinatura continua ativa.',
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao desfazer cancelamento.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleDownloadContractPdf = async () => {
    setDownloadingPdf(true);
    try {
      await downloadBillingContractPdf();
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Erro ao baixar o contrato em PDF.',
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (authLoading || (!user && loading)) {
    return (
      <div className="p-6 text-sm text-muted-foreground">Carregando...</div>
    );
  }

  if (user?.role !== 'ADMIN') {
    return null;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-24">
      <PageHeader
        title="Plano & Assinatura"
        description="Gerencie seu plano, dados de cobrança, faturas e contrato do One Elo."
      />

      {feedback && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border p-3.5 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          {feedback.type === 'success' && (
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadContractPdf}
              className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100/60 disabled:opacity-50"
            >
              {downloadingPdf ? 'Gerando PDF...' : 'Baixar Contrato (PDF)'}
            </button>
          )}
        </div>
      )}

      {loading || !summary ? (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-xs text-gray-500 shadow-sm">
          Carregando informações da assinatura...
        </div>
      ) : (
        <>
          <SubscriptionOverviewCard
            summary={summary}
            missingContractFields={contractPreview?.missingFields ?? []}
            downloadingPdf={downloadingPdf}
            onDownloadContractPdf={handleDownloadContractPdf}
            onCancelClick={() => setCancelModalOpen(true)}
            onUndoCancelClick={handleUndoCancel}
            actionLoading={actionLoading}
          />

          <PlanSelector
            summary={summary}
            selectedCycle={selectedCycle}
            onCycleChange={setSelectedCycle}
            onSelectPlan={handleSelectPlan}
            loadingPlan={loadingPlan}
          />

          <BillingProfileForm
            key={profile?.id ?? 'new'}
            profile={profile}
            defaultLegalName={user?.tenant?.nome ?? ''}
            defaultEmail={user?.email ?? ''}
            onSaved={(saved) => {
              setProfile(saved);
              loadData();
            }}
          />

          <InvoicesTable invoices={invoices} />
        </>
      )}

      <ContractAcceptanceDialog
        open={contractModal.open}
        plano={contractModal.plano}
        cycle={contractModal.cycle}
        installmentCount={contractModal.installmentCount}
        contractVersion={summary?.contractVersion}
        loading={actionLoading}
        onClose={() => setContractModal((prev) => ({ ...prev, open: false }))}
        onConfirm={handleConfirmContract}
      />

      <CancelSubscriptionDialog
        open={cancelModalOpen}
        currentPeriodEnd={summary?.subscription?.currentPeriodEnd}
        loading={actionLoading}
        onClose={() => setCancelModalOpen(false)}
        onConfirm={handleConfirmCancel}
      />
    </div>
  );
}
