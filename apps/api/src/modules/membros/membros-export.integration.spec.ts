import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Role, StatusMembro } from '@prisma/client';
import request from 'supertest';
import { AuditLogService } from '../../common/audit/audit-log.service';
import {
  ChromiumRendererService,
  DocumentCacheService,
  TenantLogoService,
} from '../../common/export';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SupabaseStorageService } from '../../common/storage/supabase-storage.service';
import { AuthService } from '../auth/auth.service';
import { MembrosDocumentRendererService } from './export/membros-document-renderer.service';
import { MemberImportService } from './import/member-import.service';
import { MembrosController } from './membros.controller';
import { MembrosService } from './membros.service';

describe('MembrosController Export Integration (GET /membros/exportacao)', () => {
  let app: INestApplication;

  const mockPrismaClient = {
    membro: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'm1',
          nome: 'Maria Silva',
          status: StatusMembro.ATIVO,
          whatsapp: '11999998888',
          email: 'maria@exemplo.com',
          dataNascimento: new Date('1990-12-15T00:00:00.000Z'),
          tags: [{ tag: { nome: 'Batizada' } }],
          ministerios: [{ ministerio: { nome: 'Louvor' }, role: 'LIDER' }],
        },
      ]),
    },
    tenant: {
      findUnique: jest.fn().mockResolvedValue({
        nome: 'Igreja Batista Central',
        logoUrl: null,
        cidade: 'São Paulo',
        estado: 'SP',
      }),
    },
    ministerio: {
      findFirst: jest.fn().mockResolvedValue(null),
    },
    ministerioMembro: {
      findMany: jest.fn().mockResolvedValue([]),
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MembrosController],
      providers: [
        MembrosService,
        MembrosDocumentRendererService,
        DocumentCacheService,
        {
          provide: TenantLogoService,
          useValue: {
            resolveTenantLogoDataUri: jest.fn().mockResolvedValue(null),
            getLookupLabsLogoDataUri: jest.fn().mockReturnValue(null),
          },
        },
        {
          provide: ChromiumRendererService,
          useValue: {
            runSerialRender: jest.fn((_opts, fn) =>
              fn(
                {
                  newPage: jest.fn().mockResolvedValue({
                    setContent: jest.fn().mockResolvedValue(undefined),
                    pdf: jest.fn().mockResolvedValue(Buffer.from('%PDF-1.4\n/Type /Page\n%%EOF')),
                    close: jest.fn().mockResolvedValue(undefined),
                  }),
                },
                () => 5,
              ),
            ),
            waitForImages: jest.fn().mockResolvedValue(undefined),
            logRenderMetrics: jest.fn(),
            logCacheHitMetrics: jest.fn(),
          },
        },
        { provide: MemberImportService, useValue: {} },
        { provide: PrismaService, useValue: { client: mockPrismaClient } },
        { provide: SupabaseStorageService, useValue: {} },
        { provide: AuthService, useValue: {} },
        { provide: AuditLogService, useValue: {} },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.use((req: any, _res: any, next: () => void) => {
      req.tenantId = 'tenant-1';
      req.user = {
        sub: 'user-1',
        tenantId: 'tenant-1',
        role: Role.ADMIN,
      };
      next();
    });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('returns 200 OK with application/pdf for GET /membros/exportacao?ordenacao=nome&formato=pdf&_t=1797738831827', async () => {
    const res = await request(app.getHttpServer())
      .get('/membros/exportacao?ordenacao=nome&formato=pdf&_t=1797738831827')
      .expect(200);

    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain('attachment; filename="membros-');
  });
});
