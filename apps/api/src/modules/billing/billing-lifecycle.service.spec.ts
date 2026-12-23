import {
  BillingWebhookEventStatus,
  Plano,
  StatusAssinatura,
  SubscriptionStatus,
} from '@prisma/client';
import { BillingLifecycleService } from './billing-lifecycle.service';
import { TenantPlanMaterializerService } from './tenant-plan-materializer.service';
import { BillingWebhookService } from './billing-webhook.service';

describe('BillingLifecycleService', () => {
  const makePrisma = () => ({
    tenantSubscription: {
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
    },
    billingWebhookEvent: {
      findMany: jest.fn().mockResolvedValue([]),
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
  let materializer: TenantPlanMaterializerService;
  let webhookServiceMock: { reprocessEvent: jest.Mock };
  let service: BillingLifecycleService;

  beforeEach(() => {
    prismaMock = makePrisma();
    materializer = new TenantPlanMaterializerService(prismaMock as never);
    webhookServiceMock = { reprocessEvent: jest.fn() };
    service = new BillingLifecycleService(
      prismaMock as never,
      materializer,
      webhookServiceMock as unknown as BillingWebhookService,
    );
  });

  it('suspende assinatura OVERDUE após expirar os 7 dias de carência', async () => {
    const now = new Date('2026-12-20T09:00:00Z');
    prismaMock.tenantSubscription.findMany
      .mockResolvedValueOnce([
        {
          id: 'ts_over',
          tenantId: 't1',
          plano: Plano.BASICO,
          status: SubscriptionStatus.OVERDUE,
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    prismaMock.tenant.findUnique.mockResolvedValue({
      id: 't1',
      plano: Plano.BASICO,
      limiteMembros: 200,
      statusAssinatura: StatusAssinatura.ATIVA,
    });

    const summary = await service.runDailyLifecycle(now);
    expect(summary.suspended).toBe(1);
    expect(prismaMock.tenant.update).toHaveBeenCalledWith({
      where: { id: 't1' },
      data: {
        plano: Plano.GRATUITO,
        limiteMembros: 50,
        statusAssinatura: StatusAssinatura.SUSPENSA,
      },
    });
    expect(prismaMock.tenantSubscription.update).toHaveBeenCalledWith({
      where: { id: 'ts_over' },
      data: { status: SubscriptionStatus.SUSPENDED },
    });
  });

  it('suspende assinatura PENDING_PAYMENT (checkout inicial) após expirar os 7 dias de carência', async () => {
    const now = new Date('2026-12-20T09:00:00Z');
    prismaMock.tenantSubscription.findMany
      .mockResolvedValueOnce([
        {
          id: 'ts_pending',
          tenantId: 't2',
          plano: Plano.PROFISSIONAL,
          status: SubscriptionStatus.PENDING_PAYMENT,
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    prismaMock.tenant.findUnique.mockResolvedValue({
      id: 't2',
      plano: Plano.PROFISSIONAL,
      limiteMembros: 999999,
      statusAssinatura: StatusAssinatura.TRIAL,
    });

    const summary = await service.runDailyLifecycle(now);
    expect(summary.suspended).toBe(1);
    expect(prismaMock.tenant.update).toHaveBeenCalledWith({
      where: { id: 't2' },
      data: {
        plano: Plano.GRATUITO,
        limiteMembros: 50,
        statusAssinatura: StatusAssinatura.SUSPENSA,
      },
    });
  });

  it('encerra assinatura cancelada ao fim do período pago retornando ao GRATUITO ATIVA', async () => {
    const now = new Date('2026-12-20T09:00:00Z');
    prismaMock.tenantSubscription.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 'ts_can',
          tenantId: 't2',
          plano: Plano.PROFISSIONAL,
          status: SubscriptionStatus.CANCELED,
          cancelAtPeriodEnd: true,
        },
      ])
      .mockResolvedValueOnce([]);
    prismaMock.tenant.findUnique.mockResolvedValue({
      id: 't2',
      plano: Plano.PROFISSIONAL,
      limiteMembros: 999999,
      statusAssinatura: StatusAssinatura.ATIVA,
    });

    const summary = await service.runDailyLifecycle(now);
    expect(summary.ended).toBe(1);
    expect(prismaMock.tenant.update).toHaveBeenCalledWith({
      where: { id: 't2' },
      data: {
        plano: Plano.GRATUITO,
        limiteMembros: 50,
        statusAssinatura: StatusAssinatura.ATIVA,
      },
    });
    expect(prismaMock.tenantSubscription.update).toHaveBeenCalledWith({
      where: { id: 'ts_can' },
      data: {
        status: SubscriptionStatus.ENDED,
        cancelAtPeriodEnd: false,
      },
    });
  });

  it('reprocessa eventos FAILED com attempts < 5', async () => {
    prismaMock.billingWebhookEvent.findMany.mockResolvedValue([
      { id: 'w1', status: BillingWebhookEventStatus.FAILED, attempts: 2 },
    ]);

    const summary = await service.runDailyLifecycle(new Date());
    expect(summary.retriedWebhooks).toBe(1);
    expect(webhookServiceMock.reprocessEvent).toHaveBeenCalledWith('w1');
  });
});
