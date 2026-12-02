import { ForbiddenException, ValidationPipe } from '@nestjs/common';
import { Plano, Role } from '@prisma/client';
import type { Response } from 'express';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { JwtPayload } from '../types/jwt-payload.interface';
import { throwPlanFeatureRestricted } from '../utils/tenant-plan';
import { ExportXlsxDto } from './dto/export-xlsx.dto';
import { ExportController } from './export.controller';

describe('ExportController', () => {
  const xlsxExportService = {
    generateBuffer: jest.fn(),
  };
  const planEnforcement = {
    assertFeatureEnabled: jest.fn(),
  };

  const controller = new ExportController(
    xlsxExportService as never,
    planEnforcement as never,
  );

  const basicUser: JwtPayload = {
    sub: 'user-basic',
    email: 'tesoureiro@igreja.org',
    role: Role.BASIC,
    tenantId: 'tenant-1',
  };

  const validDto: ExportXlsxDto = {
    filenamePrefix: 'financeiro',
    sheetName: 'Financeiro',
    columns: [
      { key: 'description', label: 'Descrição', type: 'text' },
      { key: 'amount', label: 'Valor', type: 'currency' },
    ],
    rows: [['Dízimo', 250]],
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('permite ADMIN, STAFF e BASIC com verificacao de plano no servidor', () => {
    expect(Reflect.getMetadata(ROLES_KEY, controller.exportXlsx)).toEqual([
      Role.ADMIN,
      Role.STAFF,
      Role.BASIC,
    ]);
  });

  it('bloqueia com 403 PLAN_FEATURE_RESTRICTED no plano GRATUITO sem gerar planilha', async () => {
    planEnforcement.assertFeatureEnabled.mockImplementation(() => {
      throwPlanFeatureRestricted('exportXlsx');
    });

    const res = { set: jest.fn(), send: jest.fn() } as unknown as Response;

    await expect(
      controller.exportXlsx(basicUser, validDto, res),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(xlsxExportService.generateBuffer).not.toHaveBeenCalled();
  });

  it('gera e retorna stream/buffer .xlsx com headers corretos no plano BASICO/PROFISSIONAL', async () => {
    planEnforcement.assertFeatureEnabled.mockResolvedValue({
      id: 'tenant-1',
      plano: Plano.BASICO,
    });
    const fakeBuffer = Buffer.from('xlsx-binary');
    xlsxExportService.generateBuffer.mockResolvedValue({
      buffer: fakeBuffer,
      fileName: 'financeiro-2026-12-01.xlsx',
    });

    const res = { set: jest.fn(), send: jest.fn() } as unknown as Response;
    await controller.exportXlsx(basicUser, validDto, res);

    expect(planEnforcement.assertFeatureEnabled).toHaveBeenCalledWith(
      'tenant-1',
      'exportXlsx',
    );
    expect(res.set).toHaveBeenCalledWith(
      expect.objectContaining({
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition':
          'attachment; filename="financeiro-2026-12-01.xlsx"',
      }),
    );
    expect(res.send).toHaveBeenCalledWith(fakeBuffer);
  });

  it('valida matriz posicional e limites no ValidationPipe com enableImplicitConversion', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    });

    const parsed = await pipe.transform(
      {
        filenamePrefix: 'membros',
        sheetName: 'Membros',
        columns: [
          { key: 'nome', label: 'Nome', type: 'text' },
          { key: 'idade', label: 'Idade', type: 'number' },
          { key: 'data', label: 'Data', type: 'date' },
        ],
        rows: [
          ['João Silva', 30, null],
          ['Maria', 25, '2026-12-01'],
        ],
      },
      { type: 'body', metatype: ExportXlsxDto },
    );

    expect(parsed.rows).toEqual([
      ['João Silva', 30, null],
      ['Maria', 25, '2026-12-01'],
    ]);

    await expect(
      pipe.transform(
        {
          filenamePrefix: 'membros',
          sheetName: 'Membros',
          columns: [{ key: 'nome', label: 'Nome', type: 'text' }],
          rows: [['Coluna 1', 'Coluna excedente']],
        },
        { type: 'body', metatype: ExportXlsxDto },
      ),
    ).rejects.toThrow();
  });
});
