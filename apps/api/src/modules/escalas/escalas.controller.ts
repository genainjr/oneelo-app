import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { EscalasService } from './escalas.service';
import { CreateEscalaDto } from './dto/create-escala.dto';
import { UpdateEscalaDto } from './dto/update-escala.dto';
import { FilterEscalaDto } from './dto/filter-escala.dto';
import { FilterEscalaVisualizacaoDto } from './dto/filter-escala-visualizacao.dto';
import { ManageEscalaItemDto } from './dto/manage-escala-item.dto';
import { ConfirmarEscalaItemDto } from './dto/confirmar-escala-item.dto';
import { ReorderDiasDto } from './dto/reorder-dias.dto';
import { ToggleDiaFuncaoOcultaDto } from './dto/toggle-dia-funcao-oculta.dto';
import { EventosElegiveisDto } from './dto/eventos-elegiveis.dto';
import { AddEscalaDiaDto } from './dto/add-escala-dia.dto';
import { UpdateEscalaDiaEventoDto } from './dto/update-escala-dia-evento.dto';
import { ExportEscalaDto } from './dto/export-escala.dto';
import { UpdateAgendamentoExportacaoDto } from './dto/agendamento-exportacao.dto';
import { ExportServiceUnavailableException } from './export/escala-document-renderer.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '@prisma/client';
import type { Request, Response } from 'express';
import { JwtPayload } from '../../common/types/jwt-payload.interface';

@Controller('escalas')
export class EscalasController {
  constructor(private readonly escalasService: EscalasService) {}

  @Post()
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  create(@Body() createEscalaDto: CreateEscalaDto, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.create(tenantId, createEscalaDto, user);
  }

  @Get()
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  findAll(@Query() query: FilterEscalaDto, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.findAll(tenantId, query, user);
  }

  @Get('visualizacao')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  findVisualizacao(
    @Query() query: FilterEscalaVisualizacaoDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.findVisualizacao(tenantId, query, user);
  }

  @Get('agendamento-exportacao')
  @Roles(Role.ADMIN, Role.STAFF)
  getAgendamentoExportacao(@Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    return this.escalasService.getAgendamentoExportacao(tenantId);
  }

  @Patch('agendamento-exportacao')
  @Roles(Role.ADMIN, Role.STAFF)
  updateAgendamentoExportacao(
    @Body() dto: UpdateAgendamentoExportacaoDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    return this.escalasService.updateAgendamentoExportacao(tenantId, dto);
  }

  @Post('agendamento-exportacao/executar-agora')
  @Roles(Role.ADMIN, Role.STAFF)
  executarAgendamentoExportacaoAgora(@Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    return this.escalasService.executarAgendamentoExportacaoAgora(tenantId);
  }

  @Get('documento/:jobId')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async downloadDocumentoEscala(
    @Param('jobId') jobId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    const file = await this.escalasService.downloadDocumentoEscala(tenantId, jobId, user);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    return res.send(file.buffer);
  }

  @Get('exportacao')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async exportar(
    @Query() query: ExportEscalaDto,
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
      const document = await this.escalasService.exportar(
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

  @Get('minhas')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  findMinhas(@Query() query: FilterEscalaVisualizacaoDto, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.findMinhas(tenantId, query, user);
  }

  @Get('pendencias/count')
  @Roles(Role.ADMIN, Role.STAFF)
  countPendencias(@Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    return this.escalasService.countPendencias(tenantId);
  }

  @Get('eventos-elegiveis')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  findEventosElegiveis(
    @Query() query: EventosElegiveisDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.findEventosElegiveis(tenantId, query, user);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  findOne(@Param('id') id: string, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.findOne(tenantId, id, user);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  update(
    @Param('id') id: string,
    @Body() updateEscalaDto: UpdateEscalaDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.update(tenantId, id, updateEscalaDto, user);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  remove(@Param('id') id: string, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.remove(tenantId, id, user);
  }

  // ─── Gestão de Dias ─────────────────────────────

  @Patch(':id/dias/order')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  reorderDias(
    @Param('id') id: string,
    @Body() dto: ReorderDiasDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.reorderDias(tenantId, id, dto, user);
  }

  @Post(':id/dias')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  addDia(
    @Param('id') id: string,
    @Body() dto: AddEscalaDiaDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.addDia(tenantId, id, dto, user);
  }

  @Patch('dias/:diaId/evento')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  updateDiaEvento(
    @Param('diaId') diaId: string,
    @Body() dto: UpdateEscalaDiaEventoDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.updateDiaEvento(tenantId, diaId, dto, user);
  }

  @Delete('dias/:diaId')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  removeDia(@Param('diaId') diaId: string, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.removeDia(tenantId, diaId, user);
  }

  // ─── Gestão de Itens da Escala ─────────────────────────────

  @Post('dias/:diaId/itens')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  addMembro(
    @Param('diaId') diaId: string,
    @Body() manageEscalaItemDto: ManageEscalaItemDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    manageEscalaItemDto.escalaDiaId = diaId;
    return this.escalasService.addMembro(
      tenantId,
      diaId,
      manageEscalaItemDto,
      user,
    );
  }

  @Delete('itens/:itemId')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  removeMembro(@Param('itemId') itemId: string, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.removeMembro(tenantId, itemId, user);
  }

  // ─── Visibilidade de Célula (Dia × Função) ──────────────────

  @Patch('dias/:diaId/funcoes-ocultas')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  toggleDiaFuncaoOculta(
    @Param('diaId') diaId: string,
    @Body() dto: ToggleDiaFuncaoOcultaDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.toggleDiaFuncaoOculta(
      tenantId,
      diaId,
      dto,
      user,
    );
  }

  // ─── Confirmação de Presença pelo Membro ─────────────────────

  @Patch('itens/:itemId/confirmar')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  confirmar(
    @Param('itemId') itemId: string,
    @Body() confirmarEscalaItemDto: ConfirmarEscalaItemDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.confirmar(
      tenantId,
      itemId,
      confirmarEscalaItemDto,
      user,
    );
  }

  // ─── Alteração Direta do Status pelo Administrador/Líder ───

  @Patch('itens/:itemId/status')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  updateItemStatus(
    @Param('itemId') itemId: string,
    @Body() confirmarEscalaItemDto: ConfirmarEscalaItemDto,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.escalasService.updateItemStatus(
      tenantId,
      itemId,
      confirmarEscalaItemDto,
      user,
    );
  }
}
