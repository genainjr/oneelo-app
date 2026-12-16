import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { BillingWebhookService } from './billing-webhook.service';

@Controller('webhooks/billing')
export class BillingWebhookController {
  constructor(private readonly webhookService: BillingWebhookService) {}

  @Public()
  @SkipThrottle()
  @Post('asaas')
  @HttpCode(HttpStatus.OK)
  handleAsaas(
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Body() body: unknown,
  ) {
    return this.webhookService.handleAsaasWebhook(headers, body);
  }
}
