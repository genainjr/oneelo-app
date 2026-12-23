import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BillingCycle,
  BillingDocumentType,
  Plano,
  StatusAssinatura,
  SubscriptionStatus,
} from '@prisma/client';
import { BillingService } from './billing.service';
import { SUBSCRIPTION_CONTRACT_VERSION } from './billing.constants';
import type { BillingProvider } from './providers/billing-provider.interface';
import { TenantPlanMaterializerService } from './tenant-plan-materializer.service';

describe('BillingService', () => {
  const makePrisma = () => ({
    tenant: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    tenantBillingProfile: {
      findUnique: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
      upsert: jest.fn(),
      update: jest.fn(),
    },
    tenantSubscription: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
    },
    subscriptionContractAcceptance: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    billingInvoice: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      upsert: jest.fn(),
    },
    membro: { count: jest.fn().mockResolvedValue(10) },
    user: { count: jest.fn().mockResolvedValue(1) },
    ministerio: { count: jest.fn().mockResolvedValue(2) },
    auditLog: { create: jest.fn() },
    $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb(prismaMock),
    ),
  });

  let prismaMock: ReturnType<typeof makePrisma>;
  let providerMock: jest.Mocked<BillingProvider>;
  let configMock: ConfigService;
  let service: BillingService;

  beforeEach(() => {
    prismaMock = makePrisma();
    providerMock = {
      upsertCustomer: jest.fn().mockResolvedValue({ customerId: 'cus_1' }),
      createSubscription: jest.fn().mockResolvedValue({
        subscriptionId: 'sub_1',
        status: 'ACTIVE',
      }),
      updateSubscription: jest.fn().mockResolvedValue(undefined),
      cancelSubscription: jest.fn().mockResolvedValue(undefined),
      listSubscriptionPayments: jest.fn().mockResolvedValue([
        {
          providerPaymentId: 'pay_1',
          providerSubscriptionId: 'sub_1',
          value: 89,
          dueDate: new Date('2026-12-10T00:00:00Z'),
          status: 'PENDING',
          invoiceUrl: 'https://sandbox.asaas.com/i/pay_1',
        },
      ]),
      createOneOffCharge: jest.fn().mockResolvedValue({
        providerPaymentId: 'pay_pro_1',
        value: 30,
        dueDate: new Date('2026-12-10T00:00:00Z'),
        status: 'PENDING',
        invoiceUrl: 'https://sandbox.asaas.com/i/pay_pro_1',
      }),
      createInstallmentCharge: jest.fn().mockResolvedValue({
        providerPaymentId: 'pay_inst_1',
        value: 74,
        dueDate: new Date('2026-12-23T00:00:00Z'),
        status: 'PENDING',
        billingType: 'CREDIT_CARD',
        invoiceUrl: 'https://sandbox.asaas.com/i/pay_inst_1',
      }),
      getPayment: jest.fn(),
      verifyWebhook: jest.fn(),
      parseWebhookEvent: jest.fn(),
    };
    configMock = {
      get: jest.fn((key: string) =>
        key === 'BILLING_ONLINE_ENABLED' ? 'true' : undefined,
      ),
    } as unknown as ConfigService;

    service = new BillingService(
      prismaMock as never,
      providerMock,
      configMock,
      new TenantPlanMaterializerService(prismaMock as never),
    );
  });

  it('bloqueia checkout quando BILLING_ONLINE_ENABLED é false', async () => {
    (configMock.get as jest.Mock).mockReturnValue('false');
    await expect(
      service.startCheckout('t1', 'u1', {
        plano: Plano.BASICO,
        ciclo: BillingCycle.MENSAL,
        acceptContract: true,
        contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('exige perfil de cobrança e aceite de contrato antes do checkout', async () => {
    prismaMock.tenantBillingProfile.findUnique.mockResolvedValue(null);
    await expect(
      service.startCheckout('t1', 'u1', {
        plano: Plano.BASICO,
        ciclo: BillingCycle.MENSAL,
        acceptContract: true,
        contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
      }),
    ).rejects.toThrow(BadRequestException);

    prismaMock.tenantBillingProfile.findUnique.mockResolvedValue({
      id: 'bp_1',
      tenantId: 't1',
      documentType: BillingDocumentType.CNPJ,
      document: '11222333000181',
      legalName: 'Igreja Teste',
      billingEmail: 'fin@igreja.org',
    });
    await expect(
      service.startCheckout('t1', 'u1', {
        plano: Plano.BASICO,
        ciclo: BillingCycle.MENSAL,
        acceptContract: false,
        contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('cria assinatura no Asaas com valor do servidor e grava aceite rastreável', async () => {
    prismaMock.tenantBillingProfile.findUnique.mockResolvedValue({
      id: 'bp_1',
      tenantId: 't1',
      documentType: BillingDocumentType.CNPJ,
      document: '11222333000181',
      legalName: 'Igreja Teste',
      billingEmail: 'fin@igreja.org',
      providerCustomerId: null,
    });
    prismaMock.tenantSubscription.findUnique.mockResolvedValue(null);
    prismaMock.tenant.findUnique.mockResolvedValue({
      id: 't1',
      nome: 'Igreja Teste',
      plano: Plano.GRATUITO,
    });
    prismaMock.tenantSubscription.upsert.mockResolvedValue({ id: 'ts_1' });
    prismaMock.billingInvoice.upsert.mockResolvedValue({
      id: 'inv_1',
      invoiceUrl: 'https://sandbox.asaas.com/i/pay_1',
    });

    const result = await service.startCheckout(
      't1',
      'u1',
      {
        plano: Plano.BASICO,
        ciclo: BillingCycle.MENSAL,
        acceptContract: true,
        contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
      },
      '187.10.20.30',
      'Mozilla/5.0',
    );

    expect(providerMock.createSubscription).toHaveBeenCalledWith(
      expect.objectContaining({
        value: 89,
        cycle: 'MONTHLY',
        externalReference: 't1',
      }),
    );
    expect(
      prismaMock.subscriptionContractAcceptance.create,
    ).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: 't1',
        contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
        contractAcceptedByUserId: 'u1',
        contractAcceptedIp: '187.10.20.30',
        billingCycle: BillingCycle.MENSAL,
      }),
    });
    expect(result.invoiceUrl).toBe('https://sandbox.asaas.com/i/pay_1');
  });

  it('agenda downgrade sem cobrança imediata e exige aceite ao trocar para ciclo ANUAL', async () => {
    prismaMock.tenantSubscription.findUnique.mockResolvedValue({
      id: 'ts_1',
      tenantId: 't1',
      providerSubscriptionId: 'sub_1',
      plano: Plano.PROFISSIONAL,
      billingCycle: BillingCycle.MENSAL,
      status: SubscriptionStatus.ACTIVE,
      currentPeriodEnd: new Date(Date.now() + 15 * 86400000),
    });
    prismaMock.subscriptionContractAcceptance.findFirst.mockResolvedValue(null);

    await expect(
      service.changePlan('t1', 'u1', {
        plano: Plano.BASICO,
        ciclo: BillingCycle.ANUAL,
        acceptContract: false,
      }),
    ).rejects.toThrow(BadRequestException);

    const res = await service.changePlan('t1', 'u1', {
      plano: Plano.BASICO,
      ciclo: BillingCycle.MENSAL,
    });

    expect(res.mode).toBe('SCHEDULED');
    expect(providerMock.updateSubscription).toHaveBeenCalledWith('sub_1', {
      value: 89,
      cycle: 'MONTHLY',
      updatePendingPayments: false,
    });
    expect(prismaMock.tenantSubscription.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          scheduledPlano: Plano.BASICO,
          scheduledCycle: BillingCycle.MENSAL,
        }),
      }),
    );
  });

  it('cancela assinatura ao fim do ciclo mantendo acesso até currentPeriodEnd', async () => {
    prismaMock.tenantSubscription.findUnique.mockResolvedValue({
      id: 'ts_1',
      tenantId: 't1',
      providerSubscriptionId: 'sub_1',
      plano: Plano.BASICO,
      billingCycle: BillingCycle.MENSAL,
      status: SubscriptionStatus.ACTIVE,
      currentPeriodEnd: new Date('2027-01-10T00:00:00Z'),
    });

    const res = await service.cancelSubscription('t1', 'u1', '1.2.3.4');
    expect(providerMock.cancelSubscription).toHaveBeenCalledWith('sub_1');
    expect(res.cancelAtPeriodEnd).toBe(true);
  });

  it('rejeita CPF/CNPJ já cadastrado em outro tenant com ConflictException', async () => {
    prismaMock.tenantBillingProfile.findFirst.mockResolvedValue({
      id: 'bp_outro',
    });

    await expect(
      service.upsertBillingProfile('t1', 'u1', {
        document: '11.222.333/0001-81',
        legalName: 'Outra Igreja',
        billingEmail: 'fin@outra.org',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('monta preview dinâmico do contrato com dados da contratante e campos faltantes', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue({
      id: 't1',
      nome: 'Igreja Esperança',
      slug: 'esperanca',
      plano: Plano.BASICO,
      limiteMembros: 200,
      email: 'contato@esperanca.org',
    });
    prismaMock.tenantBillingProfile.findUnique.mockResolvedValue({
      id: 'bp_1',
      tenantId: 't1',
      documentType: BillingDocumentType.CNPJ,
      document: '11222333000181',
      legalName: 'Igreja Batista Esperança',
      billingEmail: 'fin@esperanca.org',
      address: null,
      legalRepresentativeName: null,
      legalRepresentativeCpf: null,
    });
    prismaMock.tenantSubscription.findUnique.mockResolvedValue({
      id: 'sub_1',
      plano: Plano.BASICO,
      billingCycle: BillingCycle.ANUAL,
      createdAt: new Date('2026-12-01T12:00:00Z'),
      currentPeriodEnd: new Date('2027-12-01T12:00:00Z'),
    });
    prismaMock.subscriptionContractAcceptance.findFirst.mockResolvedValue({
      contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
      contractAcceptedAt: new Date('2026-12-01T12:05:00Z'),
      contractAcceptedIp: '187.10.20.30',
      acceptedByUser: { nome: 'Pr. João', email: 'joao@esperanca.org' },
    });

    const preview = await service.getContractDocumentPreview('t1', 'u1');
    expect(preview.contractor.legalName).toBe('Igreja Batista Esperança');
    expect(preview.contractor.cnpj).toBe('11.222.333/0001-81');
    expect(preview.contractor.hasCnpj).toBe(true);
    expect(preview.contractor.representativeName).toBe('Pr. João');
    expect(preview.plan.billingCycleLabel).toContain('parcelado em até 12x');
    expect(preview.acceptance.accepted).toBe(true);
    expect(preview.missingFields).toEqual(['address', 'representativeCpf']);
  });

  it('cria cobrança parcelada no cartão via POST /payments quando ciclo é ANUAL e installmentCount > 1', async () => {
    prismaMock.tenantBillingProfile.findUnique.mockResolvedValue({
      id: 'bp_1',
      tenantId: 't1',
      document: '11222333000181',
      legalName: 'Igreja Teste',
      billingEmail: 'fin@igreja.org',
      providerCustomerId: 'cus_1',
    });
    prismaMock.tenantSubscription.findUnique.mockResolvedValue(null);
    prismaMock.tenantSubscription.upsert.mockResolvedValue({
      id: 'ts_inst_1',
    });

    const result = await service.startCheckout('t1', 'u1', {
      plano: Plano.BASICO,
      ciclo: BillingCycle.ANUAL,
      acceptContract: true,
      installmentCount: 12,
    });

    expect(providerMock.createInstallmentCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        customerId: 'cus_1',
        totalValue: 888,
        installmentCount: 12,
        externalReference: 't1',
      }),
    );
    expect(providerMock.createSubscription).not.toHaveBeenCalled();
    expect(prismaMock.tenantSubscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          providerSubscriptionId: null,
          providerPaymentId: 'pay_inst_1',
          installmentCount: 12,
        }),
      }),
    );
    expect(result).toEqual({
      subscriptionId: 'ts_inst_1',
      invoiceUrl: 'https://sandbox.asaas.com/i/pay_inst_1',
    });
  });

  it('rejeita parcelamento quando ciclo é MENSAL', async () => {
    await expect(
      service.startCheckout('t1', 'u1', {
        plano: Plano.BASICO,
        ciclo: BillingCycle.MENSAL,
        acceptContract: true,
        installmentCount: 6,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
