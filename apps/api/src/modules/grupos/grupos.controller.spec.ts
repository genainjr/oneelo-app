import { ExecutionContext, ForbiddenException, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
import type { Request, Response } from 'express';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PlanEnforcementService } from '../../common/plan/plan-enforcement.service';
import { SupabaseStorageService } from '../../common/storage/supabase-storage.service';
import type { JwtPayload } from '../../common/types/jwt-payload.interface';
import { DocumentJobsService } from '../documents/document-jobs.service';
import { ExportGruposDto } from './dto/export-grupos.dto';
import { GruposDocumentRendererService } from './export/grupos-document-renderer.service';
import { GruposController } from './grupos.controller';
import { GruposService } from './grupos.service';

describe('GruposController — RBAC & RolesGuard (BASIC CO_LEADER)', () => {
  let controller: GruposController;
  let gruposService: jest.Mocked<GruposService>;
  let planEnforcement: { assertFeatureEnabled: jest.Mock };
  let documentRenderer: { renderPdf: jest.Mock };
  let documentJobsService: { persistReportExport: jest.Mock };
  let storageService: Record<string, jest.Mock>;
  let rolesGuard: RolesGuard;

  const tenantId = '11111111-1111-4111-8111-111111111111';
  const grupoId = '22222222-2222-4222-8222-222222222222';
  const basicCoLeader: JwtPayload = {
    sub: 'user-co-leader',
    email: 'colider@igreja.com',
    role: Role.BASIC,
    tenantId,
    memberId: '33333333-3333-4333-8333-333333333333',
  };

  function createExecutionContext(
    handlerName: keyof GruposController,
    user: JwtPayload,
  ): ExecutionContext {
    const handler = GruposController.prototype[handlerName];
    return {
      getHandler: () => handler,
      getClass: () => GruposController,
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
  }

  beforeEach(async () => {
    const mockGruposService = {
      findAll: jest.fn(),
      getHealthSummary: jest.fn(),
      listMembrosSemGrupo: jest.fn(),
      findMyGroups: jest.fn(),
      findAllVisualizacao: jest.fn(),
      listMembrosDisponiveis: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateStatus: jest.fn(),
      remove: jest.fn(),
      addOrReactivateMembro: jest.fn(),
      updateMembro: jest.fn(),
      removeMembro: jest.fn(),
      listEncontros: jest.fn(),
      saveEncontro: jest.fn(),
      updateEncontro: jest.fn(),
      preparePdfExportData: jest.fn(),
    };

    documentRenderer = {
      renderPdf: jest.fn(),
    };

    documentJobsService = {
      persistReportExport: jest.fn().mockResolvedValue({ id: 'doc-1' }),
    };

    storageService = {};

    planEnforcement = {
      assertFeatureEnabled: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [GruposController],
      providers: [
        { provide: GruposService, useValue: mockGruposService },
        { provide: PlanEnforcementService, useValue: planEnforcement },
        { provide: GruposDocumentRendererService, useValue: documentRenderer },
        { provide: DocumentJobsService, useValue: documentJobsService },
        { provide: SupabaseStorageService, useValue: storageService },
      ],
    }).compile();

    controller = module.get(GruposController);
    gruposService = module.get(GruposService);
    rolesGuard = new RolesGuard(new Reflector());
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it.each<keyof GruposController>([
    'findAll',
    'getHealthSummary',
    'findMyGroups',
    'findAllVisualizacao',
    'exportPdf',
    'listMembrosDisponiveis',
    'findOne',
    'addMembro',
    'updateMembro',
    'removeMembro',
    'listEncontros',
    'saveEncontro',
    'updateEncontro',
  ])('RolesGuard permite Role.BASIC na rota %s para delegar validacao contextual ao service', (handler) => {
    const ctx = createExecutionContext(handler, basicCoLeader);
    expect(rolesGuard.canActivate(ctx)).toBe(true);
  });

  it.each<keyof GruposController>([
    'listMembrosSemGrupo',
    'create',
    'update',
    'updateStatus',
    'remove',
  ])('RolesGuard continua bloqueando Role.BASIC na rota administrativa %s', (handler) => {
    const ctx = createExecutionContext(handler, basicCoLeader);
    expect(() => rolesGuard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('listMembrosDisponiveis valida plano e encaminha tenantId, grupoId e user ao service', async () => {
    const expected = [{ id: 'm-1', nome: 'Ana Silva', nomeExibicao: 'Ana', status: 'ATIVO' }];
    gruposService.listMembrosDisponiveis.mockResolvedValue(expected as any);

    const result = await controller.listMembrosDisponiveis(basicCoLeader, grupoId);

    expect(planEnforcement.assertFeatureEnabled).toHaveBeenCalledWith(
      tenantId,
      'gruposCrescimento',
    );
    expect(gruposService.listMembrosDisponiveis).toHaveBeenCalledWith(
      tenantId,
      grupoId,
      basicCoLeader,
    );
    expect(result).toEqual(expected);
  });

  it('ExportGruposDto aceita formato=pdf e _t enviados pelo useDocumentShare', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    const parsed = (await pipe.transform(
      { formato: 'pdf', _t: '1796757400676', onlyMyGroups: 'true' },
      { type: 'query', metatype: ExportGruposDto },
    )) as ExportGruposDto;

    expect(parsed.formato).toBe('pdf');
    expect(parsed._t).toBe('1796757400676');
    expect(parsed.onlyMyGroups).toBe(true);
  });

  it('salva PDF de grupos na Central de Documentos apenas quando isAdminOrStaff=true', async () => {
    const createRes = () =>
      ({
        setHeader: jest.fn().mockReturnThis(),
        status: jest.fn().mockReturnThis(),
        end: jest.fn().mockReturnThis(),
        send: jest.fn().mockReturnThis(),
      }) as unknown as Response;
    const req = { headers: {} } as unknown as Request;

    gruposService.preparePdfExportData.mockResolvedValue({
      tenantId,
      organizationName: 'Igreja Teste',
      groupTerminology: 'GRUPOS_CRESCIMENTO',
      isAdminOrStaff: true,
      filters: {},
      summary: {
        gruposAtivos: 1,
        mediaPresencaSemana: 80,
        visitantesSemana: 0,
        relatoriosPendentes: 0,
        membrosSemGrupo: 0,
      },
      groups: [],
      alertasAusencia: [],
    } as any);
    documentRenderer.renderPdf.mockResolvedValue({
      kind: 'single',
      buffer: Buffer.from('%PDF-1.4'),
      mimeType: 'application/pdf',
      fileName: 'saude-grupos.pdf',
      pageCount: 1,
      etag: '"grp-etag"',
    });

    await controller.exportPdf(
      { formato: 'pdf' },
      { ...basicCoLeader, role: Role.ADMIN },
      req,
      createRes(),
    );
    expect(documentJobsService.persistReportExport).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId,
        modulo: 'grupos',
      }),
    );

    documentJobsService.persistReportExport.mockClear();
    gruposService.preparePdfExportData.mockResolvedValue({
      tenantId,
      organizationName: 'Igreja Teste',
      groupTerminology: 'GRUPOS_CRESCIMENTO',
      isAdminOrStaff: false,
      filters: {},
      summary: {
        gruposAtivos: 1,
        mediaPresencaSemana: 80,
        visitantesSemana: 0,
        relatoriosPendentes: 0,
        membrosSemGrupo: 0,
      },
      groups: [],
      alertasAusencia: [],
    } as any);

    await controller.exportPdf({ formato: 'pdf' }, basicCoLeader, req, createRes());
    expect(documentJobsService.persistReportExport).not.toHaveBeenCalled();
  });
});
