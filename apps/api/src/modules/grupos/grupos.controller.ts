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
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { Request, Response } from 'express';
import { performance } from 'node:perf_hooks';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PlanEnforcementService } from '../../common/plan/plan-enforcement.service';
import { SupabaseStorageService } from '../../common/storage/supabase-storage.service';
import type { JwtPayload } from '../../common/types/jwt-payload.interface';
import { DocumentJobsService } from '../documents/document-jobs.service';
import { CreateGrupoDto } from './dto/create-grupo.dto';
import { ExportGruposDto } from './dto/export-grupos.dto';
import { FilterGruposDto } from './dto/filter-grupos.dto';
import { AddGrupoMembroDto, UpdateGrupoMembroDto } from './dto/manage-grupo-membro.dto';
import { SaveGrupoEncontroDto } from './dto/save-grupo-encontro.dto';
import { UpdateGrupoDto, UpdateGrupoStatusDto } from './dto/update-grupo.dto';
import {
  ExportServiceUnavailableException,
  GruposDocumentRendererService,
} from './export/grupos-document-renderer.service';
import { GruposService } from './grupos.service';

@ApiTags('grupos')
@ApiBearerAuth()
@Controller('grupos')
export class GruposController {
  private readonly logger = new Logger(GruposController.name);

  constructor(
    private readonly gruposService: GruposService,
    private readonly planEnforcement: PlanEnforcementService,
    private readonly documentRenderer: GruposDocumentRendererService,
    @Optional()
    private readonly documentJobsService?: DocumentJobsService,
    @Optional()
    private readonly storageService?: SupabaseStorageService,
  ) {}

  private async ensurePlanAccess(user: JwtPayload) {
    await this.planEnforcement.assertFeatureEnabled(user.tenantId!, 'gruposCrescimento');
  }

  @Get()
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async findAll(@CurrentUser() user: JwtPayload, @Query() filters: FilterGruposDto) {
    await this.ensurePlanAccess(user);
    return this.gruposService.findAll(user.tenantId!, filters, user);
  }

  @Get('resumo-saude')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async getHealthSummary(@CurrentUser() user: JwtPayload) {
    await this.ensurePlanAccess(user);
    return this.gruposService.getHealthSummary(user.tenantId!, user);
  }

  @Get('membros-sem-grupo')
  @Roles(Role.ADMIN, Role.STAFF)
  async listMembrosSemGrupo(@CurrentUser() user: JwtPayload) {
    await this.ensurePlanAccess(user);
    return this.gruposService.listMembrosSemGrupo(user.tenantId!);
  }

  @Get('meus')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async findMyGroups(@CurrentUser() user: JwtPayload) {
    await this.ensurePlanAccess(user);
    return this.gruposService.findMyGroups(user.tenantId!, user);
  }

  @Get('visualizacao')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async findAllVisualizacao(@CurrentUser() user: JwtPayload) {
    await this.ensurePlanAccess(user);
    return this.gruposService.findAllVisualizacao(user.tenantId!, user);
  }

  @Get('exportacao')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async exportPdf(
    @Query() query: ExportGruposDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.ensurePlanAccess(user);

    const rawIfNoneMatch = req.headers['if-none-match'];
    const ifNoneMatch = Array.isArray(rawIfNoneMatch)
      ? rawIfNoneMatch.join(', ')
      : rawIfNoneMatch;

    try {
      const queryStart = performance.now();
      const input = await this.gruposService.preparePdfExportData(
        user.tenantId!,
        user,
        query,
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
        input.isAdminOrStaff &&
        this.documentJobsService &&
        this.storageService
      ) {
        this.documentJobsService
          .persistReportExport({
            storageService: this.storageService,
            tenantId: user.tenantId!,
            userId: user.sub,
            modulo: 'grupos',
            parametros: {
              modulo: 'grupos',
              search: query.search ?? null,
              perfil: query.perfil ?? null,
              onlyMyGroups: Boolean(query.onlyMyGroups),
              groupTerminology: input.groupTerminology,
              groupTerminologyCustom: input.groupTerminologyCustom ?? null,
              totalGroups: input.groups.length,
            },
            document,
          })
          .catch((err) =>
            this.logger.warn(
              `Falha ao registrar relatório de grupos na Central de Documentos: ${err?.message}`,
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

  @Get(':id/membros-disponiveis')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async listMembrosDisponiveis(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.listMembrosDisponiveis(user.tenantId!, id, user);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async findOne(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    await this.ensurePlanAccess(user);
    return this.gruposService.findOne(user.tenantId!, id, user);
  }

  @Post()
  @Roles(Role.ADMIN, Role.STAFF)
  async create(@CurrentUser() user: JwtPayload, @Body() dto: CreateGrupoDto) {
    await this.ensurePlanAccess(user);
    return this.gruposService.create(user.tenantId!, dto);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.STAFF)
  async update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateGrupoDto,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.update(user.tenantId!, id, dto);
  }

  @Patch(':id/status')
  @Roles(Role.ADMIN, Role.STAFF)
  async updateStatus(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateGrupoStatusDto,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.updateStatus(user.tenantId!, id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.STAFF)
  async remove(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    await this.ensurePlanAccess(user);
    return this.gruposService.remove(user.tenantId!, id);
  }

  @Post(':id/membros')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async addMembro(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: AddGrupoMembroDto,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.addOrReactivateMembro(user.tenantId!, id, dto, user);
  }

  @Patch(':id/membros/:membroId')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async updateMembro(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('membroId') membroId: string,
    @Body() dto: UpdateGrupoMembroDto,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.updateMembro(user.tenantId!, id, membroId, dto, user);
  }

  @Delete(':id/membros/:membroId')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async removeMembro(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('membroId') membroId: string,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.removeMembro(user.tenantId!, id, membroId, user);
  }

  @Get(':id/encontros')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async listEncontros(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    await this.ensurePlanAccess(user);
    return this.gruposService.listEncontros(user.tenantId!, id, user);
  }

  @Post(':id/encontros')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async saveEncontro(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: SaveGrupoEncontroDto,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.saveEncontro(user.tenantId!, id, dto, user);
  }

  @Patch(':id/encontros/:encontroId')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async updateEncontro(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('encontroId') encontroId: string,
    @Body() dto: SaveGrupoEncontroDto,
  ) {
    await this.ensurePlanAccess(user);
    return this.gruposService.updateEncontro(user.tenantId!, id, encontroId, dto, user);
  }
}
