import {
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import {
  BillingCycle,
  BillingInvoiceKind,
  BillingInvoiceStatus,
  BillingProviderType,
  BillingWebhookEventStatus,
  Prisma,
  SubscriptionStatus,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { getBillingPrice } from '../../common/utils/tenant-plan';
import { GRACE_PERIOD_DAYS } from './billing.constants';
import { addBillingCycle } from './billing-proration.util';
import {
  BILLING_PROVIDER,
  type BillingProvider,
  type NormalizedBillingWebhookEvent,
  type ProviderCycle,
} from './providers/billing-provider.interface';
import { TenantPlanMaterializerService } from './tenant-plan-materializer.service';

const MS_PER_DAY = 86_400_000;

function toProviderCycle(cycle: BillingCycle): ProviderCycle {
  return cycle === BillingCycle.ANUAL ? 'YEARLY' : 'MONTHLY';
}

function mapInvoiceStatus(eventType: string): BillingInvoiceStatus {
  switch (eventType) {
    case 'PAYMENT_CONFIRMED':
      return BillingInvoiceStatus.CONFIRMED;
    case 'PAYMENT_RECEIVED':
      return BillingInvoiceStatus.RECEIVED;
    case 'PAYMENT_OVERDUE':
      return BillingInvoiceStatus.OVERDUE;
    case 'PAYMENT_REFUNDED':
      return BillingInvoiceStatus.REFUNDED;
    case 'PAYMENT_DELETED':
      return BillingInvoiceStatus.CANCELED;
    default:
      return BillingInvoiceStatus.PENDING;
  }
}

@Injectable()
export class BillingWebhookService {
  private readonly logger = new Logger(BillingWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(BILLING_PROVIDER) private readonly provider: BillingProvider,
    private readonly materializer: TenantPlanMaterializerService,
  ) {}

  async handleAsaasWebhook(
    headers: Record<string, string | string[] | undefined>,
    body: unknown,
  ): Promise<{ received: true; duplicate?: boolean; status: string }> {
    if (!this.provider.verifyWebhook(headers)) {
      throw new UnauthorizedException('Token de webhook inválido.');
    }

    const event = this.provider.parseWebhookEvent(body);
    const existing = await this.prisma.billingWebhookEvent.findUnique({
      where: {
        provider_eventId: {
          provider: BillingProviderType.ASAAS,
          eventId: event.eventId,
        },
      },
      select: { id: true, status: true },
    });

    if (existing) {
      return {
        received: true,
        duplicate: true,
        status: existing.status,
      };
    }

    const record = await this.prisma.billingWebhookEvent.create({
      data: {
        provider: BillingProviderType.ASAAS,
        eventId: event.eventId,
        eventType: event.eventType,
        payload: (body ?? {}) as Prisma.InputJsonValue,
        status: BillingWebhookEventStatus.RECEIVED,
      },
    });

    const finalStatus = await this.processRecord(record.id, event);
    return { received: true, status: finalStatus };
  }

  async reprocessEvent(recordId: string): Promise<BillingWebhookEventStatus> {
    const record = await this.prisma.billingWebhookEvent.findUnique({
      where: { id: recordId },
    });
    if (!record) {
      return BillingWebhookEventStatus.IGNORED;
    }
    const event = this.provider.parseWebhookEvent(record.payload);
    return this.processRecord(record.id, event);
  }

  private async processRecord(
    recordId: string,
    event: NormalizedBillingWebhookEvent,
  ): Promise<BillingWebhookEventStatus> {
    try {
      const status = await this.dispatchEvent(event);
      await this.prisma.billingWebhookEvent.update({
        where: { id: recordId },
        data: {
          status,
          processedAt: new Date(),
          attempts: { increment: 1 },
          lastError: null,
        },
      });
      return status;
    } catch (error) {
      const msg = (error as Error)?.message?.slice(0, 500) || 'Erro desconhecido';
      this.logger.error(
        `Falha ao processar webhook ${event.eventId} (${event.eventType}): ${msg}`,
      );
      await this.prisma.billingWebhookEvent.update({
        where: { id: recordId },
        data: {
          status: BillingWebhookEventStatus.FAILED,
          attempts: { increment: 1 },
          lastError: msg,
        },
      });
      return BillingWebhookEventStatus.FAILED;
    }
  }

  private async dispatchEvent(
    event: NormalizedBillingWebhookEvent,
  ): Promise<BillingWebhookEventStatus> {
    switch (event.eventType) {
      case 'PAYMENT_CREATED':
      case 'PAYMENT_DELETED':
      case 'PAYMENT_REFUNDED':
        return this.handlePaymentMetadataEvent(event);
      case 'PAYMENT_CONFIRMED':
      case 'PAYMENT_RECEIVED':
        return this.handlePaymentConfirmed(event);
      case 'PAYMENT_OVERDUE':
        return this.handlePaymentOverdue(event);
      case 'SUBSCRIPTION_DELETED':
      case 'SUBSCRIPTION_INACTIVATED':
        return this.handleSubscriptionCanceled(event);
      default:
        return BillingWebhookEventStatus.IGNORED;
    }
  }

  private async resolveContext(event: NormalizedBillingWebhookEvent) {
    const payment = event.payment;
    const invoice = payment
      ? await this.prisma.billingInvoice.findUnique({
          where: { providerPaymentId: payment.providerPaymentId },
        })
      : null;

    const subId =
      event.subscriptionId || payment?.providerSubscriptionId || undefined;
    const subscription = invoice?.subscriptionId
      ? await this.prisma.tenantSubscription.findUnique({
          where: { id: invoice.subscriptionId },
        })
      : subId
        ? await this.prisma.tenantSubscription.findUnique({
            where: { providerSubscriptionId: subId },
          })
        : payment?.externalReference
          ? await this.prisma.tenantSubscription.findUnique({
              where: { tenantId: payment.externalReference },
            })
          : null;

    const tenantId =
      invoice?.tenantId ||
      subscription?.tenantId ||
      payment?.externalReference ||
      null;

    return { invoice, subscription, tenantId };
  }

  private async handlePaymentMetadataEvent(
    event: NormalizedBillingWebhookEvent,
  ): Promise<BillingWebhookEventStatus> {
    if (!event.payment) return BillingWebhookEventStatus.IGNORED;
    const { subscription, tenantId } = await this.resolveContext(event);
    if (!tenantId) return BillingWebhookEventStatus.IGNORED;

    await this.prisma.billingInvoice.upsert({
      where: { providerPaymentId: event.payment.providerPaymentId },
      create: {
        tenantId,
        subscriptionId: subscription?.id ?? null,
        provider: BillingProviderType.ASAAS,
        providerPaymentId: event.payment.providerPaymentId,
        kind: BillingInvoiceKind.SUBSCRIPTION,
        value: event.payment.value,
        dueDate: event.payment.dueDate,
        status: mapInvoiceStatus(event.eventType),
        billingType: event.payment.billingType ?? null,
        invoiceUrl: event.payment.invoiceUrl ?? null,
        bankSlipUrl: event.payment.bankSlipUrl ?? null,
      },
      update: {
        status: mapInvoiceStatus(event.eventType),
        billingType: event.payment.billingType ?? undefined,
        invoiceUrl: event.payment.invoiceUrl ?? undefined,
        bankSlipUrl: event.payment.bankSlipUrl ?? undefined,
      },
    });

    return BillingWebhookEventStatus.PROCESSED;
  }

  private async handlePaymentConfirmed(
    event: NormalizedBillingWebhookEvent,
  ): Promise<BillingWebhookEventStatus> {
    if (!event.payment) return BillingWebhookEventStatus.IGNORED;
    const payment = event.payment;
    const { invoice, subscription, tenantId } = await this.resolveContext(event);
    if (!tenantId || !subscription) {
      return BillingWebhookEventStatus.IGNORED;
    }

    const invoiceStatus = mapInvoiceStatus(event.eventType);
    const paidAt = payment.paidAt ?? new Date();

    if (
      invoice?.kind === BillingInvoiceKind.UPGRADE_PRORATION &&
      invoice.targetPlano
    ) {
      const targetPlano = invoice.targetPlano;
      const targetCycle = invoice.targetCycle ?? subscription.billingCycle;

      await this.prisma.$transaction(async (tx) => {
        await this.prisma.billingInvoice.upsert({
          where: { providerPaymentId: payment.providerPaymentId },
          create: {
            tenantId,
            subscriptionId: subscription.id,
            provider: BillingProviderType.ASAAS,
            providerPaymentId: payment.providerPaymentId,
            kind: BillingInvoiceKind.UPGRADE_PRORATION,
            targetPlano,
            targetCycle,
            value: payment.value,
            dueDate: payment.dueDate,
            status: invoiceStatus,
            billingType: payment.billingType ?? null,
            invoiceUrl: payment.invoiceUrl ?? null,
            bankSlipUrl: payment.bankSlipUrl ?? null,
            paidAt,
          },
          update: {
            status: invoiceStatus,
            billingType: payment.billingType ?? undefined,
            paidAt,
          },
        });

        await (tx as PrismaService).tenantSubscription.update({
          where: { id: subscription.id },
          data: {
            plano: targetPlano,
            billingCycle: targetCycle,
            status: SubscriptionStatus.ACTIVE,
            overdueSince: null,
            graceEndsAt: null,
            scheduledPlano: null,
            scheduledCycle: null,
          },
        });

        await this.materializer.activatePlan(
          tenantId,
          targetPlano,
          `upgrade_proration_paid:${payment.providerPaymentId}`,
          tx as PrismaService,
        );
      });

      if (subscription.providerSubscriptionId) {
        await Promise.resolve(
          this.provider.updateSubscription(subscription.providerSubscriptionId, {
            value: getBillingPrice(targetPlano, targetCycle),
            cycle: toProviderCycle(targetCycle),
          }),
        ).catch((err) => {
          this.logger.warn(
            `Falha ao atualizar valor da assinatura ${subscription.providerSubscriptionId} após upgrade: ${(err as Error).message}`,
          );
        });
      }

      return BillingWebhookEventStatus.PROCESSED;
    }

    const nextPlano = subscription.scheduledPlano ?? subscription.plano;
    const nextCycle = subscription.scheduledCycle ?? subscription.billingCycle;
    const isExistingInstallmentCycle =
      (subscription.installmentCount ?? 1) > 1 &&
      !subscription.providerSubscriptionId &&
      subscription.currentPeriodEnd &&
      subscription.currentPeriodEnd.getTime() > paidAt.getTime();
    const periodEnd = isExistingInstallmentCycle
      ? subscription.currentPeriodEnd!
      : addBillingCycle(paidAt, nextCycle);

    await this.prisma.$transaction(async (tx) => {
      await (tx as PrismaService).billingInvoice.upsert({
        where: { providerPaymentId: payment.providerPaymentId },
        create: {
          tenantId,
          subscriptionId: subscription.id,
          provider: BillingProviderType.ASAAS,
          providerPaymentId: payment.providerPaymentId,
          kind: BillingInvoiceKind.SUBSCRIPTION,
          installmentCount:
            (subscription.installmentCount ?? 1) > 1
              ? subscription.installmentCount
              : null,
          value: payment.value,
          dueDate: payment.dueDate,
          status: invoiceStatus,
          billingType: payment.billingType ?? null,
          invoiceUrl: payment.invoiceUrl ?? null,
          bankSlipUrl: payment.bankSlipUrl ?? null,
          paidAt,
        },
        update: {
          status: invoiceStatus,
          billingType: payment.billingType ?? undefined,
          invoiceUrl: payment.invoiceUrl ?? undefined,
          bankSlipUrl: payment.bankSlipUrl ?? undefined,
          paidAt,
        },
      });

      await (tx as PrismaService).tenantSubscription.update({
        where: { id: subscription.id },
        data: {
          plano: nextPlano,
          billingCycle: nextCycle,
          status: SubscriptionStatus.ACTIVE,
          currentPeriodEnd: periodEnd,
          nextDueDate: periodEnd,
          overdueSince: null,
          graceEndsAt: null,
          cancelAtPeriodEnd: false,
          scheduledPlano: null,
          scheduledCycle: null,
        },
      });

      await this.materializer.activatePlan(
        tenantId,
        nextPlano,
        `payment_confirmed:${payment.providerPaymentId}`,
        tx as PrismaService,
      );
    });

    return BillingWebhookEventStatus.PROCESSED;
  }

  private async handlePaymentOverdue(
    event: NormalizedBillingWebhookEvent,
  ): Promise<BillingWebhookEventStatus> {
    if (!event.payment) return BillingWebhookEventStatus.IGNORED;
    const payment = event.payment;
    const { invoice, subscription, tenantId } = await this.resolveContext(event);
    if (!tenantId) return BillingWebhookEventStatus.IGNORED;

    await this.prisma.billingInvoice.upsert({
      where: { providerPaymentId: payment.providerPaymentId },
      create: {
        tenantId,
        subscriptionId: subscription?.id ?? null,
        provider: BillingProviderType.ASAAS,
        providerPaymentId: payment.providerPaymentId,
        kind: invoice?.kind ?? BillingInvoiceKind.SUBSCRIPTION,
        value: payment.value,
        dueDate: payment.dueDate,
        status: BillingInvoiceStatus.OVERDUE,
        billingType: payment.billingType ?? null,
        invoiceUrl: payment.invoiceUrl ?? null,
        bankSlipUrl: payment.bankSlipUrl ?? null,
      },
      update: {
        status: BillingInvoiceStatus.OVERDUE,
        invoiceUrl: payment.invoiceUrl ?? undefined,
        bankSlipUrl: payment.bankSlipUrl ?? undefined,
      },
    });

    if (
      !subscription ||
      invoice?.kind === BillingInvoiceKind.UPGRADE_PRORATION ||
      subscription.status === SubscriptionStatus.SUSPENDED
    ) {
      return BillingWebhookEventStatus.PROCESSED;
    }

    const now = new Date();
    const graceEndsAt = new Date(
      now.getTime() + GRACE_PERIOD_DAYS * MS_PER_DAY,
    );

    await this.prisma.tenantSubscription.update({
      where: { id: subscription.id },
      data: {
        status: SubscriptionStatus.OVERDUE,
        overdueSince: subscription.overdueSince ?? now,
        graceEndsAt: subscription.graceEndsAt ?? graceEndsAt,
      },
    });

    return BillingWebhookEventStatus.PROCESSED;
  }

  private async handleSubscriptionCanceled(
    event: NormalizedBillingWebhookEvent,
  ): Promise<BillingWebhookEventStatus> {
    const { subscription } = await this.resolveContext(event);
    if (!subscription) return BillingWebhookEventStatus.IGNORED;

    await this.prisma.tenantSubscription.update({
      where: { id: subscription.id },
      data: {
        status: SubscriptionStatus.CANCELED,
        cancelAtPeriodEnd: true,
        canceledAt: subscription.canceledAt ?? new Date(),
      },
    });

    return BillingWebhookEventStatus.PROCESSED;
  }
}
