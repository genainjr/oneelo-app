import {
  Body,
  Controller,
  Delete,
  Get,
  Logger,
  Optional,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { memoryStorage } from 'multer';
import type { Multer } from 'multer';
import { performance } from 'node:perf_hooks';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ExportServiceUnavailableException } from '../../common/export';
import { MAX_FINANCIAL_RECEIPT_SIZE } from '../../common/storage/image-upload';
import { SupabaseStorageService } from '../../common/storage/supabase-storage.service';
import type { JwtPayload } from '../../common/types/jwt-payload.interface';
import { DocumentJobsService } from '../documents/document-jobs.service';
import { BankStatementImportService } from './bank-statement-import.service';
import {
  ConfirmBankStatementImportDto,
  PreviewBankStatementDto,
} from './dto/bank-statement-import.dto';
import { ConfirmFinancialTransactionDto } from './dto/confirm-financial-transaction.dto';
import { CreateFinancialAccountDto } from './dto/create-financial-account.dto';
import { CreateFinancialCategoryDto } from './dto/create-financial-category.dto';
import { CreateFinancialTransactionDto } from './dto/create-financial-transaction.dto';
import { CreateFinancialTransactionsBatchDto } from './dto/create-financial-transactions-batch.dto';
import { ExportFinanceiroDto } from './dto/export-financeiro.dto';
import { RejectFinancialTransactionDto } from './dto/reject-financial-transaction.dto';
import { UpdateFinancialAccountDto } from './dto/update-financial-account.dto';
import { UpdateFinancialCategoryDto } from './dto/update-financial-category.dto';
import { UpdateFinancialTransactionDto } from './dto/update-financial-transaction.dto';
import { UpdateFinancePermissionDto } from './dto/update-finance-permission.dto';
import { UpdatePixTelaoInfoDto } from './dto/update-pix-telao-info.dto';
import { UpsertTenantPixConfigDto } from './dto/upsert-tenant-pix-config.dto';
import { FinanceiroDocumentRendererService } from './export/financeiro-document-renderer.service';
import { FinancialAccountsService } from './financial-accounts.service';
import { FinancialCategoriesService } from './financial-categories.service';
import { FinancialTransactionsService } from './financial-transactions.service';
import { FinanceiroService } from './financeiro.service';
import { TenantPixConfigService } from './tenant-pix-config.service';

function getClientIp(req: Request): string | undefined {
  const forwardedFor = req.headers['x-forwarded-for'];
  if (typeof forwardedFor === 'string') {
    return forwardedFor.split(',')[0]?.trim();
  }
  return req.ip;
}

@Controller('financeiro')
export class FinanceiroController {
  private readonly logger = new Logger(FinanceiroController.name);

  constructor(
    private readonly financeiroService: FinanceiroService,
    private readonly accountsService: FinancialAccountsService,
    private readonly categoriesService: FinancialCategoriesService,
    private readonly transactionsService: FinancialTransactionsService,
    private readonly documentRenderer: FinanceiroDocumentRendererService,
    private readonly tenantPixConfigService: TenantPixConfigService,
    @Optional()
    private readonly documentJobsService?: DocumentJobsService,
    @Optional()
    private readonly storageService?: SupabaseStorageService,
    @Optional()
    private readonly bankStatementImportService?: BankStatementImportService,
  ) {}

  @Get('pix-config')
  async getPixConfig(@CurrentUser() user: JwtPayload) {
    return this.tenantPixConfigService.getConfig(user.tenantId!, user);
  }

  @Put('pix-config')
  async upsertPixConfig(
    @Body() dto: UpsertTenantPixConfigDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return this.tenantPixConfigService.upsertConfig(
      user.tenantId!,
      user,
      dto,
      getClientIp(req),
    );
  }

  @Patch('pix-config/telao-info')
  async updatePixTelaoInfo(
    @Body() dto: UpdatePixTelaoInfoDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.tenantPixConfigService.updateTelaoInfo(
      user.tenantId!,
      user,
      dto,
    );
  }

