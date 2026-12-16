import {
  BadRequestException,
  Controller,
  Get,
  Optional,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage, type Multer } from 'multer';
import { EventosService } from './eventos.service';
import { EventoInscricoesService } from './evento-inscricoes.service';
import { CreateEventoDto } from './dto/create-evento.dto';
import { UpdateEventoDto } from './dto/update-evento.dto';
import { FilterEventosDto } from './dto/filter-eventos.dto';
import { CreateEventosEmLoteDto } from './dto/create-eventos-em-lote.dto';
import { ExportEventoDto } from './dto/export-evento.dto';
import { FilterInscricoesDto } from './dto/filter-inscricoes.dto';
import { CheckinInscricaoDto } from './dto/checkin-inscricao.dto';
import { NotifyAgendaEventoDto } from './dto/notify-agenda-evento.dto';
import { AssistirInscricaoDto } from './dto/assistir-inscricao.dto';
import { FilterMembrosEventoDto } from './dto/filter-membros-evento.dto';
import {
  MAX_IMAGE_SIZE,
  validateImageUpload,
} from '../../common/storage/image-upload';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '@prisma/client';
import type { Request, Response } from 'express';
import { JwtPayload } from '../../common/types/jwt-payload.interface';
import { ExportServiceUnavailableException } from '../../common/export';

@Controller('eventos')
export class EventosController {
  constructor(
    private readonly eventosService: EventosService,
    @Optional()
    private readonly eventoInscricoesService?: EventoInscricoesService,
  ) {}

  @Post()
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  create(@Body() createEventoDto: CreateEventoDto, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventosService.create(tenantId, createEventoDto, user);
  }

  @Post('lote')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  createBatch(
    @Body() dto: CreateEventosEmLoteDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventosService.createBatch(tenantId, dto, user);
  }

  @Get()
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  findAll(@Query() query: FilterEventosDto, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventosService.findAll(tenantId, query, user);
  }

  @Get('exportacao')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async exportar(
    @Query() query: ExportEventoDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    const rawIfNoneMatch = req.headers['if-none-match'];
    const ifNoneMatch = Array.isArray(rawIfNoneMatch)
      ? rawIfNoneMatch.join(', ')
      : rawIfNoneMatch;

    try {
      const document = await this.eventosService.exportar(
        tenantId,
        query,
        user,
        ifNoneMatch,
      );

      res.setHeader('X-Document-Page-Count', String(document.pageCount));
      if (document.etag) {
        res.setHeader('ETag', document.etag);
        res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
      }

      if (document.notModified) {
        return res.status(304).end();
      }

      if (document.kind === 'batch') {
        return res.json({
          files: document.files,
          pageCount: document.pageCount,
        });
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

  @Get('minhas-inscricoes')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  listarMinhasInscricoes(@Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventoInscricoesService!.listarMinhasInscricoes(tenantId, user);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  findOne(@Param('id') id: string, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventosService.findOne(tenantId, id, user);
  }

  @Post(':id/banner')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_IMAGE_SIZE },
    }),
  )
  uploadBanner(
    @Param('id') id: string,
    @UploadedFile() file: Multer.File,
    @Req() req: Request,
  ) {
    validateImageUpload(file, 'banner do evento');
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventosService.uploadBanner(tenantId, id, file, user);
  }

  @Delete(':id/banner')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  removeBanner(@Param('id') id: string, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventosService.removeBanner(tenantId, id, user);
  }

  @Get(':id/membros-disponiveis')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  listarMembrosDisponiveis(
    @Param('id') id: string,
    @Query() query: FilterMembrosEventoDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventoInscricoesService!.listarMembrosDisponiveis(
      tenantId,
      id,
      query,
      user,
    );
  }

  @Post(':id/inscricoes/assistida')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  inscreverMembroAssistido(
    @Param('id') id: string,
    @Body() dto: AssistirInscricaoDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventoInscricoesService!.inscreverMembroAssistido(
      tenantId,
      id,
      dto,
      user,
    );
  }

  @Post(':id/inscricoes')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  confirmarPresenca(@Param('id') id: string, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventoInscricoesService!.confirmarPresencaInterna(
      tenantId,
      id,
      user,
    );
  }

  @Delete(':id/inscricoes/minha')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  cancelarMinhaInscricao(@Param('id') id: string, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventoInscricoesService!.cancelarInscricaoInterna(
      tenantId,
      id,
      user,
    );
  }

  @Get(':id/inscricoes')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  listarInscritos(
    @Param('id') id: string,
    @Query() query: FilterInscricoesDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventoInscricoesService!.listarInscritosEvento(
      tenantId,
      id,
      query,
      user,
    );
  }

  @Post(':id/checkin')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  realizarCheckin(
    @Param('id') id: string,
    @Body() dto: CheckinInscricaoDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventoInscricoesService!.realizarCheckin(
      tenantId,
      id,
      dto,
      user,
    );
  }

  @Post(':id/inscricoes/:inscricaoId/converter-visitante')
  @Roles(Role.ADMIN, Role.STAFF)
  converterEmVisitante(
    @Param('id') id: string,
    @Param('inscricaoId') inscricaoId: string,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    const ip =
      (req.headers['x-forwarded-for'] as string | undefined)
        ?.split(',')[0]
        ?.trim() ?? req.ip;
    return this.eventoInscricoesService!.converterEmVisitante(
      tenantId,
      id,
      inscricaoId,
      user,
      ip,
    );
  }

  @Post(':id/notificar-agenda')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  notificarAgenda(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto?: NotifyAgendaEventoDto,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return dto
      ? this.eventosService.notificarAgendaEvento(tenantId, id, user, dto)
      : this.eventosService.notificarAgendaEvento(tenantId, id, user);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  update(
    @Param('id') id: string,
    @Body() updateEventoDto: UpdateEventoDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventosService.update(tenantId, id, updateEventoDto, user);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  remove(
    @Param('id') id: string,
    @Query('notificarMembros') notificarMembros: string | undefined,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.eventosService.remove(
      tenantId,
      id,
      user,
      notificarMembros !== 'false',
    );
  }
}
