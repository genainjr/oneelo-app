export const BILLING_PROVIDER = Symbol('BILLING_PROVIDER');

export type ProviderCycle = 'MONTHLY' | 'YEARLY';

export type BillingEventType =
  | 'PAYMENT_CREATED'
  | 'PAYMENT_CONFIRMED'
  | 'PAYMENT_RECEIVED'
  | 'PAYMENT_OVERDUE'
  | 'PAYMENT_DELETED'
  | 'PAYMENT_REFUNDED'
  | 'SUBSCRIPTION_DELETED'
  | 'SUBSCRIPTION_INACTIVATED'
  | 'UNKNOWN';

export interface ProviderPayment {
  providerPaymentId: string;
  providerSubscriptionId?: string;
  value: number;
  dueDate: Date;
  status: string;
  billingType?: string;
  invoiceUrl?: string;
  bankSlipUrl?: string;
  paidAt?: Date;
  externalReference?: string;
}

export interface NormalizedBillingWebhookEvent {
  eventId: string;
  eventType: BillingEventType;
  subscriptionId?: string;
  payment?: ProviderPayment;
}

export interface BillingProvider {
  upsertCustomer(input: {
    existingCustomerId?: string | null;
    name: string;
    cpfCnpj: string;
    email: string;
    phone?: string | null;
    externalReference: string;
  }): Promise<{ customerId: string }>;

  createSubscription(input: {
    customerId: string;
    value: number;
    nextDueDate: string;
    cycle: ProviderCycle;
    description: string;
    externalReference: string;
  }): Promise<{ subscriptionId: string; status: string }>;

  updateSubscription(
    subscriptionId: string,
    input: {
      value?: number;
      cycle?: ProviderCycle;
      nextDueDate?: string;
      updatePendingPayments?: boolean;
      description?: string;
    },
  ): Promise<void>;

  cancelSubscription(subscriptionId: string): Promise<void>;

  cancelPayment?(paymentId: string): Promise<void>;

  listSubscriptionPayments(subscriptionId: string): Promise<ProviderPayment[]>;

  createOneOffCharge(input: {
    customerId: string;
    value: number;
    dueDate: string;
    description: string;
    externalReference: string;
  }): Promise<ProviderPayment>;

  createInstallmentCharge(input: {
    customerId: string;
    totalValue: number;
    installmentCount: number;
    dueDate: string;
    description: string;
    externalReference: string;
  }): Promise<ProviderPayment>;

  getPayment(paymentId: string): Promise<ProviderPayment>;

  verifyWebhook(headers: Record<string, string | string[] | undefined>): boolean;

  parseWebhookEvent(body: unknown): NormalizedBillingWebhookEvent;
}
