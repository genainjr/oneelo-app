import { api } from '@/lib/api';
import type {
  BillingContractStatus,
  BillingCycle,
  BillingInvoice,
  BillingProfile,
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
}): Promise<BillingProfile> {
  return api.put<BillingProfile>('/api/billing/profile', input);
}

export async function getBillingContractStatus(
  cycle: BillingCycle,
): Promise<BillingContractStatus> {
  return api.get<BillingContractStatus>(`/api/billing/contract?cycle=${cycle}`);
}

export async function startBillingCheckout(input: {
  plano: Plano;
  ciclo: BillingCycle;
  acceptContract: boolean;
  contractVersion: string;
}): Promise<{ subscriptionId: string; invoiceUrl: string | null }> {
  return api.post('/api/billing/checkout', input);
}

export async function changeBillingPlan(input: {
  plano: Plano;
  ciclo: BillingCycle;
  acceptContract?: boolean;
  contractVersion?: string;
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
