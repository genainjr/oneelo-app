import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BILLING_PROVIDER } from './providers/billing-provider.interface';
import { AsaasBillingProvider } from './providers/asaas-billing.provider';
import { TenantPlanMaterializerService } from './tenant-plan-materializer.service';
import { BillingService } from './billing.service';
import { BillingWebhookService } from './billing-webhook.service';
import { BillingLifecycleService } from './billing-lifecycle.service';
import { BillingController } from './billing.controller';
import { BillingWebhookController } from './billing-webhook.controller';

@Module({
  controllers: [BillingController, BillingWebhookController],
  providers: [
    AsaasBillingProvider,
    {
      provide: BILLING_PROVIDER,
      inject: [ConfigService, AsaasBillingProvider],
      useFactory: (
        configService: ConfigService,
        asaasProvider: AsaasBillingProvider,
      ) => {
        const provider = (
          configService.get<string>('BILLING_PROVIDER') || 'asaas'
        ).toLowerCase();
        if (provider === 'asaas') {
          return asaasProvider;
        }
        return asaasProvider;
      },
    },
    TenantPlanMaterializerService,
    BillingService,
    BillingWebhookService,
    BillingLifecycleService,
  ],
  exports: [
    BillingService,
    BillingWebhookService,
    BillingLifecycleService,
    TenantPlanMaterializerService,
  ],
})
export class BillingModule {}
