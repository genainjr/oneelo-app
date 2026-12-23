import { BadGatewayException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AsaasBillingProvider } from './asaas-billing.provider';

describe('AsaasBillingProvider', () => {
  const originalFetch = global.fetch;

  const makeConfig = (overrides: Record<string, string | undefined> = {}) =>
    ({
      get: jest.fn((key: string) => {
        const defaults: Record<string, string | undefined> = {
          ASAAS_API_URL: 'https://api-sandbox.asaas.com/v3',
          ASAAS_API_KEY: 'asaas_test_secret_key_123456',
          ASAAS_WEBHOOK_TOKEN: 'whsec_test_token_123',
        };
        return key in overrides ? overrides[key] : defaults[key];
      }),
    }) as unknown as ConfigService;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('cria assinatura com billingType UNDEFINED e ciclo MONTHLY/YEARLY', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'sub_123', status: 'ACTIVE' }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const provider = new AsaasBillingProvider(makeConfig());
    const result = await provider.createSubscription({
      customerId: 'cus_1',
      value: 89,
      nextDueDate: '2026-12-10',
      cycle: 'MONTHLY',
      description: 'One Elo Essencial Mensal',
      externalReference: 'tenant-1',
    });

    expect(result).toEqual({ subscriptionId: 'sub_123', status: 'ACTIVE' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api-sandbox.asaas.com/v3/subscriptions');
    expect(init.headers['access_token']).toBe('asaas_test_secret_key_123456');
    expect(JSON.parse(init.body)).toMatchObject({
      customer: 'cus_1',
      billingType: 'UNDEFINED',
      value: 89,
      cycle: 'MONTHLY',
      externalReference: 'tenant-1',
    });
  });

  it('lança BadGatewayException em erro HTTP do Asaas sem vazar ASAAS_API_KEY', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () =>
        JSON.stringify({ errors: [{ description: 'cpfCnpj inválido' }] }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const provider = new AsaasBillingProvider(makeConfig());
    await expect(
      provider.upsertCustomer({
        name: 'Igreja Teste',
        cpfCnpj: '000',
        email: 'fin@igreja.org',
        externalReference: 'tenant-1',
      }),
    ).rejects.toThrow(BadGatewayException);

    try {
      await provider.upsertCustomer({
        name: 'Igreja Teste',
        cpfCnpj: '000',
        email: 'fin@igreja.org',
        externalReference: 'tenant-1',
      });
    } catch (err) {
      expect((err as Error).message).not.toContain('asaas_test_secret_key_123456');
    }
  });

  it('valida header asaas-access-token via timingSafeEqual', () => {
    const provider = new AsaasBillingProvider(makeConfig());
    expect(provider.verifyWebhook({ 'asaas-access-token': 'whsec_test_token_123' })).toBe(true);
    expect(provider.verifyWebhook({ 'asaas-access-token': 'errado' })).toBe(false);
    expect(provider.verifyWebhook({})).toBe(false);
  });

  it('normaliza evento de webhook PAYMENT_CONFIRMED', () => {
    const provider = new AsaasBillingProvider(makeConfig());
    const parsed = provider.parseWebhookEvent({
      id: 'evt_001',
      event: 'PAYMENT_CONFIRMED',
      payment: {
        id: 'pay_001',
        subscription: 'sub_001',
        value: 89,
        dueDate: '2026-12-10',
        status: 'CONFIRMED',
        billingType: 'PIX',
        invoiceUrl: 'https://sandbox.asaas.com/i/pay_001',
        externalReference: 'tenant-1',
        confirmedDate: '2026-12-10',
      },
    });

    expect(parsed.eventId).toBe('evt_001');
    expect(parsed.eventType).toBe('PAYMENT_CONFIRMED');
    expect(parsed.payment?.providerPaymentId).toBe('pay_001');
    expect(parsed.payment?.providerSubscriptionId).toBe('sub_001');
    expect(parsed.payment?.invoiceUrl).toBe('https://sandbox.asaas.com/i/pay_001');
  });

  it('cria cobrança avulsa parcelada no cartão via POST /payments com installmentCount e totalValue', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'pay_inst_1',
        value: 74,
        dueDate: '2026-12-23',
        status: 'PENDING',
        billingType: 'CREDIT_CARD',
        invoiceUrl: 'https://sandbox.asaas.com/i/pay_inst_1',
        externalReference: 'tenant-1',
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const provider = new AsaasBillingProvider(makeConfig());
    const result = await provider.createInstallmentCharge({
      customerId: 'cus_1',
      totalValue: 888,
      installmentCount: 12,
      dueDate: '2026-12-23',
      description: 'One Elo - Plano BASICO (ANUAL 12x no cartão)',
      externalReference: 'tenant-1',
    });

    expect(result.providerPaymentId).toBe('pay_inst_1');
    expect(result.billingType).toBe('CREDIT_CARD');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api-sandbox.asaas.com/v3/payments');
    expect(JSON.parse(init.body)).toMatchObject({
      customer: 'cus_1',
      billingType: 'CREDIT_CARD',
      installmentCount: 12,
      totalValue: 888,
      dueDate: '2026-12-23',
      externalReference: 'tenant-1',
    });
  });
});
