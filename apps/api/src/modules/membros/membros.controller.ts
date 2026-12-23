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
  Ip,
  Optional,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PlanEnforcementService } from '../../common/plan/plan-enforcement.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Multer } from 'multer';
import type { Response, Request } from 'express';
import { MembrosService } from './membros.service';
import { CreateMembroUserDto } from './dto/create-membro-user.dto';
import { MemberImportService } from './import/member-import.service';
import { buildMemberImportTemplateBuffer } from './import/member-template.builder';
import { CreateMembroDto } from './dto/create-membro.dto';
import { UpdateMembroDto } from './dto/update-membro.dto';
import { FilterMembrosDto } from './dto/filter-membros.dto';
import { performance } from 'node:perf_hooks';
import { ExportMembrosDto } from './dto/export-membros.dto';
import {
  ExportServiceUnavailableException,
  MembrosDocumentRendererService,
} from './export/membros-document-renderer.service';
import { FilterMembrosVisualizacaoDto } from './dto/filter-membros-visualizacao.dto';
import { BulkTagMembrosDto } from './dto/bulk-tag-membros.dto';
import { ConfirmImportDto } from './dto/import-membros.dto';
import { BulkDeleteMembrosDto } from './dto/bulk-delete-membros.dto';
import { PromoteVisitanteDto } from './dto/promote-visitante.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '@prisma/client';
import type { JwtPayload } from '../../common/types/jwt-payload.interface';
import { MAX_IMAGE_SIZE } from '../../common/storage/image-upload';

@Controller('membros')
export class MembrosController {
  private readonly logger = new Logger(MembrosController.name);

  constructor(
    private readonly membrosService: MembrosService,
    private readonly memberImportService: MemberImportService,
    @Optional()
    private readonly planEnforcement?: PlanEnforcementService,
    @Optional()
    private readonly documentRenderer?: MembrosDocumentRendererService,
  ) {}

  @Post()
  @Roles(Role.ADMIN, Role.STAFF)
  create(@Body() createMembroDto: CreateMembroDto, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    return this.membrosService.create(tenantId, createMembroDto);
  }

  @Get()
  @Roles(Role.ADMIN, Role.STAFF)
  findAll(@Query() query: FilterMembrosDto, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    return this.membrosService.findAll(tenantId, query);
  }

  @Get('visualizacao')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  findVisualizacao(@Query() query: FilterMembrosVisualizacaoDto, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.membrosService.findVisualizacao(tenantId, query, user);
  }

  @Get('aniversariantes')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  findAniversariantes(@Query() query: FilterMembrosVisualizacaoDto, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.membrosService.findAniversariantes(tenantId, query, user);
  }

  @Get('exportacao')
  @Roles(Role.ADMIN, Role.STAFF, Role.BASIC)
  async exportPdf(
    @Query() query: ExportMembrosDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const tenantId = req['tenantId'] as string;

    if (!this.documentRenderer) {
      throw new BadRequestException('Serviço de exportação PDF indisponível.');
    }

    const rawIfNoneMatch = req.headers['if-none-match'];
    const ifNoneMatch = Array.isArray(rawIfNoneMatch)
      ? rawIfNoneMatch.join(', ')
      : rawIfNoneMatch;

    try {
      const queryStart = performance.now();
      const input = await this.membrosService.preparePdfExportData(tenantId, user, query);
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

      res.setHeader('Content-Type', document.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${document.fileName}"`,
      );
      return res.send(document.buffer);
    } catch (error) {
      if (error instanceof ExportServiceUnavailableException) {
        res.setHeader('Retry-After', String(error.retryAfterSeconds));
      } else {
        this.logger.error(
          `Erro ao exportar PDF de membros (tenant=${tenantId}): ${error instanceof Error ? error.message : String(error)}`,
          error instanceof Error ? error.stack : undefined,
        );
      }
      throw error;
    }
  }

  @Post('bulk-tag')
  @Roles(Role.ADMIN, Role.STAFF)
  bulkTag(@Body() bulkTagMembrosDto: BulkTagMembrosDto, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    return this.membrosService.bulkTag(tenantId, bulkTagMembrosDto);
  }

