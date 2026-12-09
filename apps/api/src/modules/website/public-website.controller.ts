import {
  Body,
  Controller,
  Delete,
  Get,
  Ip,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { CancelPublicEventTicketDto } from './dto/cancel-public-event-ticket.dto';
import { CreatePublicEventRegistrationDto } from './dto/create-public-event-registration.dto';
import { LookupPublicEventTicketsDto } from './dto/lookup-public-event-tickets.dto';
import { WebsiteService } from './website.service';

@ApiTags('Site Institucional Público')
@Controller('public/site')
@Public()
@UseGuards(ThrottlerGuard)
export class PublicWebsiteController {
  constructor(private readonly websiteService: WebsiteService) {}

  @Get('resolve')
  @Throttle({ default: { ttl: 60_000, limit: 120 } })
  @ApiQuery({
    name: 'domain',
    required: true,
    description: 'Hostname do domínio customizado a resolver',
  })
  @ApiOperation({
    summary: 'Resolve o slug da igreja a partir de um domínio próprio ativo',
  })
  async resolveCustomDomain(@Query('domain') domain: string) {
    return this.websiteService.resolvePublicDomain(domain);
  }

  @Get(':slug')
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @ApiOperation({
    summary: 'Retorna os dados públicos consolidados do site da igreja',
  })
  async getPublicSite(@Param('slug') slug: string) {
    return this.websiteService.getPublicSiteData(slug);
  }

  @Get(':slug/noticias/:noticiaSlug')
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @ApiOperation({
    summary: 'Retorna um informativo público específico da igreja',
  })
  async getPublicNewsItem(
    @Param('slug') slug: string,
    @Param('noticiaSlug') noticiaSlug: string,
  ) {
    return this.websiteService.getPublicNewsBySlug(slug, noticiaSlug);
  }

  @Get(':slug/eventos/:eventoId')
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @ApiOperation({
    summary: 'Retorna detalhes e disponibilidade pública de um evento',
  })
  async getPublicEventDetail(
    @Param('slug') slug: string,
    @Param('eventoId') eventoId: string,
  ) {
    return this.websiteService.getPublicEventDetail(slug, eventoId);
  }

  @Post(':slug/eventos/:eventoId/inscricoes')
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  @ApiOperation({
    summary: 'Realiza inscrição pública gratuita em um evento da igreja',
  })
  async registerPublicForEvent(
    @Param('slug') slug: string,
    @Param('eventoId') eventoId: string,
    @Body() dto: CreatePublicEventRegistrationDto,
    @Ip() ip: string,
  ) {
    return this.websiteService.registerPublicForEvent(
      slug,
      eventoId,
      dto,
      ip,
    );
  }

  @Post(':slug/eventos/:eventoId/ingressos/consultar')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Resgata comprovantes públicos via WhatsApp + nome ou código',
  })
  async lookupPublicTickets(
    @Param('slug') slug: string,
    @Param('eventoId') eventoId: string,
    @Body() dto: LookupPublicEventTicketsDto,
  ) {
    return this.websiteService.lookupPublicTickets(slug, eventoId, dto);
  }

  @Get(':slug/eventos/:eventoId/ingresso/:token')
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @ApiOperation({
    summary: 'Exibe os dados e QR Code do ingresso público do participante',
  })
  async getPublicTicket(
    @Param('slug') slug: string,
    @Param('eventoId') eventoId: string,
    @Param('token') token: string,
  ) {
    return this.websiteService.getPublicTicket(slug, eventoId, token);
  }

  @Delete(':slug/eventos/:eventoId/ingresso/:token')
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  @ApiOperation({
    summary: 'Permite o autocancelamento do ingresso público mediante WhatsApp',
  })
  async cancelPublicTicket(
    @Param('slug') slug: string,
    @Param('eventoId') eventoId: string,
    @Param('token') token: string,
    @Body() dto: CancelPublicEventTicketDto,
  ) {
    return this.websiteService.cancelPublicTicket(slug, eventoId, token, dto);
  }
}
