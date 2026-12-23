import { api } from '@/lib/api';
import type {
  BillingContractStatus,
  BillingCycle,
  BillingInvoice,
  BillingProfile,
  ContractDocumentPreview,
  Plano,
  SubscriptionSummary,
} from '@/types';

export * from './billing-utils';

export async function getSubscriptionSummary(): Promise<SubscriptionSummary> {
  return api.get<SubscriptionSummary>('/api/billing/subscription');
}

export async function listBillingInvoices(
  page = 1,
  limit = 10,
): Promise<{ items: BillingInvoice[]; total: number; page: number; limit: number }> {
  return api.get(`/api/billing/invoices?page=${page}&limit=${limit}`);
}

export async function getBillingProfile(): Promise<BillingProfile | null> {
  return api.get<BillingProfile | null>('/api/billing/profile');
}

export async function upsertBillingProfile(input: {
  document: string;
  legalName: string;
  billingEmail: string;
  phone?: string;
  address?: string;
  legalRepresentativeName?: string;
  legalRepresentativeCpf?: string;
}): Promise<BillingProfile> {
  return api.put<BillingProfile>('/api/billing/profile', input);
}

export async function getBillingContractStatus(
  cycle: BillingCycle,
): Promise<BillingContractStatus> {
  return api.get<BillingContractStatus>(`/api/billing/contract?cycle=${cycle}`);
}

export async function getBillingContractPreview(): Promise<ContractDocumentPreview> {
  return api.get<ContractDocumentPreview>('/api/billing/contract/preview');
}

export async function downloadBillingContractPdf(): Promise<void> {
  const response = await fetch('/api/billing/contract/pdf', {
    method: 'GET',
    credentials: 'include',
  });

  if (!response.ok) {
    throw new Error('Não foi possível gerar o PDF do contrato.');
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = /filename="?([^"]+)"?/.exec(disposition);
  const filename = match?.[1] || 'contrato-one-elo.pdf';

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function startBillingCheckout(input: {
  plano: Plano;
  ciclo: BillingCycle;
  acceptContract: boolean;
  contractVersion: string;
  installmentCount?: number;
}): Promise<{ subscriptionId: string; invoiceUrl: string | null }> {
  return api.post('/api/billing/checkout', input);
}

export async function changeBillingPlan(input: {
  plano: Plano;
  ciclo: BillingCycle;
  acceptContract?: boolean;
  contractVersion?: string;
  installmentCount?: number;
}): Promise<{
  mode: 'PRORATION_CHARGE' | 'PENDING_UPDATED' | 'IMMEDIATE' | 'SCHEDULED';
  chargeAmount?: number;
  invoiceUrl?: string | null;
  effectiveAt?: string | null;
}> {
  return api.post('/api/billing/change-plan', input);
}

export async function cancelBillingSubscription(): Promise<{
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
}> {
  return api.post('/api/billing/cancel', {});
}

export async function undoCancelBillingSubscription(): Promise<{
  cancelAtPeriodEnd: boolean;
}> {
  return api.post('/api/billing/cancel/undo', {});
}
