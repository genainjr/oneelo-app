import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  BillingWebhookEventStatus,
  SubscriptionStatus,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MAX_WEBHOOK_REPROCESS_ATTEMPTS } from './billing.constants';
import { BillingWebhookService } from './billing-webhook.service';
import { TenantPlanMaterializerService } from './tenant-plan-materializer.service';

@Injectable()
export class BillingLifecycleService {
  private readonly logger = new Logger(BillingLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly materializer: TenantPlanMaterializerService,
    private readonly webhookService: BillingWebhookService,
  ) {}

  @Cron('0 6 * * *', { timeZone: 'America/Sao_Paulo' })
  async handleScheduledLifecycle(): Promise<void> {
    try {
      const summary = await this.runDailyLifecycle();
      if (
        summary.suspended ||
        summary.ended ||
        summary.scheduledApplied ||
        summary.retriedWebhooks
      ) {
        this.logger.log(
          `Ciclo diário de billing: ${JSON.stringify(summary)}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Erro no cron diário de billing: ${(error as Error).message}`,
      );
    }
  }

  async runDailyLifecycle(now = new Date()): Promise<{
    suspended: number;
    ended: number;
    scheduledApplied: number;
    retriedWebhooks: number;
  }> {
    let suspended = 0;
    let ended = 0;
    let scheduledApplied = 0;
    let retriedWebhooks = 0;

    // 1. Suspender assinaturas OVERDUE ou PENDING_PAYMENT (carência inicial) cuja carência de 7 dias expirou
    const expiredGrace = await this.prisma.tenantSubscription.findMany({
      where: {
        status: {
          in: [SubscriptionStatus.OVERDUE, SubscriptionStatus.PENDING_PAYMENT],
        },
        graceEndsAt: { lt: now },
      },
      select: { id: true, tenantId: true },
    });

    for (const sub of expiredGrace) {
      await this.prisma.$transaction(async (tx) => {
        await (tx as PrismaService).tenantSubscription.update({
          where: { id: sub.id },
          data: { status: SubscriptionStatus.SUSPENDED },
        });
        await this.materializer.suspendToFree(
          sub.tenantId,
          'grace_period_expired',
          tx as PrismaService,
        );
      });
      suspended += 1;
    }

    // 2. Encerrar assinaturas canceladas cujo período pago expirou
    const expiredCanceled = await this.prisma.tenantSubscription.findMany({
      where: {
        cancelAtPeriodEnd: true,
        status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.CANCELED] },
        currentPeriodEnd: { lt: now },
      },
      select: { id: true, tenantId: true },
    });

    for (const sub of expiredCanceled) {
      await this.prisma.$transaction(async (tx) => {
        await (tx as PrismaService).tenantSubscription.update({
          where: { id: sub.id },
          data: {
            status: SubscriptionStatus.ENDED,
            cancelAtPeriodEnd: false,
          },
        });
        await this.materializer.endToFree(
          sub.tenantId,
          'canceled_period_ended',
          tx as PrismaService,
        );
      });
      ended += 1;
    }

    // 3. Aplicar agendamentos (downgrade/ciclo) se período venceu sem cancelamento
    const pendingScheduled = await this.prisma.tenantSubscription.findMany({
      where: {
        status: SubscriptionStatus.ACTIVE,
        cancelAtPeriodEnd: false,
        currentPeriodEnd: { lt: now },
        OR: [
          { scheduledPlano: { not: null } },
          { scheduledCycle: { not: null } },
        ],
      },
      select: {
        id: true,
        tenantId: true,
        plano: true,
        billingCycle: true,
        scheduledPlano: true,
        scheduledCycle: true,
      },
    });

    for (const sub of pendingScheduled) {
      const targetPlano = sub.scheduledPlano ?? sub.plano;
      const targetCycle = sub.scheduledCycle ?? sub.billingCycle;
      await this.prisma.$transaction(async (tx) => {
        await (tx as PrismaService).tenantSubscription.update({
          where: { id: sub.id },
          data: {
            plano: targetPlano,
            billingCycle: targetCycle,
            scheduledPlano: null,
            scheduledCycle: null,
          },
        });
        await this.materializer.activatePlan(
          sub.tenantId,
          targetPlano,
          'scheduled_change_applied',
          tx as PrismaService,
        );
      });
      scheduledApplied += 1;
    }

    // 4. Reprocessar eventos FAILED dentro do limite de tentativas
    const failedEvents = await this.prisma.billingWebhookEvent.findMany({
      where: {
        status: BillingWebhookEventStatus.FAILED,
        attempts: { lt: MAX_WEBHOOK_REPROCESS_ATTEMPTS },
      },
      orderBy: { createdAt: 'asc' },
      take: 25,
      select: { id: true },
    });

    for (const evt of failedEvents) {
      await this.webhookService.reprocessEvent(evt.id);
      retriedWebhooks += 1;
    }

    return { suspended, ended, scheduledApplied, retriedWebhooks };
  }
}
