import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { BillingCycle, Role } from '@prisma/client';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { JwtPayload } from '../../common/types/jwt-payload.interface';
import { getClientIp } from '../../common/utils/request-ip';
import { BillingContractPdfService } from './billing-contract-pdf.service';
import { BillingLifecycleService } from './billing-lifecycle.service';
import { BillingService } from './billing.service';
import { ChangePlanDto } from './dto/change-plan.dto';
import { CheckoutDto } from './dto/checkout.dto';
import { ListInvoicesQueryDto } from './dto/list-invoices-query.dto';
import { UpdateBillingProfileDto } from './dto/update-billing-profile.dto';

@Controller('billing')
@Roles(Role.ADMIN)
export class BillingController {
  constructor(
    private readonly billingService: BillingService,
    private readonly lifecycleService: BillingLifecycleService,
    private readonly contractPdfService: BillingContractPdfService,
  ) {}

  @Get('subscription')
  async getSubscription(@CurrentUser() user: JwtPayload) {
    await this.lifecycleService.runDailyLifecycle().catch(() => undefined);
    return this.billingService.getSubscriptionSummary(user.tenantId!);
  }

  @Get('invoices')
  listInvoices(
    @CurrentUser() user: JwtPayload,
    @Query() query: ListInvoicesQueryDto,
  ) {
    return this.billingService.listInvoices(user.tenantId!, query);
  }

  @Get('profile')
  getProfile(@CurrentUser() user: JwtPayload) {
    return this.billingService.getBillingProfile(user.tenantId!);
  }

  @Put('profile')
  upsertProfile(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateBillingProfileDto,
    @Req() req: Request,
  ) {
    return this.billingService.upsertBillingProfile(
      user.tenantId!,
      user.sub,
      dto,
      getClientIp(req),
    );
  }

  @Get('contract')
  getContract(
    @CurrentUser() user: JwtPayload,
    @Query('cycle') cycle?: BillingCycle,
  ) {
    return this.billingService.getContractStatus(user.tenantId!, cycle);
  }

  @Get('contract/preview')
  getContractPreview(@CurrentUser() user: JwtPayload) {
    return this.billingService.getContractDocumentPreview(
      user.tenantId!,
      user.sub,
    );
  }

  @Get('contract/pdf')
  async downloadContractPdf(
    @CurrentUser() user: JwtPayload,
    @Res() res: Response,
  ) {
    const preview = await this.billingService.getContractDocumentPreview(
      user.tenantId!,
      user.sub,
    );
    const pdfBuffer = await this.contractPdfService.generateContractPdf(preview);
    const safeSlug = preview.tenantSlug.replace(/[^a-z0-9-_]/gi, '-');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="contrato-one-elo-${safeSlug}.pdf"`,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(pdfBuffer);
  }

  @Post('checkout')
  @HttpCode(HttpStatus.OK)
  startCheckout(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CheckoutDto,
    @Req() req: Request,
  ) {
    return this.billingService.startCheckout(
      user.tenantId!,
      user.sub,
      dto,
      getClientIp(req),
      req.headers['user-agent'],
    );
  }

  @Post('change-plan')
  @HttpCode(HttpStatus.OK)
  changePlan(
    @CurrentUser() user: JwtPayload,
    @Body() dto: ChangePlanDto,
    @Req() req: Request,
  ) {
    return this.billingService.changePlan(
      user.tenantId!,
      user.sub,
      dto,
      getClientIp(req),
      req.headers['user-agent'],
    );
  }

  @Post('cancel')
  @HttpCode(HttpStatus.OK)
  cancelSubscription(@CurrentUser() user: JwtPayload, @Req() req: Request) {
    return this.billingService.cancelSubscription(
      user.tenantId!,
      user.sub,
      getClientIp(req),
    );
  }

  @Post('cancel/undo')
  @HttpCode(HttpStatus.OK)
  undoCancel(@CurrentUser() user: JwtPayload, @Req() req: Request) {
    return this.billingService.undoCancelSubscription(
      user.tenantId!,
      user.sub,
      getClientIp(req),
    );
  }
}