  @Get('permissions/me')
  async getMyPermission(@CurrentUser() user: JwtPayload) {
    return this.financeiroService.getPermissionSummary(user.tenantId!, user);
  }

  @Get('permissions')
  async listPermissions(@CurrentUser() user: JwtPayload) {
    return this.financeiroService.listPermissions(user.tenantId!, user);
  }

  @Patch('permissions/users/:id')
  async updateUserPermission(
    @Param('id') id: string,
    @Body() dto: UpdateFinancePermissionDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return this.financeiroService.updateUserPermission(
      user.tenantId!,
      id,
      dto.role,
      user,
      getClientIp(req),
    );
  }

  @Get('accounts')
  async listAccounts(@CurrentUser() user: JwtPayload) {
    return this.accountsService.findAll(user.tenantId!, user);
  }

  @Post('accounts')
  async createAccount(
    @Body() dto: CreateFinancialAccountDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.accountsService.create(user.tenantId!, user, dto);
  }

  @Patch('accounts/:id')
  async updateAccount(
    @Param('id') id: string,
    @Body() dto: UpdateFinancialAccountDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.accountsService.update(user.tenantId!, user, id, dto);
  }

  @Delete('accounts/:id')
  async deactivateAccount(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.accountsService.deactivate(user.tenantId!, user, id);
  }

  @Get('categories')
  async listCategories(@CurrentUser() user: JwtPayload) {
    return this.categoriesService.findAll(user.tenantId!, user);
  }

  @Post('categories')
  async createCategory(
    @Body() dto: CreateFinancialCategoryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.categoriesService.create(user.tenantId!, user, dto);
  }

  @Patch('categories/:id')
  async updateCategory(
    @Param('id') id: string,
    @Body() dto: UpdateFinancialCategoryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.categoriesService.update(user.tenantId!, user, id, dto);
  }

  @Delete('categories/:id')
  async deactivateCategory(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.categoriesService.deactivate(user.tenantId!, user, id);
  }

  @Get('transactions')
  async listTransactions(
    @CurrentUser() user: JwtPayload,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('type') type?: any,
    @Query('status') status?: any,
    @Query('source') source?: any,
    @Query('accountId') accountId?: string,
    @Query('categoryId') categoryId?: string,
    @Query('eventoId') eventoId?: string,
    @Query('memberId') memberId?: string,
    @Query('recurringGroupId') recurringGroupId?: string,
    @Query('description') description?: string,
    @Query('limit') limit?: string,
  ) {
    return this.transactionsService.findAll(user.tenantId!, user, {
      startDate,
      endDate,
      type,
      status,
      source,
      accountId,
      categoryId,
      eventoId,
      memberId,
      recurringGroupId,
      description,
      limit: limit !== undefined ? Number(limit) : undefined,
    });
  }

  @Get('summary')
  async getSummary(
    @CurrentUser() user: JwtPayload,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('accountId') accountId?: string,
  ) {
    return this.transactionsService.getSummary(user.tenantId!, user, {
      startDate,
      endDate,
      accountId,
    });
  }

