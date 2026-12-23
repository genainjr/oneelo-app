import { UnauthorizedException } from '@nestjs/common';
import {
  BillingCycle,
  BillingInvoiceKind,
  BillingInvoiceStatus,
  BillingProviderType,
  BillingWebhookEventStatus,
  Plano,
  StatusAssinatura,
  SubscriptionStatus,
} from '@prisma/client';
import { BillingWebhookService } from './billing-webhook.service';
import type { BillingProvider } from './providers/billing-provider.interface';
import { TenantPlanMaterializerService } from './tenant-plan-materializer.service';

describe('BillingWebhookService', () => {
  const makePrisma = () => ({
    billingWebhookEvent: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    tenantSubscription: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    billingInvoice: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
    },
    tenant: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb(prismaMock),
    ),
  });

  let prismaMock: ReturnType<typeof makePrisma>;
  let providerMock: jest.Mocked<BillingProvider>;
  let materializer: TenantPlanMaterializerService;
  let service: BillingWebhookService;

  beforeEach(() => {
    prismaMock = makePrisma();
    providerMock = {
      upsertCustomer: jest.fn(),
      createSubscription: jest.fn(),
      updateSubscription: jest.fn(),
      cancelSubscription: jest.fn(),
      listSubscriptionPayments: jest.fn(),
      createOneOffCharge: jest.fn(),
      createInstallmentCharge: jest.fn(),
      getPayment: jest.fn(),
      verifyWebhook: jest.fn().mockReturnValue(true),
      parseWebhookEvent: jest.fn(),
    };
    materializer = new TenantPlanMaterializerService(prismaMock as never);
    service = new BillingWebhookService(
      prismaMock as never,
      providerMock,
      materializer,
    );
  });

  it('rejeita com 401 quando token do webhook é inválido', async () => {
    providerMock.verifyWebhook.mockReturnValue(false);
    await expect(service.handleAsaasWebhook({}, {})).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('ignora evento duplicado sem reprocessar', async () => {
    providerMock.parseWebhookEvent.mockReturnValue({
      eventId: 'evt_dup',
      eventType: 'PAYMENT_CONFIRMED',
    });
    prismaMock.billingWebhookEvent.findUnique.mockResolvedValue({
      id: 'w1',
      status: BillingWebhookEventStatus.PROCESSED,
    });

    const res = await service.handleAsaasWebhook({}, {});
    expect(res).toEqual({
      received: true,
      duplicate: true,
      status: BillingWebhookEventStatus.PROCESSED,
    });
    expect(prismaMock.billingWebhookEvent.create).not.toHaveBeenCalled();
  });

  it('ativa plano contratado, reseta limiteMembros e marca ATIVA em PAYMENT_CONFIRMED', async () => {
    providerMock.parseWebhookEvent.mockReturnValue({
      eventId: 'evt_conf_1',
      eventType: 'PAYMENT_CONFIRMED',
      payment: {
        providerPaymentId: 'pay_1',
        providerSubscriptionId: 'sub_1',
        value: 89,
        dueDate: new Date('2026-12-10T00:00:00Z'),
        status: 'CONFIRMED',
        billingType: 'PIX',
        invoiceUrl: 'https://asaas/pay_1',
        paidAt: new Date('2026-12-10T12:00:00Z'),
        externalReference: 'tenant-1',
      },
    });
    prismaMock.billingWebhookEvent.findUnique.mockResolvedValue(null);
    prismaMock.billingWebhookEvent.create.mockResolvedValue({ id: 'w1' });
    prismaMock.tenantSubscription.findUnique.mockResolvedValue({
      id: 'ts_1',
      tenantId: 'tenant-1',
      plano: Plano.BASICO,
      billingCycle: BillingCycle.MENSAL,
      status: SubscriptionStatus.PENDING_PAYMENT,
      scheduledPlano: null,
      scheduledCycle: null,
    });
    prismaMock.billingInvoice.findUnique.mockResolvedValue(null);
    prismaMock.tenant.findUnique.mockResolvedValue({
      id: 'tenant-1',
      plano: Plano.GRATUITO,
      limiteMembros: 50,
      statusAssinatura: StatusAssinatura.ATIVA,
    });

    const res = await service.handleAsaasWebhook({}, {});
    expect(res.status).toBe(BillingWebhookEventStatus.PROCESSED);
    expect(prismaMock.tenant.update).toHaveBeenCalledWith({
      where: { id: 'tenant-1' },
      data: {
        plano: Plano.BASICO,
        limiteMembros: 200,
        statusAssinatura: StatusAssinatura.ATIVA,
      },
    });
    expect(prismaMock.tenantSubscription.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ts_1' },
        data: expect.objectContaining({
          status: SubscriptionStatus.ACTIVE,
          overdueSince: null,
          graceEndsAt: null,
        }),
      }),
    );
  });

  it('inicia carência de 7 dias em PAYMENT_OVERDUE sem alterar Tenant.plano', async () => {
    providerMock.parseWebhookEvent.mockReturnValue({
      eventId: 'evt_over_1',
      eventType: 'PAYMENT_OVERDUE',
      payment: {
        providerPaymentId: 'pay_over',
        providerSubscriptionId: 'sub_1',
        value: 89,
        dueDate: new Date('2026-12-10T00:00:00Z'),
        status: 'OVERDUE',
      },
    });
    prismaMock.billingWebhookEvent.findUnique.mockResolvedValue(null);
    prismaMock.billingWebhookEvent.create.mockResolvedValue({ id: 'w2' });
    prismaMock.tenantSubscription.findUnique.mockResolvedValue({
      id: 'ts_1',
      tenantId: 'tenant-1',
      plano: Plano.BASICO,
      billingCycle: BillingCycle.MENSAL,
      status: SubscriptionStatus.ACTIVE,
      overdueSince: null,
      graceEndsAt: null,
    });
    prismaMock.billingInvoice.findUnique.mockResolvedValue({
      id: 'inv_1',
      kind: BillingInvoiceKind.SUBSCRIPTION,
    });

    const res = await service.handleAsaasWebhook({}, {});
    expect(res.status).toBe(BillingWebhookEventStatus.PROCESSED);
    expect(prismaMock.tenant.update).not.toHaveBeenCalled();
    expect(prismaMock.tenantSubscription.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ts_1' },
        data: expect.objectContaining({
          status: SubscriptionStatus.OVERDUE,
          overdueSince: expect.any(Date),
          graceEndsAt: expect.any(Date),
        }),
      }),
    );
  });

  it('reativa assinatura após suspensão quando pagamento é confirmado', async () => {
    providerMock.parseWebhookEvent.mockReturnValue({
      eventId: 'evt_reactivate',
      eventType: 'PAYMENT_RECEIVED',
      payment: {
        providerPaymentId: 'pay_2',
        providerSubscriptionId: 'sub_1',
        value: 149,
        dueDate: new Date('2026-12-10T00:00:00Z'),
        status: 'RECEIVED',
        paidAt: new Date('2026-12-18T10:00:00Z'),
      },
    });
    prismaMock.billingWebhookEvent.findUnique.mockResolvedValue(null);
    prismaMock.billingWebhookEvent.create.mockResolvedValue({ id: 'w3' });
    prismaMock.tenantSubscription.findUnique.mockResolvedValue({
      id: 'ts_1',
      tenantId: 'tenant-1',
      plano: Plano.PROFISSIONAL,
      billingCycle: BillingCycle.MENSAL,
      status: SubscriptionStatus.SUSPENDED,
      scheduledPlano: null,
      scheduledCycle: null,
    });
    prismaMock.billingInvoice.findUnique.mockResolvedValue(null);
    prismaMock.tenant.findUnique.mockResolvedValue({
      id: 'tenant-1',
      plano: Plano.GRATUITO,
      limiteMembros: 50,
      statusAssinatura: StatusAssinatura.SUSPENSA,
    });

    await service.handleAsaasWebhook({}, {});
    expect(prismaMock.tenant.update).toHaveBeenCalledWith({
      where: { id: 'tenant-1' },
      data: {
        plano: Plano.PROFISSIONAL,
        limiteMembros: 999999,
        statusAssinatura: StatusAssinatura.ATIVA,
      },
    });
  });

  it('aplica targetPlano e atualiza assinatura no provedor ao confirmar UPGRADE_PRORATION', async () => {
    providerMock.parseWebhookEvent.mockReturnValue({
      eventId: 'evt_upg',
      eventType: 'PAYMENT_CONFIRMED',
      payment: {
        providerPaymentId: 'pay_proration',
        value: 30,
        dueDate: new Date('2026-12-10T00:00:00Z'),
        status: 'CONFIRMED',
        paidAt: new Date('2026-12-10T11:00:00Z'),
        externalReference: 'tenant-1',
      },
    });
    prismaMock.billingWebhookEvent.findUnique.mockResolvedValue(null);
    prismaMock.billingWebhookEvent.create.mockResolvedValue({ id: 'w4' });
    prismaMock.billingInvoice.findUnique.mockResolvedValue({
      id: 'inv_pro',
      tenantId: 'tenant-1',
      subscriptionId: 'ts_1',
      kind: BillingInvoiceKind.UPGRADE_PRORATION,
      targetPlano: Plano.PROFISSIONAL,
      targetCycle: BillingCycle.MENSAL,
    });
    prismaMock.tenantSubscription.findUnique.mockResolvedValue({
      id: 'ts_1',
      tenantId: 'tenant-1',
      providerSubscriptionId: 'sub_1',
      plano: Plano.BASICO,
      billingCycle: BillingCycle.MENSAL,
      status: SubscriptionStatus.ACTIVE,
    });
    prismaMock.tenant.findUnique.mockResolvedValue({
      id: 'tenant-1',
      plano: Plano.BASICO,
      limiteMembros: 200,
      statusAssinatura: StatusAssinatura.ATIVA,
    });

    await service.handleAsaasWebhook({}, {});
    expect(providerMock.updateSubscription).toHaveBeenCalledWith('sub_1', {
      value: 149,
      cycle: 'MONTHLY',
    });
    expect(prismaMock.tenant.update).toHaveBeenCalledWith({
      where: { id: 'tenant-1' },
      data: {
        plano: Plano.PROFISSIONAL,
        limiteMembros: 999999,
        statusAssinatura: StatusAssinatura.ATIVA,
      },
    });
  });

  it('marca CANCELED mantendo acesso até currentPeriodEnd em SUBSCRIPTION_DELETED', async () => {
    providerMock.parseWebhookEvent.mockReturnValue({
      eventId: 'evt_del',
      eventType: 'SUBSCRIPTION_DELETED',
      subscriptionId: 'sub_1',
    });
    prismaMock.billingWebhookEvent.findUnique.mockResolvedValue(null);
    prismaMock.billingWebhookEvent.create.mockResolvedValue({ id: 'w5' });
    prismaMock.tenantSubscription.findUnique.mockResolvedValue({
      id: 'ts_1',
      tenantId: 'tenant-1',
      status: SubscriptionStatus.ACTIVE,
    });

    await service.handleAsaasWebhook({}, {});
    expect(prismaMock.tenant.update).not.toHaveBeenCalled();
    expect(prismaMock.tenantSubscription.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ts_1' },
        data: expect.objectContaining({
          status: SubscriptionStatus.CANCELED,
          cancelAtPeriodEnd: true,
        }),
      }),
    );
  });

  it('persiste FAILED e retorna 200 quando ocorre erro interno no processamento', async () => {
    providerMock.parseWebhookEvent.mockReturnValue({
      eventId: 'evt_err',
      eventType: 'PAYMENT_CONFIRMED',
      payment: {
        providerPaymentId: 'pay_err',
        providerSubscriptionId: 'sub_err',
        value: 89,
        dueDate: new Date('2026-12-10T00:00:00Z'),
        status: 'CONFIRMED',
      },
    });
    prismaMock.billingWebhookEvent.findUnique.mockResolvedValue(null);
    prismaMock.billingWebhookEvent.create.mockResolvedValue({ id: 'w_err' });
    prismaMock.tenantSubscription.findUnique.mockRejectedValue(
      new Error('DB connection lost'),
    );

    const res = await service.handleAsaasWebhook({}, {});
    expect(res).toEqual({
      received: true,
      status: BillingWebhookEventStatus.FAILED,
    });
    expect(prismaMock.billingWebhookEvent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'w_err' },
        data: expect.objectContaining({
          status: BillingWebhookEventStatus.FAILED,
          attempts: { increment: 1 },
        }),
      }),
    );
  });

  it('ativa plano anual parcelado (+1 ano) no primeiro PAYMENT_CONFIRMED e preserva currentPeriodEnd nas parcelas seguintes', async () => {
    const firstPaidAt = new Date('2026-12-23T12:00:00Z');
    providerMock.parseWebhookEvent.mockReturnValue({
      eventId: 'evt_inst_1',
      eventType: 'PAYMENT_CONFIRMED',
      payment: {
        providerPaymentId: 'pay_inst_1',
        value: 74,
        dueDate: new Date('2026-12-23T00:00:00Z'),
        status: 'CONFIRMED',
        billingType: 'CREDIT_CARD',
        paidAt: firstPaidAt,
        externalReference: 't1',
      },
    });
    prismaMock.billingWebhookEvent.findUnique.mockResolvedValue(null);
    prismaMock.billingWebhookEvent.create.mockResolvedValue({ id: 'w_inst_1' });
    prismaMock.billingInvoice.findUnique.mockResolvedValue({
      id: 'inv_1',
      tenantId: 't1',
      subscriptionId: 'ts_inst',
      kind: BillingInvoiceKind.SUBSCRIPTION,
    });
    prismaMock.tenantSubscription.findUnique.mockResolvedValue({
      id: 'ts_inst',
      tenantId: 't1',
      providerSubscriptionId: null,
      providerPaymentId: 'pay_inst_1',
      installmentCount: 12,
      plano: Plano.BASICO,
      billingCycle: BillingCycle.ANUAL,
      status: SubscriptionStatus.PENDING_PAYMENT,
      currentPeriodEnd: null,
      scheduledPlano: null,
      scheduledCycle: null,
    });

    await service.handleAsaasWebhook({}, {});

    expect(prismaMock.tenantSubscription.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ts_inst' },
        data: expect.objectContaining({
          status: SubscriptionStatus.ACTIVE,
          currentPeriodEnd: new Date('2027-12-23T12:00:00Z'),
          nextDueDate: new Date('2027-12-23T12:00:00Z'),
        }),
      }),
    );

    // Segunda parcela no mês seguinte não deve estender +1 ano novamente
    const existingEnd = new Date('2027-12-23T12:00:00Z');
    const secondPaidAt = new Date('2027-01-23T12:00:00Z');
    providerMock.parseWebhookEvent.mockReturnValue({
      eventId: 'evt_inst_2',
      eventType: 'PAYMENT_RECEIVED',
      payment: {
        providerPaymentId: 'pay_inst_2',
        value: 74,
        dueDate: new Date('2027-01-23T00:00:00Z'),
        status: 'RECEIVED',
        billingType: 'CREDIT_CARD',
        paidAt: secondPaidAt,
        externalReference: 't1',
      },
    });
    prismaMock.billingWebhookEvent.create.mockResolvedValue({ id: 'w_inst_2' });
    prismaMock.billingInvoice.findUnique.mockResolvedValue(null);
    prismaMock.tenantSubscription.findUnique.mockResolvedValue({
      id: 'ts_inst',
      tenantId: 't1',
      providerSubscriptionId: null,
      providerPaymentId: 'pay_inst_1',
      installmentCount: 12,
      plano: Plano.BASICO,
      billingCycle: BillingCycle.ANUAL,
      status: SubscriptionStatus.ACTIVE,
      currentPeriodEnd: existingEnd,
      scheduledPlano: null,
      scheduledCycle: null,
    });

    await service.handleAsaasWebhook({}, {});

    expect(prismaMock.tenantSubscription.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: 'ts_inst' },
        data: expect.objectContaining({
          currentPeriodEnd: existingEnd,
          nextDueDate: existingEnd,
        }),
      }),
    );
  });
});
