import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AcaoAuditoria,
  BillingCycle,
  BillingInvoiceKind,
  BillingInvoiceStatus,
  BillingProviderType,
  Plano,
  Role,
  StatusMembro,
  SubscriptionStatus,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  getBillingPrice,
  getPlanCapabilities,
  getPlanLabel,
} from '../../common/utils/tenant-plan';
import { SUBSCRIPTION_CONTRACT_VERSION } from './billing.constants';
import { CONTRACT_PROVIDER_INFO } from './billing-contract.constants';
import {
  formatCnpj,
  formatCpf,
  isValidCpf,
  maskDocument,
  normalizeDocument,
  validateAndDetectDocument,
} from './billing-document.util';
import { calculateUpgradeProration } from './billing-proration.util';
import {
  BILLING_PROVIDER,
  type BillingProvider,
  type ProviderCycle,
} from './providers/billing-provider.interface';
import { TenantPlanMaterializerService } from './tenant-plan-materializer.service';

const PLAN_RANK: Record<Plano, number> = {
  GRATUITO: 0,
  BASICO: 1,
  PROFISSIONAL: 2,
};

function toProviderCycle(cycle: BillingCycle): ProviderCycle {
  return cycle === BillingCycle.ANUAL ? 'YEARLY' : 'MONTHLY';
}

function formatDateIsoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatCurrencyBrlServer(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function formatWebsiteAddress(wc?: {
  endereco?: string | null;
  numero?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  cep?: string | null;
} | null): string | null {
  if (!wc) return null;
  const parts: string[] = [];
  if (wc.endereco) {
    parts.push(wc.numero ? `${wc.endereco}, ${wc.numero}` : wc.endereco);
  }
  if (wc.bairro) parts.push(wc.bairro);
  if (wc.cidade || wc.estado) {
    parts.push([wc.cidade, wc.estado].filter(Boolean).join('/'));
  }
  if (wc.cep) parts.push(`CEP ${wc.cep}`);
  return parts.length > 0 ? parts.join(' — ') : null;
}

export interface ContractDocumentPreview {
  contractVersion: string;
  tenantSlug: string;
  provider: typeof CONTRACT_PROVIDER_INFO;
  contractor: {
    legalName: string;
    cnpj: string;
    hasCnpj: boolean;
    address: string;
    hasAddress: boolean;
    representativeName: string;
    representativeCpf: string;
    hasRepresentativeCpf: boolean;
    email: string;
  };
  plan: {
    plano: Plano;
    planName: string;
    memberLimitLabel: string;
    billingCycle: BillingCycle | null;
    billingCycleLabel: string;
    priceLabel: string;
    startDate: string | null;
    renewalDate: string | null;
  };
  acceptance: {
    subscriptionId: string | null;
    contractVersion: string;
    accepted: boolean;
    acceptedAt: string | null;
    acceptedByName: string | null;
    acceptedByEmail: string | null;
    acceptedIp: string | null;
  };
  missingFields: Array<'cnpj' | 'address' | 'representativeCpf'>;
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(BILLING_PROVIDER) private readonly provider: BillingProvider,
    private readonly configService: ConfigService,
    private readonly materializer: TenantPlanMaterializerService,
  ) {}

  isOnlineBillingEnabled(): boolean {
    const raw = this.configService.get<string>('BILLING_ONLINE_ENABLED');
    return String(raw).toLowerCase() === 'true';
  }

  private assertOnlineEnabled(): void {
    if (!this.isOnlineBillingEnabled()) {
      throw new ForbiddenException(
        'A contratação online está temporariamente desabilitada. Utilize o atendimento comercial.',
      );
    }
  }

  async getSubscriptionSummary(tenantId: string) {
    const [
      tenant,
      subscription,
      profile,
      activeMembers,
      adminStaffUsers,
      activeMinistries,
      pendingInvoice,
    ] = await Promise.all([
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          id: true,
          plano: true,
          limiteMembros: true,
          statusAssinatura: true,
        },
      }),
      this.prisma.tenantSubscription.findUnique({
        where: { tenantId },
      }),
      this.prisma.tenantBillingProfile.findUnique({
        where: { tenantId },
        select: { id: true },
      }),
      this.prisma.membro.count({
        where: { tenantId, status: StatusMembro.ATIVO, deletedAt: null },
      }),
      this.prisma.user.count({
        where: {
          tenantId,
          role: { in: [Role.ADMIN, Role.STAFF] },
          OR: [
            { status: UserStatus.PENDING },
            { ativo: true, status: { not: UserStatus.DISABLED } },
          ],
        },
      }),
      this.prisma.ministerio.count({
        where: { tenantId, ativo: true },
      }),
      this.prisma.billingInvoice.findFirst({
        where: {
          tenantId,
          status: {
            in: [BillingInvoiceStatus.PENDING, BillingInvoiceStatus.OVERDUE],
          },
        },
        orderBy: { dueDate: 'asc' },
      }),
    ]);

    if (!tenant) {
      throw new NotFoundException('Tenant não encontrado.');
    }

    const caps = getPlanCapabilities(tenant.plano, tenant.limiteMembros);

    return {
      onlineEnabled: this.isOnlineBillingEnabled(),
      effectivePlano: tenant.plano,
      statusAssinatura: tenant.statusAssinatura,
      contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
      hasBillingProfile: Boolean(profile),
      usage: {
        activeMembers,
        maxActiveMembers: caps.maxActiveMembers,
        adminStaffUsers,
        maxAdminStaffUsers: caps.maxAdminStaffUsers,
        activeMinistries,
        maxActiveMinistries: caps.maxActiveMinistries,
      },
      subscription: subscription
        ? {
            id: subscription.id,
            plano: subscription.plano,
            billingCycle: subscription.billingCycle,
            installmentCount: subscription.installmentCount,
            hasAutoRenewal:
              Boolean(subscription.providerSubscriptionId) ||
              subscription.installmentCount <= 1,
            status: subscription.status,
            currentPeriodEnd:
              subscription.currentPeriodEnd?.toISOString() ?? null,
            nextDueDate: subscription.nextDueDate?.toISOString() ?? null,
            overdueSince: subscription.overdueSince?.toISOString() ?? null,
            graceEndsAt: subscription.graceEndsAt?.toISOString() ?? null,
            cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
            canceledAt: subscription.canceledAt?.toISOString() ?? null,
            scheduledPlano: subscription.scheduledPlano ?? null,
            scheduledCycle: subscription.scheduledCycle ?? null,
          }
        : null,
      pendingInvoice: pendingInvoice
        ? {
            id: pendingInvoice.id,
            kind: pendingInvoice.kind,
            targetPlano: pendingInvoice.targetPlano,
            targetCycle: pendingInvoice.targetCycle,
            installmentCount: pendingInvoice.installmentCount ?? null,
            value: Number(pendingInvoice.value),
            dueDate: pendingInvoice.dueDate.toISOString(),
            status: pendingInvoice.status,
            billingType: pendingInvoice.billingType,
            invoiceUrl: pendingInvoice.invoiceUrl,
            bankSlipUrl: pendingInvoice.bankSlipUrl,
            paidAt: pendingInvoice.paidAt?.toISOString() ?? null,
            createdAt: pendingInvoice.createdAt.toISOString(),
          }
        : null,
    };
  }

  async listInvoices(
    tenantId: string,
    query: { page?: number; limit?: number },
  ) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50, Math.max(1, query.limit ?? 10));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.billingInvoice.findMany({
        where: { tenantId },
        orderBy: { dueDate: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.billingInvoice.count({ where: { tenantId } }),
    ]);

    return {
      items: items.map((inv) => ({
        id: inv.id,
        kind: inv.kind,
        targetPlano: inv.targetPlano,
        targetCycle: inv.targetCycle,
        installmentCount: inv.installmentCount ?? null,
        value: Number(inv.value),
        dueDate: inv.dueDate.toISOString(),
        status: inv.status,
        billingType: inv.billingType,
        invoiceUrl: inv.invoiceUrl,
        bankSlipUrl: inv.bankSlipUrl,
        paidAt: inv.paidAt?.toISOString() ?? null,
        createdAt: inv.createdAt.toISOString(),
      })),
      total,
      page,
      limit,
    };
  }

  async getBillingProfile(tenantId: string) {
    return this.prisma.tenantBillingProfile.findUnique({
      where: { tenantId },
    });
  }

  async upsertBillingProfile(
    tenantId: string,
    userId: string,
    dto: {
      document: string;
      legalName: string;
      billingEmail: string;
      phone?: string;
      address?: string;
      legalRepresentativeName?: string;
      legalRepresentativeCpf?: string;
    },
    ip?: string,
  ) {
    const { type, digits } = validateAndDetectDocument(dto.document);
    const legalName = dto.legalName.trim();
    const billingEmail = dto.billingEmail.trim().toLowerCase();
    const phone = dto.phone?.trim() || null;
    const address = dto.address?.trim() || null;
    const legalRepresentativeName =
      dto.legalRepresentativeName?.trim() || null;
    let legalRepresentativeCpf: string | null = null;
    if (dto.legalRepresentativeCpf?.trim()) {
      const cpfDigits = normalizeDocument(dto.legalRepresentativeCpf);
      if (!isValidCpf(cpfDigits)) {
        throw new BadRequestException(
          'CPF do representante legal inválido.',
        );
      }
      legalRepresentativeCpf = cpfDigits;
    }

    if (typeof this.prisma.tenantBillingProfile.findFirst === 'function') {
      const duplicate = await this.prisma.tenantBillingProfile.findFirst({
        where: {
          document: digits,
          tenantId: { not: tenantId },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException(
          'Este CPF ou CNPJ já está vinculado a outra igreja cadastrada.',
        );
      }
    }

    const existing = await this.prisma.tenantBillingProfile.findUnique({
      where: { tenantId },
    });

    let providerCustomerId = existing?.providerCustomerId ?? null;
    if (providerCustomerId && this.isOnlineBillingEnabled()) {
      const updated = await this.provider.upsertCustomer({
        existingCustomerId: providerCustomerId,
        name: legalName,
        cpfCnpj: digits,
        email: billingEmail,
        phone,
        externalReference: tenantId,
      });
      providerCustomerId = updated.customerId;
    }

    const saved = await this.prisma.tenantBillingProfile.upsert({
      where: { tenantId },
      create: {
        tenantId,
        documentType: type,
        document: digits,
        legalName,
        billingEmail,
        phone,
        address,
        legalRepresentativeName,
        legalRepresentativeCpf,
        providerCustomerId,
        updatedByUserId: userId,
      },
      update: {
        documentType: type,
        document: digits,
        legalName,
        billingEmail,
        phone,
        ...(dto.address !== undefined ? { address } : {}),
        ...(dto.legalRepresentativeName !== undefined
          ? { legalRepresentativeName }
          : {}),
        ...(dto.legalRepresentativeCpf !== undefined
          ? { legalRepresentativeCpf }
          : {}),
        providerCustomerId,
        updatedByUserId: userId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId,
        entidade: 'tenant_billing_profile',
        entidadeId: saved.id,
        acao: existing ? AcaoAuditoria.ATUALIZAR : AcaoAuditoria.CRIAR,
        payloadAfter: {
          documentType: type,
          document: maskDocument(digits),
          legalName,
          billingEmail,
        },
        ipAddress: ip,
      },
    });

    return saved;
  }

  async getContractStatus(tenantId: string, cycle?: BillingCycle) {
    const targetCycle = cycle ?? BillingCycle.MENSAL;
    const acceptance =
      await this.prisma.subscriptionContractAcceptance.findFirst({
        where: {
          tenantId,
          contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
          ...(targetCycle === BillingCycle.ANUAL
            ? { billingCycle: BillingCycle.ANUAL }
            : {}),
        },
        orderBy: { contractAcceptedAt: 'desc' },
      });

    return {
      contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
      accepted: Boolean(acceptance),
      acceptedAt: acceptance?.contractAcceptedAt?.toISOString() ?? null,
    };
  }

  async getContractDocumentPreview(
    tenantId: string,
    userId: string,
  ): Promise<ContractDocumentPreview> {
    const [tenant, profile, subscription, acceptance, websiteConfig, currentUser] =
      await Promise.all([
        this.prisma.tenant.findUnique({
          where: { id: tenantId },
          select: {
            id: true,
            nome: true,
            slug: true,
            plano: true,
            limiteMembros: true,
            email: true,
          },
        }),
        this.prisma.tenantBillingProfile.findUnique({
          where: { tenantId },
        }),
        this.prisma.tenantSubscription.findUnique({
          where: { tenantId },
        }),
        this.prisma.subscriptionContractAcceptance.findFirst({
          where: { tenantId },
          orderBy: { contractAcceptedAt: 'desc' },
          include: {
            acceptedByUser: { select: { nome: true, email: true } },
          },
        }),
        typeof this.prisma.tenantWebsiteConfig?.findUnique === 'function'
          ? this.prisma.tenantWebsiteConfig.findUnique({
              where: { tenantId },
              select: {
                endereco: true,
                numero: true,
                bairro: true,
                cidade: true,
                estado: true,
                cep: true,
              },
            })
          : Promise.resolve(null),
        typeof this.prisma.user?.findUnique === 'function'
          ? this.prisma.user.findUnique({
              where: { id: userId },
              select: {
                nome: true,
                email: true,
                membro: { select: { cpf: true } },
              },
            })
          : Promise.resolve(null),
      ]);

    if (!tenant) {
      throw new NotFoundException('Tenant não encontrado.');
    }

    const effectivePlano = subscription?.plano ?? tenant.plano;
    const caps = getPlanCapabilities(effectivePlano, tenant.limiteMembros);
    const hasCnpj = profile?.documentType === 'CNPJ';
    const cnpj = hasCnpj
      ? formatCnpj(profile?.document)
      : 'A informar no cadastro institucional';

    const resolvedAddress =
      profile?.address?.trim() || formatWebsiteAddress(websiteConfig);
    const hasAddress = Boolean(resolvedAddress);

    const rawRepCpf =
      profile?.legalRepresentativeCpf ||
      (profile?.documentType === 'CPF' ? profile.document : null) ||
      currentUser?.membro?.cpf ||
      null;
    const hasRepresentativeCpf = Boolean(
      rawRepCpf && isValidCpf(normalizeDocument(rawRepCpf)),
    );

    const missingFields: Array<'cnpj' | 'address' | 'representativeCpf'> = [];
    if (!hasCnpj) missingFields.push('cnpj');
    if (!hasAddress) missingFields.push('address');
    if (!hasRepresentativeCpf) missingFields.push('representativeCpf');

    const cycle = subscription?.billingCycle ?? null;
    const price = cycle ? getBillingPrice(effectivePlano, cycle) : 0;
    const installmentCount = subscription?.installmentCount ?? 1;
    const billingCycleLabel =
      cycle === BillingCycle.ANUAL
        ? installmentCount > 1
          ? `Anual (${installmentCount}x sem juros no cartão — sem renovação automática)`
          : 'Anual (à vista ou parcelado em até 12x no cartão)'
        : cycle === BillingCycle.MENSAL
          ? 'Mensal (sem fidelidade)'
          : 'Gratuito';
    const priceLabel =
      cycle === BillingCycle.ANUAL
        ? installmentCount > 1
          ? `${formatCurrencyBrlServer(price)}/ano (${installmentCount}x de ${formatCurrencyBrlServer(price / installmentCount)})`
          : `${formatCurrencyBrlServer(price)}/ano`
        : cycle === BillingCycle.MENSAL
          ? `${formatCurrencyBrlServer(price)}/mês`
          : 'R$ 0,00';

    return {
      contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
      tenantSlug: tenant.slug,
      provider: CONTRACT_PROVIDER_INFO,
      contractor: {
        legalName: profile?.legalName || tenant.nome,
        cnpj,
        hasCnpj,
        address: resolvedAddress || 'A informar no cadastro institucional',
        hasAddress,
        representativeName:
          profile?.legalRepresentativeName ||
          acceptance?.acceptedByUser?.nome ||
          currentUser?.nome ||
          'Administrador da Igreja',
        representativeCpf: hasRepresentativeCpf
          ? formatCpf(rawRepCpf)
          : 'Não informado',
        hasRepresentativeCpf,
        email:
          profile?.billingEmail ||
          tenant.email ||
          currentUser?.email ||
          'Não informado',
      },
      plan: {
        plano: effectivePlano,
        planName: getPlanLabel(effectivePlano),
        memberLimitLabel:
          caps.maxActiveMembers === null
            ? 'Membros ilimitados'
            : `Até ${caps.maxActiveMembers} membros ativos`,
        billingCycle: cycle,
        billingCycleLabel,
        priceLabel,
        startDate: subscription?.createdAt?.toISOString() ?? null,
        renewalDate:
          (
            subscription?.currentPeriodEnd ?? subscription?.nextDueDate
          )?.toISOString() ?? null,
      },
      acceptance: {
        subscriptionId: subscription?.id ?? null,
        contractVersion:
          acceptance?.contractVersion ?? SUBSCRIPTION_CONTRACT_VERSION,
        accepted: Boolean(acceptance),
        acceptedAt: acceptance?.contractAcceptedAt?.toISOString() ?? null,
        acceptedByName: acceptance?.acceptedByUser?.nome ?? null,
        acceptedByEmail: acceptance?.acceptedByUser?.email ?? null,
        acceptedIp: acceptance?.contractAcceptedIp ?? null,
      },
      missingFields,
    };
  }

  private async ensureContractAccepted(params: {
    tenantId: string;
    userId: string;
    plano: Plano;
    ciclo: BillingCycle;
    acceptContract?: boolean;
    contractVersion?: string;
    ip?: string;
    userAgent?: string;
  }) {
    if (params.acceptContract) {
      if (
        params.contractVersion &&
        params.contractVersion !== SUBSCRIPTION_CONTRACT_VERSION
      ) {
        throw new BadRequestException(
          'A versão do contrato foi atualizada. Leia e aceite a versão vigente.',
        );
      }

      await this.prisma.subscriptionContractAcceptance.create({
        data: {
          tenantId: params.tenantId,
          contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
          contractAcceptedByUserId: params.userId,
          contractAcceptedIp: params.ip ?? null,
          userAgent: params.userAgent?.slice(0, 300) ?? null,
          plano: params.plano,
          billingCycle: params.ciclo,
        },
      });
      return;
    }

    const existing = await this.prisma.subscriptionContractAcceptance.findFirst(
      {
        where: {
          tenantId: params.tenantId,
          contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
          ...(params.ciclo === BillingCycle.ANUAL
            ? { billingCycle: BillingCycle.ANUAL }
            : {}),
        },
      },
    );

    if (!existing) {
      throw new BadRequestException(
        'É necessário aceitar o contrato eletrônico vigente antes de prosseguir.',
      );
    }
  }

  private resolveInstallmentCount(
    ciclo: BillingCycle,
    installmentCount?: number,
  ): number {
    const count = installmentCount ?? 1;
    if (!Number.isInteger(count) || count < 1 || count > 12) {
      throw new BadRequestException(
        'Número de parcelas inválido. Escolha entre 1x e 12x.',
      );
    }
    if (count > 1 && ciclo !== BillingCycle.ANUAL) {
      throw new BadRequestException(
        'O parcelamento em até 12x está disponível apenas para o plano anual no cartão de crédito.',
      );
    }
    return count;
  }

  async startCheckout(
    tenantId: string,
    userId: string,
    dto: {
      plano: Plano;
      ciclo: BillingCycle;
      acceptContract: boolean;
      contractVersion?: string;
      installmentCount?: number;
    },
    ip?: string,
    userAgent?: string,
    options?: {
      graceEndsAt?: Date;
    },
  ) {
    this.assertOnlineEnabled();

    if (dto.plano === Plano.GRATUITO) {
      throw new BadRequestException(
        'Selecione um plano pago (Essencial ou Profissional) para contratar.',
      );
    }

    const installmentCount = this.resolveInstallmentCount(
      dto.ciclo,
      dto.installmentCount,
    );

    const profile = await this.prisma.tenantBillingProfile.findUnique({
      where: { tenantId },
    });
    if (!profile) {
      throw new BadRequestException(
        'Preencha os dados de cobrança (CPF/CNPJ, razão social e e-mail) antes de contratar.',
      );
    }

    if (!dto.acceptContract) {
      throw new BadRequestException(
        'É obrigatório aceitar o contrato de licenciamento antes de concluir a assinatura.',
      );
    }

    await this.ensureContractAccepted({
      tenantId,
      userId,
      plano: dto.plano,
      ciclo: dto.ciclo,
      acceptContract: dto.acceptContract,
      contractVersion: dto.contractVersion,
      ip,
      userAgent,
    });

    const existingSub = await this.prisma.tenantSubscription.findUnique({
      where: { tenantId },
    });
    if (
      existingSub &&
      (existingSub.providerSubscriptionId || existingSub.providerPaymentId) &&
      existingSub.status !== SubscriptionStatus.ENDED &&
      existingSub.status !== SubscriptionStatus.CANCELED
    ) {
      throw new BadRequestException(
        'Já existe uma assinatura vinculada. Utilize a opção de troca de plano ou regularização.',
      );
    }

    let customerId = profile.providerCustomerId;
    if (!customerId) {
      const customer = await this.provider.upsertCustomer({
        name: profile.legalName,
        cpfCnpj: profile.document,
        email: profile.billingEmail,
        phone: profile.phone,
        externalReference: tenantId,
      });
      customerId = customer.customerId;
      await this.prisma.tenantBillingProfile.update({
        where: { id: profile.id },
        data: { providerCustomerId: customerId },
      });
    }

    const price = getBillingPrice(dto.plano, dto.ciclo);
    const todayStr = formatDateIsoDay(new Date());

    if (installmentCount > 1) {
      const charge = await this.provider.createInstallmentCharge({
        customerId,
        totalValue: price,
        installmentCount,
        dueDate: todayStr,
        description: `One Elo - Plano ${dto.plano} (ANUAL ${installmentCount}x no cartão)`,
        externalReference: tenantId,
      });

      const sub = await this.prisma.tenantSubscription.upsert({
        where: { tenantId },
        create: {
          tenantId,
          provider: BillingProviderType.ASAAS,
          providerSubscriptionId: null,
          providerPaymentId: charge.providerPaymentId,
          installmentCount,
          plano: dto.plano,
          billingCycle: dto.ciclo,
          status: SubscriptionStatus.PENDING_PAYMENT,
          nextDueDate: charge.dueDate,
        },
        update: {
          provider: BillingProviderType.ASAAS,
          providerSubscriptionId: null,
          providerPaymentId: charge.providerPaymentId,
          installmentCount,
          plano: dto.plano,
          billingCycle: dto.ciclo,
          status: SubscriptionStatus.PENDING_PAYMENT,
          nextDueDate: charge.dueDate,
          cancelAtPeriodEnd: false,
          canceledAt: null,
          overdueSince: null,
          graceEndsAt: null,
          scheduledPlano: null,
          scheduledCycle: null,
        },
      });

      await this.prisma.billingInvoice.upsert({
        where: { providerPaymentId: charge.providerPaymentId },
        create: {
          tenantId,
          subscriptionId: sub.id,
          provider: BillingProviderType.ASAAS,
          providerPaymentId: charge.providerPaymentId,
          kind: BillingInvoiceKind.SUBSCRIPTION,
          installmentCount,
          value: charge.value,
          dueDate: charge.dueDate,
          status: BillingInvoiceStatus.PENDING,
          billingType: charge.billingType ?? 'CREDIT_CARD',
          invoiceUrl: charge.invoiceUrl ?? null,
          bankSlipUrl: charge.bankSlipUrl ?? null,
        },
        update: {
          installmentCount,
          invoiceUrl: charge.invoiceUrl ?? undefined,
          bankSlipUrl: charge.bankSlipUrl ?? undefined,
        },
      });

      return {
        subscriptionId: sub.id,
        invoiceUrl: charge.invoiceUrl ?? null,
      };
    }

    const createdSub = await this.provider.createSubscription({
      customerId,
      value: price,
      nextDueDate: todayStr,
      cycle: toProviderCycle(dto.ciclo),
      description: `One Elo - Plano ${dto.plano} (${dto.ciclo})`,
      externalReference: tenantId,
    });

    const payments = await this.provider.listSubscriptionPayments(
      createdSub.subscriptionId,
    );
    const firstPayment = payments[0];

    const sub = await this.prisma.tenantSubscription.upsert({
      where: { tenantId },
      create: {
        tenantId,
        provider: BillingProviderType.ASAAS,
        providerSubscriptionId: createdSub.subscriptionId,
        providerPaymentId: null,
        installmentCount: 1,
        plano: dto.plano,
        billingCycle: dto.ciclo,
        status: SubscriptionStatus.PENDING_PAYMENT,
        nextDueDate: firstPayment?.dueDate ?? new Date(),
        graceEndsAt: options?.graceEndsAt ?? null,
      },
      update: {
        provider: BillingProviderType.ASAAS,
        providerSubscriptionId: createdSub.subscriptionId,
        providerPaymentId: null,
        installmentCount: 1,
        plano: dto.plano,
        billingCycle: dto.ciclo,
        status: SubscriptionStatus.PENDING_PAYMENT,
        nextDueDate: firstPayment?.dueDate ?? new Date(),
        cancelAtPeriodEnd: false,
        canceledAt: null,
        overdueSince: null,
        graceEndsAt: options?.graceEndsAt ?? null,
        scheduledPlano: null,
        scheduledCycle: null,
      },
    });

    if (firstPayment) {
      await this.prisma.billingInvoice.upsert({
        where: { providerPaymentId: firstPayment.providerPaymentId },
        create: {
          tenantId,
          subscriptionId: sub.id,
          provider: BillingProviderType.ASAAS,
          providerPaymentId: firstPayment.providerPaymentId,
          kind: BillingInvoiceKind.SUBSCRIPTION,
          value: firstPayment.value,
          dueDate: firstPayment.dueDate,
          status: BillingInvoiceStatus.PENDING,
          billingType: firstPayment.billingType ?? null,
          invoiceUrl: firstPayment.invoiceUrl ?? null,
          bankSlipUrl: firstPayment.bankSlipUrl ?? null,
        },
        update: {
          invoiceUrl: firstPayment.invoiceUrl ?? undefined,
          bankSlipUrl: firstPayment.bankSlipUrl ?? undefined,
        },
      });
    }

    return {
      subscriptionId: sub.id,
      invoiceUrl: firstPayment?.invoiceUrl ?? null,
    };
  }

  async changePlan(
    tenantId: string,
    userId: string,
    dto: {
      plano: Plano;
      ciclo: BillingCycle;
      acceptContract?: boolean;
      contractVersion?: string;
      installmentCount?: number;
    },
    ip?: string,
    userAgent?: string,
  ) {
    this.assertOnlineEnabled();

    if (dto.plano === Plano.GRATUITO) {
      throw new BadRequestException(
        'Para voltar ao plano Gratuito, utilize a opção de cancelamento ao fim do ciclo.',
      );
    }

    const installmentCount = this.resolveInstallmentCount(
      dto.ciclo,
      dto.installmentCount,
    );

    const sub = await this.prisma.tenantSubscription.findUnique({
      where: { tenantId },
    });
    if (!sub || (!sub.providerSubscriptionId && !sub.providerPaymentId)) {
      throw new BadRequestException(
        'Nenhuma assinatura paga ativa encontrada para este tenant.',
      );
    }

    if (
      sub.plano === dto.plano &&
      sub.billingCycle === dto.ciclo &&
      (sub.status !== SubscriptionStatus.PENDING_PAYMENT ||
        sub.installmentCount === installmentCount)
    ) {
      throw new BadRequestException(
        'Você já está neste mesmo plano e ciclo de cobrança.',
      );
    }

    if (
      dto.ciclo === BillingCycle.ANUAL &&
      sub.billingCycle !== BillingCycle.ANUAL
    ) {
      await this.ensureContractAccepted({
        tenantId,
        userId,
        plano: dto.plano,
        ciclo: dto.ciclo,
        acceptContract: dto.acceptContract,
        contractVersion: dto.contractVersion,
        ip,
        userAgent,
      });
    }

    const currentPrice = getBillingPrice(sub.plano, sub.billingCycle);
    const newPrice = getBillingPrice(dto.plano, dto.ciclo);
    const isUpgradeOrHigher =
      PLAN_RANK[dto.plano] > PLAN_RANK[sub.plano] ||
      (dto.plano === sub.plano &&
        sub.billingCycle === BillingCycle.MENSAL &&
        dto.ciclo === BillingCycle.ANUAL);

    if (sub.status === SubscriptionStatus.PENDING_PAYMENT) {
      if (installmentCount > 1) {
        const profile = await this.prisma.tenantBillingProfile.findUnique({
          where: { tenantId },
        });
        if (!profile?.providerCustomerId) {
          throw new BadRequestException(
            'Perfil de cobrança não encontrado para atualizar a cobrança parcelada.',
          );
        }

        if (sub.providerSubscriptionId) {
          await this.provider
            .cancelSubscription(sub.providerSubscriptionId)
            .catch(() => undefined);
        } else if (sub.providerPaymentId && this.provider.cancelPayment) {
          await this.provider
            .cancelPayment(sub.providerPaymentId)
            .catch(() => undefined);
        }

        const charge = await this.provider.createInstallmentCharge({
          customerId: profile.providerCustomerId,
          totalValue: newPrice,
          installmentCount,
          dueDate: formatDateIsoDay(new Date()),
          description: `One Elo - Plano ${dto.plano} (ANUAL ${installmentCount}x no cartão)`,
          externalReference: tenantId,
        });

        await this.prisma.tenantSubscription.update({
          where: { id: sub.id },
          data: {
            providerSubscriptionId: null,
            providerPaymentId: charge.providerPaymentId,
            installmentCount,
            plano: dto.plano,
            billingCycle: dto.ciclo,
            nextDueDate: charge.dueDate,
            scheduledPlano: null,
            scheduledCycle: null,
          },
        });

        await this.prisma.billingInvoice.upsert({
          where: { providerPaymentId: charge.providerPaymentId },
          create: {
            tenantId,
            subscriptionId: sub.id,
            provider: BillingProviderType.ASAAS,
            providerPaymentId: charge.providerPaymentId,
            kind: BillingInvoiceKind.SUBSCRIPTION,
            installmentCount,
            value: charge.value,
            dueDate: charge.dueDate,
            status: BillingInvoiceStatus.PENDING,
            billingType: charge.billingType ?? 'CREDIT_CARD',
            invoiceUrl: charge.invoiceUrl ?? null,
            bankSlipUrl: charge.bankSlipUrl ?? null,
          },
          update: {
            installmentCount,
            value: charge.value,
            invoiceUrl: charge.invoiceUrl ?? undefined,
            bankSlipUrl: charge.bankSlipUrl ?? undefined,
          },
        });

        return {
          mode: 'PENDING_UPDATED' as const,
          invoiceUrl: charge.invoiceUrl ?? null,
        };
      }

      if (!sub.providerSubscriptionId) {
        const profile = await this.prisma.tenantBillingProfile.findUnique({
          where: { tenantId },
        });
        if (!profile?.providerCustomerId) {
          throw new BadRequestException(
            'Perfil de cobrança não encontrado para atualizar a assinatura.',
          );
        }

        if (sub.providerPaymentId && this.provider.cancelPayment) {
          await this.provider
            .cancelPayment(sub.providerPaymentId)
            .catch(() => undefined);
        }

        const createdSub = await this.provider.createSubscription({
          customerId: profile.providerCustomerId,
          value: newPrice,
          nextDueDate: formatDateIsoDay(new Date()),
          cycle: toProviderCycle(dto.ciclo),
          description: `One Elo - Plano ${dto.plano} (${dto.ciclo})`,
          externalReference: tenantId,
        });

        const payments = await this.provider.listSubscriptionPayments(
          createdSub.subscriptionId,
        );
        const firstPayment = payments[0];

        await this.prisma.tenantSubscription.update({
          where: { id: sub.id },
          data: {
            providerSubscriptionId: createdSub.subscriptionId,
            providerPaymentId: null,
            installmentCount: 1,
            plano: dto.plano,
            billingCycle: dto.ciclo,
            nextDueDate: firstPayment?.dueDate ?? new Date(),
            scheduledPlano: null,
            scheduledCycle: null,
          },
        });

        if (firstPayment) {
          await this.prisma.billingInvoice.upsert({
            where: { providerPaymentId: firstPayment.providerPaymentId },
            create: {
              tenantId,
              subscriptionId: sub.id,
              provider: BillingProviderType.ASAAS,
              providerPaymentId: firstPayment.providerPaymentId,
              kind: BillingInvoiceKind.SUBSCRIPTION,
              value: firstPayment.value,
              dueDate: firstPayment.dueDate,
              status: BillingInvoiceStatus.PENDING,
              billingType: firstPayment.billingType ?? null,
              invoiceUrl: firstPayment.invoiceUrl ?? null,
              bankSlipUrl: firstPayment.bankSlipUrl ?? null,
            },
            update: {
              value: firstPayment.value,
              invoiceUrl: firstPayment.invoiceUrl ?? undefined,
              bankSlipUrl: firstPayment.bankSlipUrl ?? undefined,
            },
          });
        }

        return {
          mode: 'PENDING_UPDATED' as const,
          invoiceUrl: firstPayment?.invoiceUrl ?? null,
        };
      }

      await this.provider.updateSubscription(sub.providerSubscriptionId, {
        value: newPrice,
        cycle: toProviderCycle(dto.ciclo),
        updatePendingPayments: true,
        description: `One Elo - Plano ${dto.plano} (${dto.ciclo})`,
      });

      await this.prisma.tenantSubscription.update({
        where: { id: sub.id },
        data: {
          plano: dto.plano,
          billingCycle: dto.ciclo,
          scheduledPlano: null,
          scheduledCycle: null,
        },
      });

      const payments = await this.provider.listSubscriptionPayments(
        sub.providerSubscriptionId,
      );
      const pending =
        payments.find((p) => p.status === 'PENDING') ?? payments[0];

      if (pending) {
        await this.prisma.billingInvoice.upsert({
          where: { providerPaymentId: pending.providerPaymentId },
          create: {
            tenantId,
            subscriptionId: sub.id,
            provider: BillingProviderType.ASAAS,
            providerPaymentId: pending.providerPaymentId,
            kind: BillingInvoiceKind.SUBSCRIPTION,
            value: pending.value,
            dueDate: pending.dueDate,
            status: BillingInvoiceStatus.PENDING,
            billingType: pending.billingType ?? null,
            invoiceUrl: pending.invoiceUrl ?? null,
            bankSlipUrl: pending.bankSlipUrl ?? null,
          },
          update: {
            value: pending.value,
            invoiceUrl: pending.invoiceUrl ?? undefined,
            bankSlipUrl: pending.bankSlipUrl ?? undefined,
          },
        });
      }

      return {
        mode: 'PENDING_UPDATED' as const,
        invoiceUrl: pending?.invoiceUrl ?? null,
      };
    }

    if (
      isUpgradeOrHigher &&
      sub.status === SubscriptionStatus.ACTIVE &&
      sub.currentPeriodEnd &&
      sub.currentPeriodEnd.getTime() > Date.now()
    ) {
      const proration = calculateUpgradeProration({
        currentPlanValue: currentPrice,
        newPlanValue: newPrice,
        currentPeriodEnd: sub.currentPeriodEnd,
        cycle: sub.billingCycle,
      });

      if (proration.shouldCharge) {
        const profile = await this.prisma.tenantBillingProfile.findUnique({
          where: { tenantId },
        });
        if (!profile?.providerCustomerId) {
          throw new BadRequestException(
            'Perfil de cobrança não encontrado para gerar a diferença pró-rata.',
          );
        }

        const charge = await this.provider.createOneOffCharge({
          customerId: profile.providerCustomerId,
          value: proration.chargeAmount,
          dueDate: formatDateIsoDay(new Date()),
          description: `One Elo - Upgrade pró-rata para ${dto.plano}`,
          externalReference: tenantId,
        });

        await this.prisma.billingInvoice.upsert({
          where: { providerPaymentId: charge.providerPaymentId },
          create: {
            tenantId,
            subscriptionId: sub.id,
            provider: BillingProviderType.ASAAS,
            providerPaymentId: charge.providerPaymentId,
            kind: BillingInvoiceKind.UPGRADE_PRORATION,
            targetPlano: dto.plano,
            targetCycle: dto.ciclo,
            value: charge.value,
            dueDate: charge.dueDate,
            status: BillingInvoiceStatus.PENDING,
            invoiceUrl: charge.invoiceUrl ?? null,
            bankSlipUrl: charge.bankSlipUrl ?? null,
          },
          update: {
            invoiceUrl: charge.invoiceUrl ?? undefined,
          },
        });

        return {
          mode: 'PRORATION_CHARGE' as const,
          chargeAmount: proration.chargeAmount,
          invoiceUrl: charge.invoiceUrl ?? null,
        };
      }

      // Diferença abaixo de R$ 5,00: aplica upgrade imediato sem cobrança avulsa
      if (sub.providerSubscriptionId) {
        await this.provider.updateSubscription(sub.providerSubscriptionId, {
          value: newPrice,
          cycle: toProviderCycle(dto.ciclo),
          updatePendingPayments: false,
        });
      }

      await this.prisma.$transaction(async (tx) => {
        await (tx as PrismaService).tenantSubscription.update({
          where: { id: sub.id },
          data: {
            plano: dto.plano,
            billingCycle: dto.ciclo,
            scheduledPlano: null,
            scheduledCycle: null,
          },
        });
        await this.materializer.activatePlan(
          tenantId,
          dto.plano,
          'upgrade_without_proration_min',
          tx as PrismaService,
        );
      });

      return { mode: 'IMMEDIATE' as const };
    }

    // Downgrade ou troca de ciclo: agenda para a próxima renovação
    if (sub.providerSubscriptionId) {
      await this.provider.updateSubscription(sub.providerSubscriptionId, {
        value: newPrice,
        cycle: toProviderCycle(dto.ciclo),
        updatePendingPayments: false,
      });
    }

    await this.prisma.tenantSubscription.update({
      where: { id: sub.id },
      data: {
        scheduledPlano: dto.plano,
        scheduledCycle: dto.ciclo,
      },
    });

    return {
      mode: 'SCHEDULED' as const,
      effectiveAt: sub.currentPeriodEnd?.toISOString() ?? null,
    };
  }

  async cancelSubscription(tenantId: string, userId: string, ip?: string) {
    this.assertOnlineEnabled();
    const sub = await this.prisma.tenantSubscription.findUnique({
      where: { tenantId },
    });
    if (!sub) {
      throw new NotFoundException('Assinatura não encontrada.');
    }

    if (sub.providerSubscriptionId) {
      await this.provider.cancelSubscription(sub.providerSubscriptionId);
    }

    const updated = await this.prisma.tenantSubscription.update({
      where: { id: sub.id },
      data: {
        status: SubscriptionStatus.CANCELED,
        cancelAtPeriodEnd: true,
        canceledAt: sub.canceledAt ?? new Date(),
        scheduledPlano: null,
        scheduledCycle: null,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId,
        entidade: 'tenant_subscription',
        entidadeId: sub.id,
        acao: AcaoAuditoria.ATUALIZAR,
        payloadAfter: { cancelAtPeriodEnd: true },
        ipAddress: ip,
      },
    });

    return {
      cancelAtPeriodEnd: updated?.cancelAtPeriodEnd ?? true,
      currentPeriodEnd:
        (updated?.currentPeriodEnd ?? sub.currentPeriodEnd)?.toISOString() ??
        null,
    };
  }

  async undoCancelSubscription(tenantId: string, userId: string, ip?: string) {
    this.assertOnlineEnabled();
    const sub = await this.prisma.tenantSubscription.findUnique({
      where: { tenantId },
    });
    if (!sub || !sub.cancelAtPeriodEnd) {
      throw new BadRequestException(
        'Não há cancelamento agendado para desfazer.',
      );
    }

    const profile = await this.prisma.tenantBillingProfile.findUnique({
      where: { tenantId },
    });
    if (!profile?.providerCustomerId) {
      throw new BadRequestException('Perfil de cobrança não encontrado.');
    }

    if (sub.installmentCount > 1 && !sub.providerSubscriptionId) {
      await this.prisma.tenantSubscription.update({
        where: { id: sub.id },
        data: {
          status: SubscriptionStatus.ACTIVE,
          cancelAtPeriodEnd: false,
          canceledAt: null,
        },
      });
    } else {
      const nextDate =
        sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() > Date.now()
          ? sub.currentPeriodEnd
          : new Date();
      const price = getBillingPrice(sub.plano, sub.billingCycle);

      const recreated = await this.provider.createSubscription({
        customerId: profile.providerCustomerId,
        value: price,
        nextDueDate: formatDateIsoDay(nextDate),
        cycle: toProviderCycle(sub.billingCycle),
        description: `One Elo - Plano ${sub.plano} (${sub.billingCycle})`,
        externalReference: tenantId,
      });

      await this.prisma.tenantSubscription.update({
        where: { id: sub.id },
        data: {
          providerSubscriptionId: recreated.subscriptionId,
          status: SubscriptionStatus.ACTIVE,
          cancelAtPeriodEnd: false,
          canceledAt: null,
        },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId,
        entidade: 'tenant_subscription',
        entidadeId: sub.id,
        acao: AcaoAuditoria.ATUALIZAR,
        payloadAfter: { cancelAtPeriodEnd: false, undoCancel: true },
        ipAddress: ip,
      },
    });

    return { cancelAtPeriodEnd: false };
  }
}