  @Get('exportacao')
  async exportPdf(
    @Query() query: ExportFinanceiroDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const rawIfNoneMatch = req.headers['if-none-match'];
    const ifNoneMatch = Array.isArray(rawIfNoneMatch)
      ? rawIfNoneMatch.join(', ')
      : rawIfNoneMatch;

    try {
      const queryStart = performance.now();
      const input = await this.transactionsService.prepareExportData(
        user.tenantId!,
        query,
        user,
      );
      const queryMs = Math.round(performance.now() - queryStart);
      const document = await this.documentRenderer.renderPdf(input, {
        ifNoneMatch,
        queryMs,
      });

      res.setHeader('X-Document-Page-Count', String(document.pageCount));
      if (document.etag) {
        res.setHeader('ETag', document.etag);
        res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
      }

      if (document.notModified) {
        return res.status(304).end();
      }

      if (
        document.kind === 'single' &&
        this.documentJobsService &&
        this.storageService
      ) {
        this.documentJobsService
          .persistReportExport({
            storageService: this.storageService,
            tenantId: user.tenantId!,
            userId: user.sub,
            modulo: 'financeiro',
            parametros: {
              modulo: 'financeiro',
              startDate: query.startDate ?? null,
              endDate: query.endDate ?? null,
              status: query.status ?? null,
              type: query.type ?? null,
              source: query.source ?? null,
              accountId: query.accountId ?? null,
              categoryId: query.categoryId ?? null,
              eventoId: query.eventoId ?? null,
              memberId: query.memberId ?? null,
              recurringGroupId: query.recurringGroupId ?? null,
              description: query.description ?? null,
              totalItems: input.items.length,
            },
            document,
          })
          .catch((err) =>
            this.logger.warn(
              `Falha ao registrar extrato financeiro na Central de Documentos: ${err?.message}`,
            ),
          );
      }

      res.setHeader('Content-Type', document.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${document.fileName}"`,
      );
      return res.send(document.buffer);
    } catch (error) {
      if (error instanceof ExportServiceUnavailableException) {
        res.setHeader('Retry-After', String(error.retryAfterSeconds));
      }
      throw error;
    }
  }

  @Post('transactions/batch')
  async createTransactionsBatch(
    @Body() dto: CreateFinancialTransactionsBatchDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return this.transactionsService.createBatch(
      user.tenantId!,
      user,
      dto,
      getClientIp(req),
    );
  }

  @Post('transactions')
  async createTransaction(
    @Body() dto: CreateFinancialTransactionDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return this.transactionsService.create(
      user.tenantId!,
      user,
      dto,
      getClientIp(req),
    );
  }

  @Patch('transactions/:id')
  async updateTransaction(
    @Param('id') id: string,
    @Body() dto: UpdateFinancialTransactionDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return this.transactionsService.update(
      user.tenantId!,
      user,
      id,
      dto,
      getClientIp(req),
    );
  }

  @Patch('transactions/:id/confirm')
  async confirmTransaction(
    @Param('id') id: string,
    @Body() dto: ConfirmFinancialTransactionDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return this.transactionsService.confirm(
      user.tenantId!,
      user,
      id,
      dto,
      getClientIp(req),
    );
  }

  @Patch('transactions/:id/reject')
  async rejectTransaction(
    @Param('id') id: string,
    @Body() dto: RejectFinancialTransactionDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return this.transactionsService.reject(
      user.tenantId!,
      user,
      id,
      dto,
      getClientIp(req),
    );
  }

  @Patch('transactions/:id/cancel')
  async cancelTransaction(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return this.transactionsService.cancel(
      user.tenantId!,
      user,
      id,
      getClientIp(req),
    );
  }

  @Get('transactions/:id/receipt-url')
  async getTransactionReceiptUrl(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.transactionsService.getReceiptSignedUrl(user.tenantId!, user, id);
  }

  @Post('transactions/:id/receipt')
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: MAX_FINANCIAL_RECEIPT_SIZE },
  }))
  async uploadTransactionReceipt(
    @Param('id') id: string,
    @UploadedFile() file: Multer.File,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return this.transactionsService.uploadReceipt(
      user.tenantId!,
      user,
      id,
      file,
      getClientIp(req),
    );
  }

  @Delete('transactions/:id/receipt')
  async removeTransactionReceipt(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return this.transactionsService.removeReceipt(
      user.tenantId!,
      user,
      id,
      getClientIp(req),
    );
  }

  @Post('extrato/preview')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  async previewBankStatementImport(
    @UploadedFile() file: Multer.File,
    @Body() dto: PreviewBankStatementDto,
    @CurrentUser() user: JwtPayload,
  ) {
    if (!file) {
      throw new Error('Arquivo de extrato não enviado.');
    }
    return this.bankStatementImportService!.previewImport(
      user.tenantId!,
      user,
      file.buffer,
      file.originalname,
      dto,
    );
  }

  @Post('extrato/confirm')
  async confirmBankStatementImport(
    @Body() dto: ConfirmBankStatementImportDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.bankStatementImportService!.confirmImport(
      user.tenantId!,
      user,
      dto,
    );
  }
}
