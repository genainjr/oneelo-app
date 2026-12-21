import { Module, forwardRef } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { EscalasModule } from '../escalas/escalas.module';
import { NotificationsController } from './notifications.controller';
import { InternalCronsController } from './internal-crons.controller';
import { NotificationsService } from './notifications.service';
import { NotificationDispatchService } from './services/notification-dispatch.service';
import { NotificationQueueProcessorService } from './services/notification-queue-processor.service';
import { NotificationAutomationRulesService } from './services/notification-automation-rules.service';

@Module({
  imports: [BillingModule, forwardRef(() => EscalasModule)],
  controllers: [NotificationsController, InternalCronsController],
  providers: [
    NotificationsService,
    NotificationDispatchService,
    NotificationQueueProcessorService,
    NotificationAutomationRulesService,
  ],
  exports: [
    NotificationsService,
    NotificationDispatchService,
    NotificationQueueProcessorService,
    NotificationAutomationRulesService,
  ],
})
export class NotificationsModule {}
