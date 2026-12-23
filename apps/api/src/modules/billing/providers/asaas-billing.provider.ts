import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import type {
  BillingEventType,
  BillingProvider,
  NormalizedBillingWebhookEvent,
  ProviderCycle,
  ProviderPayment,
} from './billing-provider.interface';

interface AsaasPaymentPayload {
  id: string;
  subscription?: string;
  value: number | string;
  dueDate: string;
  status: string;
  billingType?: string;
  invoiceUrl?: string;
  bankSlipUrl?: string;
  paymentDate?: string;
  confirmedDate?: string;
  clientPaymentDate?: string;
  externalReference?: string;
}

const KNOWN_EVENTS = new Set<BillingEventType>([
  'PAYMENT_CREATED',
  'PAYMENT_CONFIRMED',
  'PAYMENT_RECEIVED',
  'PAYMENT_OVERDUE',
  'PAYMENT_DELETED',
  'PAYMENT_REFUNDED',
  'SUBSCRIPTION_DELETED',
  'SUBSCRIPTION_INACTIVATED',
]);

@Injectable()
export class AsaasBillingProvider implements BillingProvider {
  private readonly logger = new Logger(AsaasBillingProvider.name);
  private readonly timeoutMs = 15_000;

  constructor(private readonly configService: ConfigService) {}

  private getBaseUrl(): string {
    return (
      this.configService.get<string>('ASAAS_API_URL')?.trim() ||
      'https://api-sandbox.asaas.com/v3'
    ).replace(/\/+$/, '');
  }