  @Get('importacoes')
  @Roles(Role.ADMIN, Role.STAFF)
  async listImportHistory(
    @CurrentUser() user: JwtPayload,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    if (!user?.tenantId) {
      throw new BadRequestException('Tenant não encontrado para o usuário.');
    }
    const parsedPage = page ? Math.max(1, Number.parseInt(page, 10) || 1) : 1;
    const parsedLimit = limit
      ? Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 10))
      : 10;
    return this.memberImportService.listImportHistory(
      user.tenantId,
      parsedPage,
      parsedLimit,
    );
  }

  @Get('import/template')
  @Roles(Role.ADMIN, Role.STAFF)
  async downloadTemplate(
    @CurrentUser() user: JwtPayload,
    @Res() res: Response,
  ) {
    if (user?.tenantId && this.planEnforcement) {
      await this.planEnforcement.assertFeatureEnabled(
        user.tenantId,
        'memberImportSpreadsheet',
      );
    }
    const buffer = await buildMemberImportTemplateBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="modelo-importacao-membros-oneelo.xlsx"',
    );
    res.send(buffer);
  }

  @Post('import/preview')
  @Roles(Role.ADMIN, Role.STAFF)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024, // 5MB
      },
    }),
  )
  async previewImport(
    @UploadedFile() file: Multer.File,
    @CurrentUser() user: JwtPayload,
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException('Nenhum arquivo enviado para importação.');
    }
    const ext = file.originalname.toLowerCase();
    if (!ext.endsWith('.xlsx') && !ext.endsWith('.csv')) {
      throw new BadRequestException('Apenas arquivos .xlsx ou .csv são aceitos.');
    }
    if (!user.tenantId) {
      throw new BadRequestException('Tenant não encontrado para o usuário.');
    }
    return this.memberImportService.generatePreview(
      user.tenantId,
      file.buffer,
      file.originalname,
    );
  }

  @Post('import/confirm')
  @Roles(Role.ADMIN, Role.STAFF)
  async confirmImport(
    @Body() dto: ConfirmImportDto,
    @CurrentUser() user: JwtPayload,
  ) {
    if (!user.tenantId) {
      throw new BadRequestException('Tenant não encontrado para o usuário.');
    }
    return this.memberImportService.confirmImport(
      user.tenantId,
      user.sub,
      dto,
    );
  }

    @Post('bulk-delete')
  @Roles(Role.ADMIN, Role.STAFF)
  async bulkDeletePost(
    @Body() dto: BulkDeleteMembrosDto,
    @Req() req: Request,
    @Ip() ip?: string,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    if (dto.desativarUsuarios !== undefined || ip !== undefined) {
      return this.membrosService.bulkRemove(tenantId, dto.ids, user?.sub, {
        desativarUsuarios: dto.desativarUsuarios,
        ip,
      });
    }
    return this.membrosService.bulkRemove(tenantId, dto.ids, user?.sub);
  }

  @Delete('bulk')
  @Roles(Role.ADMIN, Role.STAFF)
  async bulkDelete(
    @Body() dto: BulkDeleteMembrosDto,
    @Req() req: Request,
    @Ip() ip?: string,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    if (dto.desativarUsuarios !== undefined || ip !== undefined) {
      return this.membrosService.bulkRemove(tenantId, dto.ids, user?.sub, {
        desativarUsuarios: dto.desativarUsuarios,
        ip,
      });
    }
    return this.membrosService.bulkRemove(tenantId, dto.ids, user?.sub);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.STAFF)
  findOne(@Param('id') id: string, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    return this.membrosService.findOne(tenantId, id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.STAFF)
  update(
    @Param('id') id: string,
    @Body() updateMembroDto: UpdateMembroDto,
    @Req() req: Request,
    @Ip() ip?: string,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.membrosService.update(
      tenantId,
      id,
      updateMembroDto,
      user?.sub,
      ip,
    );
  }

  @Post(':id/promover')
  @Roles(Role.ADMIN, Role.STAFF)
  promover(
    @Param('id') id: string,
    @Body() dto: PromoteVisitanteDto,
    @Req() req: Request,
    @Ip() ip?: string,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.membrosService.promoteVisitante(
      tenantId,
      id,
      dto,
      user?.sub,
      ip,
    );
  }

  @Post(':id/activation-link')
  @Roles(Role.ADMIN, Role.STAFF)
  generateActivationLink(
    @Param('id') id: string,
    @Req() req: Request,
    @Ip() ip?: string,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.membrosService.generateActivationLink(
      tenantId,
      id,
      user.sub,
      ip,
    );
  }

  @Post(':id/criar-usuario')
  @Roles(Role.ADMIN, Role.STAFF)
  createUser(
    @Param('id') id: string,
    @Body() dto: CreateMembroUserDto,
    @Req() req: Request,
    @Ip() ip?: string,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.membrosService.createUserForMember(
      tenantId,
      id,
      dto,
      user?.sub,
      ip,
    );
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.STAFF)
  remove(
    @Param('id') id: string,
    @Query('desativarUsuario') desativarUsuario: string | undefined,
    @Req() req: Request,
    @Ip() ip?: string,
  ) {
    const tenantId = req['tenantId'] as string;
    const user = req['user'] as JwtPayload;
    return this.membrosService.remove(tenantId, id, {
      desativarUsuario: desativarUsuario === 'false' ? false : true,
      actorUserId: user?.sub,
      ip,
    });
  }

  @Post(':id/foto')
  @Roles(Role.ADMIN, Role.STAFF)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: MAX_IMAGE_SIZE,
      },
    }),
  )
  uploadFoto(
    @Param('id') id: string,
    @UploadedFile() file: Multer.File,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] as string;
    return this.membrosService.uploadMemberPhoto(tenantId, id, file);
  }

  @Delete(':id/foto')
  @Roles(Role.ADMIN, Role.STAFF)
  removeFoto(@Param('id') id: string, @Req() req: Request) {
    const tenantId = req['tenantId'] as string;
    return this.membrosService.removeMemberPhoto(tenantId, id);
  }
}
