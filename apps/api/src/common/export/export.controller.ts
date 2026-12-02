import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { CurrentUser } from '../decorators/current-user.decorator';
import { Roles } from '../decorators/roles.decorator';
import { UserThrottlerGuard } from '../guards/user-throttler.guard';
import { PlanEnforcementService } from '../plan/plan-enforcement.service';
import type { JwtPayload } from '../types/jwt-payload.interface';
import { ExportXlsxDto } from './dto/export-xlsx.dto';
import { XlsxExportService } from './xlsx-export.service';

@Controller('export')
export class ExportController {
  constructor(
    private readonly xlsxExportService: XlsxExportService,
    private readonly planEnforcement: PlanEnforcementService,
  ) {}

  @Post('xlsx')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  async exportXlsx(
    @CurrentUser() user: JwtPayload,
    @Body() dto: ExportXlsxDto,
    @Res() res: Response,
  ) {
    if (!user.tenantId) {
      throw new ForbiddenException('Operação disponível apenas para usuários de igreja.');
    }

    await this.planEnforcement.assertFeatureEnabled(user.tenantId, 'exportXlsx');

    const { buffer, fileName } = await this.xlsxExportService.generateBuffer(dto);

    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Length': String(buffer.length),
      'Cache-Control': 'no-store',
    });

    res.send(buffer);
  }
}
