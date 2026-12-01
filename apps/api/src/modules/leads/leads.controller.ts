import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { LeadsService } from './leads.service';
import { CreateLeadDto } from './dto/create-lead.dto';
import { CreateUpgradeLeadDto } from './dto/create-upgrade-lead.dto';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/types/jwt-payload.interface';

@Controller('leads')
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Public()
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  async create(@Body() dto: CreateLeadDto) {
    await this.leadsService.create(dto);
    return {
      message: 'Solicitação recebida com sucesso. Entraremos em contato em breve.',
    };
  }

  @Post('upgrade')
  @Roles(Role.ADMIN, Role.STAFF)
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  async createUpgradeLead(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateUpgradeLeadDto,
  ) {
    const lead = await this.leadsService.createUpgradeLead(user, dto);
    return {
      message: 'Solicitação de upgrade enviada com sucesso! Nossa equipe falará com você em breve.',
      lead,
    };
  }
}
