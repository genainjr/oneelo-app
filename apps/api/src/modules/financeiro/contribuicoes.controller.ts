import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { memoryStorage } from 'multer';
import type { Multer } from 'multer';
import { performance } from 'node:perf_hooks';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ExportServiceUnavailableException } from '../../common/export';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { MAX_FINANCIAL_RECEIPT_SIZE } from '../../common/storage/image-upload';
import type { JwtPayload } from '../../common/types/jwt-payload.interface';
import { ContribuicoesService } from './contribuicoes.service';
import { CreateMemberContributionDto } from './dto/create-member-contribution.dto';
import { FinanceiroDocumentRendererService } from './export/financeiro-document-renderer.service';

function getClientIp(req: Request): string | undefined {
  const forwardedFor = req.headers['x-forwarded-for'];
  if (typeof forwardedFor === 'string') {
    return forwardedFor.split(',')[0]?.trim();
  }
  return req.ip;
}

@Controller('minhas-contribuicoes')
export class ContribuicoesController {
  constructor(
    private readonly contribuicoesService: ContribuicoesService,
    private readonly documentRenderer: FinanceiroDocumentRendererService,
  ) {}

  @Get('exportacao')
  async exportAnnualReceiptPdf(
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
    @Res() res: Response,
    @Query('ano') ano?: string,
    @Query('year') year?: string,
  ) {
    const rawIfNoneMatch = req.headers['if-none-match'];
    const ifNoneMatch = Array.isArray(rawIfNoneMatch)
      ? rawIfNoneMatch.join(', ')
      : rawIfNoneMatch;

    try {
      const queryStart = performance.now();
      const input = await this.contribuicoesService.prepareAnnualReceiptExportData(
        user.tenantId!,
        user,
        ano ?? year,
      );
      const queryMs = Math.round(performance.now() - queryStart);
      const document = await this.documentRenderer.renderMemberAnnualReceiptPdf(
        input,
        {
          ifNoneMatch,
          queryMs,
        },
      );

      res.setHeader('X-Document-Page-Count', String(document.pageCount));
      if (document.etag) {
        res.setHeader('ETag', document.etag);
        res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
      }

      if (document.notModified) {
        return res.status(304).end();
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

  @Get('pix')
  async getPixInfo(
    @CurrentUser() user: JwtPayload,
    @Query('amount') amount?: string,
  ) {
    return this.contribuicoesService.getMemberPixInfo(user.tenantId!, user, amount);
  }

  @Get()
  async listMyContributions(
    @CurrentUser() user: JwtPayload,
    @Query('year') year?: string,
  ) {
    return this.contribuicoesService.listMyContributions(user.tenantId!, user, year);
  }

  @Post()
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_FINANCIAL_RECEIPT_SIZE },
    }),
  )
  async createMyContribution(
    @Body() dto: CreateMemberContributionDto,
    @UploadedFile() file: Multer.File,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return this.contribuicoesService.createMyContribution(
      user.tenantId!,
      user,
      dto,
      file,
      getClientIp(req),
    );
  }

  @Delete(':id')
  async deleteMyContribution(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return this.contribuicoesService.deleteMyPendingContribution(
      user.tenantId!,
      user,
      id,
      getClientIp(req),
    );
  }

  @Get(':id/receipt-url')
  async getMyReceiptUrl(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.contribuicoesService.getMyReceiptSignedUrl(user.tenantId!, user, id);
  }
}