  private getApiKey(): string {
    const key = this.configService.get<string>('ASAAS_API_KEY')?.trim();
    if (!key) {
      throw new BadGatewayException(
        'Gateway de cobrança não configurado (ASAAS_API_KEY ausente).',
      );
    }
    return key;
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<T> {
    const url = `${this.getBaseUrl()}${path}`;
    const apiKey = this.getApiKey();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        method,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          access_token: apiKey,
          'User-Agent': 'OneElo-Billing/1.0',
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      if (!response.ok) {
        const raw = await response.text().catch(() => '');
        const detail = this.extractErrorDescription(raw);
        this.logger.warn(
          `Erro Asaas ${method} ${path} -> HTTP ${response.status}: ${detail}`,
        );
        throw new BadGatewayException(
          `Falha ao comunicar com o gateway de pagamento (${response.status}): ${detail}`,
        );
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof BadGatewayException) {
        throw error;
      }
      this.logger.error(
        `Erro de rede ao chamar Asaas ${method} ${path}: ${(error as Error).message}`,
      );
      throw new BadGatewayException(
        'Não foi possível conectar ao gateway de pagamento no momento.',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private extractErrorDescription(raw: string): string {
    try {
      const parsed = JSON.parse(raw) as {
        errors?: Array<{ description?: string }>;
      };
      const first = parsed.errors?.[0]?.description;
      if (first) return first;
    } catch {
      // ignora payload não JSON
    }
    return raw ? raw.slice(0, 180) : 'erro inesperado';
  }

  private parseAsaasDate(raw?: string): Date | undefined {
    if (!raw) return undefined;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      return new Date(`${raw}T12:00:00.000Z`);
    }
    return new Date(raw);
  }

  private mapPayment(p: AsaasPaymentPayload): ProviderPayment {
    const paidStr = p.paymentDate || p.confirmedDate || p.clientPaymentDate;
    return {
      providerPaymentId: p.id,
      providerSubscriptionId: p.subscription || undefined,
      value: Number(p.value),
      dueDate: this.parseAsaasDate(p.dueDate) ?? new Date(),
      status: p.status,
      billingType: p.billingType || undefined,
      invoiceUrl: p.invoiceUrl || undefined,
      bankSlipUrl: p.bankSlipUrl || undefined,
      paidAt: this.parseAsaasDate(paidStr),
      externalReference: p.externalReference || undefined,
    };
  }

  async upsertCustomer(input: {
    existingCustomerId?: string | null;
    name: string;
    cpfCnpj: string;
    email: string;
    phone?: string | null;
    externalReference: string;
  }): Promise<{ customerId: string }> {
    const payload = {
      name: input.name,
      cpfCnpj: input.cpfCnpj,
      email: input.email,
      ...(input.phone ? { mobilePhone: input.phone } : {}),
      externalReference: input.externalReference,
      notificationDisabled: false,
    };

    if (input.existingCustomerId) {
      const updated = await this.request<{ id: string }>(
        'PUT',
        `/customers/${input.existingCustomerId}`,
        payload,
      );
      return { customerId: updated.id || input.existingCustomerId };
    }

    const created = await this.request<{ id: string }>(
      'POST',
      '/customers',
      payload,
    );
    return { customerId: created.id };
  }

  async createSubscription(input: {
    customerId: string;
    value: number;
    nextDueDate: string;
    cycle: ProviderCycle;
    description: string;
    externalReference: string;
  }): Promise<{ subscriptionId: string; status: string }> {
    const created = await this.request<{ id: string; status: string }>(
      'POST',
      '/subscriptions',
      {
        customer: input.customerId,
        billingType: 'UNDEFINED',
        value: input.value,
        nextDueDate: input.nextDueDate,
        cycle: input.cycle,
        description: input.description,
        externalReference: input.externalReference,
      },
    );
    return { subscriptionId: created.id, status: created.status };
  }

  async updateSubscription(
    subscriptionId: string,
    input: {
      value?: number;
      cycle?: ProviderCycle;
      nextDueDate?: string;
      updatePendingPayments?: boolean;
      description?: string;
    },
  ): Promise<void> {
    await this.request('PUT', `/subscriptions/${subscriptionId}`, {
      ...(input.value !== undefined ? { value: input.value } : {}),
      ...(input.cycle !== undefined ? { cycle: input.cycle } : {}),
      ...(input.nextDueDate !== undefined
        ? { nextDueDate: input.nextDueDate }
        : {}),
      ...(input.updatePendingPayments !== undefined
        ? { updatePendingPayments: input.updatePendingPayments }
        : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
    });
  }

  async cancelSubscription(subscriptionId: string): Promise<void> {
    await this.request('DELETE', `/subscriptions/${subscriptionId}`);
  }

  async cancelPayment(paymentId: string): Promise<void> {
    await this.request('DELETE', `/payments/${paymentId}`);
  }

  async listSubscriptionPayments(
    subscriptionId: string,
  ): Promise<ProviderPayment[]> {
    const data = await this.request<{ data?: AsaasPaymentPayload[] }>(
      'GET',
      `/subscriptions/${subscriptionId}/payments`,
    );
    return (data.data ?? []).map((p) => this.mapPayment(p));
  }

  async createOneOffCharge(input: {
    customerId: string;
    value: number;
    dueDate: string;
    description: string;
    externalReference: string;
  }): Promise<ProviderPayment> {
    const created = await this.request<AsaasPaymentPayload>(
      'POST',
      '/payments',
      {
        customer: input.customerId,
        billingType: 'UNDEFINED',
        value: input.value,
        dueDate: input.dueDate,
        description: input.description,
        externalReference: input.externalReference,
      },
    );
    return this.mapPayment(created);
  }

  async createInstallmentCharge(input: {
    customerId: string;
    totalValue: number;
    installmentCount: number;
    dueDate: string;
    description: string;
    externalReference: string;
  }): Promise<ProviderPayment> {
    const created = await this.request<AsaasPaymentPayload>(
      'POST',
      '/payments',
      {
        customer: input.customerId,
        billingType: 'CREDIT_CARD',
        installmentCount: input.installmentCount,
        totalValue: input.totalValue,
        dueDate: input.dueDate,
        description: input.description,
        externalReference: input.externalReference,
      },
    );
    return this.mapPayment(created);
  }

  async getPayment(paymentId: string): Promise<ProviderPayment> {
    const payment = await this.request<AsaasPaymentPayload>(
      'GET',
      `/payments/${paymentId}`,
    );
    return this.mapPayment(payment);
  }

  verifyWebhook(
    headers: Record<string, string | string[] | undefined>,
  ): boolean {
    const expected = this.configService
      .get<string>('ASAAS_WEBHOOK_TOKEN')
      ?.trim();
    if (!expected) {
      return false;
    }

    const rawHeader =
      headers['asaas-access-token'] ?? headers['Asaas-Access-Token'];
    const received = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (!received || typeof received !== 'string') {
      return false;
    }

    const expectedBuf = Buffer.from(expected, 'utf8');
    const receivedBuf = Buffer.from(received.trim(), 'utf8');
    if (expectedBuf.length !== receivedBuf.length) {
      return false;
    }

    return timingSafeEqual(expectedBuf, receivedBuf);
  }

  parseWebhookEvent(body: unknown): NormalizedBillingWebhookEvent {
    const payload = (body ?? {}) as {
      id?: string;
      event?: string;
      payment?: AsaasPaymentPayload;
      subscription?: { id?: string };
    };

    const eventType: BillingEventType =
      payload.event && KNOWN_EVENTS.has(payload.event as BillingEventType)
        ? (payload.event as BillingEventType)
        : 'UNKNOWN';

    const eventId =
      payload.id ||
      `${payload.event ?? 'UNKNOWN'}:${payload.payment?.id ?? payload.subscription?.id ?? 'none'}`;

    return {
      eventId,
      eventType,
      subscriptionId:
        payload.subscription?.id || payload.payment?.subscription || undefined,
      payment: payload.payment ? this.mapPayment(payload.payment) : undefined,
    };
  }
}
