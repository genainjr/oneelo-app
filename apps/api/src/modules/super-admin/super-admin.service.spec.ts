import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SuperAdminService } from './super-admin.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { TenantMediaService } from '../../common/storage/tenant-media.service';
import { Plano, Role, StatusAssinatura, UserStatus } from '@prisma/client';
import { DEFAULT_UNLIMITED_STORED_LIMIT } from '../../common/utils/tenant-plan';
import { PlanEnforcementService } from '../../common/plan/plan-enforcement.service';
import * as bcrypt from 'bcryptjs';

jest.mock('bcryptjs', () => ({
  compare: jest.fn(),
  hash: jest.fn().mockResolvedValue('hashed_password'),
}));

describe('SuperAdminService', () => {
  let service: SuperAdminService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      tenant: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      user: {
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      financePermission: {
        create: jest.fn(),
      },
      auditLog: {
        create: jest.fn(),
      },
      $transaction: jest.fn().mockImplementation(async (cb) => cb(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SuperAdminService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: { signAsync: jest.fn() } },
        { provide: ConfigService, useValue: { get: jest.fn() } },
        {
          provide: TenantMediaService,
          useValue: {
            uploadTenantLogo: jest.fn(),
            removeTenantLogo: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<SuperAdminService>(SuperAdminService);
  });

  describe('listTenants', () => {
    it('deve incluir limiteMembros na selecao de tenants', async () => {
      prisma.tenant.findMany.mockResolvedValue([]);

      await service.listTenants();

      expect(prisma.tenant.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            limiteMembros: true,
            plano: true,
          }),
        }),
      );
    });
  });

  describe('createTenant', () => {
    const adminId = 'super-admin-id';

    it('deve criar tenant GRATUITO com limite de 50 membros por padrao', async () => {
      prisma.tenant.findUnique.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.tenant.create.mockImplementation(({ data }: any) => ({
        id: 'tenant-1',
        ...data,
      }));
      prisma.user.create.mockResolvedValue({
        id: 'user-1',
        nome: 'Admin',
        email: 'admin@igreja.com',
        role: Role.ADMIN,
      });

      await service.createTenant(
        {
          nome: 'Igreja Gratuita',
          slug: 'igreja-gratuita',
          adminNome: 'Admin',
          adminEmail: 'admin@igreja.com',
          adminSenha: 'password123',
        },
        adminId,
      );

      expect(prisma.tenant.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          plano: Plano.GRATUITO,
          limiteMembros: 50,
        }),
      });
    });

    it('deve criar tenant BASICO com limite de 200 membros', async () => {
      prisma.tenant.findUnique.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.tenant.create.mockImplementation(({ data }: any) => ({
        id: 'tenant-2',
        ...data,
      }));
      prisma.user.create.mockResolvedValue({
        id: 'user-2',
        nome: 'Admin',
        email: 'admin@igreja.com',
        role: Role.ADMIN,
      });

      await service.createTenant(
        {
          nome: 'Igreja Basica',
          slug: 'igreja-basica',
          plano: Plano.BASICO,
          adminNome: 'Admin',
          adminEmail: 'admin@igreja.com',
          adminSenha: 'password123',
        },
        adminId,
      );

      expect(prisma.tenant.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          plano: Plano.BASICO,
          limiteMembros: 200,
        }),
      });
    });

    it('deve criar tenant PROFISSIONAL com limite armazenado de 999999', async () => {
      prisma.tenant.findUnique.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.tenant.create.mockImplementation(({ data }: any) => ({
        id: 'tenant-3',
        ...data,
      }));
      prisma.user.create.mockResolvedValue({
        id: 'user-3',
        nome: 'Admin',
        email: 'admin@igreja.com',
        role: Role.ADMIN,
      });

      await service.createTenant(
        {
          nome: 'Igreja Pro',
          slug: 'igreja-pro',
          plano: Plano.PROFISSIONAL,
          adminNome: 'Admin',
          adminEmail: 'admin@igreja.com',
          adminSenha: 'password123',
        },
        adminId,
      );

      expect(prisma.tenant.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          plano: Plano.PROFISSIONAL,
          limiteMembros: DEFAULT_UNLIMITED_STORED_LIMIT,
        }),
      });
    });

    it('deve respeitar override de limiteMembros informado explicitamente no DTO', async () => {
      prisma.tenant.findUnique.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.tenant.create.mockImplementation(({ data }: any) => ({
        id: 'tenant-4',
        ...data,
      }));
      prisma.user.create.mockResolvedValue({
        id: 'user-4',
        nome: 'Admin',
        email: 'admin@igreja.com',
        role: Role.ADMIN,
      });

      await service.createTenant(
        {
          nome: 'Igreja Custom',
          slug: 'igreja-custom',
          plano: Plano.GRATUITO,
          limiteMembros: 120,
          adminNome: 'Admin',
          adminEmail: 'admin@igreja.com',
          adminSenha: 'password123',
        },
        adminId,
      );

      expect(prisma.tenant.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          plano: Plano.GRATUITO,
          limiteMembros: 120,
        }),
      });
    });
  });

  describe('updateTenant', () => {
    const adminId = 'super-admin-id';

    it('deve sincronizar limiteMembros para 200 ao alterar plano de GRATUITO para BASICO', async () => {
      prisma.tenant.findUnique.mockResolvedValue({
        id: 't-1',
        nome: 'Igreja',
        plano: Plano.GRATUITO,
        limiteMembros: 50,
        ativo: true,
      });
      prisma.tenant.update.mockResolvedValue({ id: 't-1' });

      await service.updateTenant('t-1', { plano: Plano.BASICO }, adminId);

      expect(prisma.tenant.update).toHaveBeenCalledWith({
        where: { id: 't-1' },
        data: expect.objectContaining({
          plano: Plano.BASICO,
          limiteMembros: 200,
        }),
        select: expect.any(Object),
      });
    });

    it('deve sincronizar limiteMembros para 50 ao alterar plano de BASICO para GRATUITO', async () => {
      prisma.tenant.findUnique.mockResolvedValue({
        id: 't-basico',
        nome: 'Igreja',
        plano: Plano.BASICO,
        limiteMembros: 200,
        ativo: true,
      });
      prisma.tenant.update.mockResolvedValue({ id: 't-basico' });

      await service.updateTenant(
        't-basico',
        { plano: Plano.GRATUITO },
        adminId,
      );

      expect(prisma.tenant.update).toHaveBeenCalledWith({
        where: { id: 't-basico' },
        data: expect.objectContaining({
          plano: Plano.GRATUITO,
          limiteMembros: 50,
        }),
        select: expect.any(Object),
      });
    });

    it('deve sincronizar limiteMembros para 50 ao alterar plano de PROFISSIONAL para GRATUITO', async () => {
      prisma.tenant.findUnique.mockResolvedValue({
        id: 't-pro',
        nome: 'Igreja',
        plano: Plano.PROFISSIONAL,
        limiteMembros: DEFAULT_UNLIMITED_STORED_LIMIT,
        ativo: true,
      });
      prisma.tenant.update.mockResolvedValue({ id: 't-pro' });

      await service.updateTenant('t-pro', { plano: Plano.GRATUITO }, adminId);

      expect(prisma.tenant.update).toHaveBeenCalledWith({
        where: { id: 't-pro' },
        data: expect.objectContaining({
          plano: Plano.GRATUITO,
          limiteMembros: 50,
        }),
        select: expect.any(Object),
      });
    });

    it('deve sincronizar limiteMembros para 999999 ao alterar plano para PROFISSIONAL', async () => {
      prisma.tenant.findUnique.mockResolvedValue({
        id: 't-2',
        nome: 'Igreja',
        plano: Plano.BASICO,
        limiteMembros: 200,
        ativo: true,
      });
      prisma.tenant.update.mockResolvedValue({ id: 't-2' });

      await service.updateTenant('t-2', { plano: Plano.PROFISSIONAL }, adminId);

      expect(prisma.tenant.update).toHaveBeenCalledWith({
        where: { id: 't-2' },
        data: expect.objectContaining({
          plano: Plano.PROFISSIONAL,
          limiteMembros: DEFAULT_UNLIMITED_STORED_LIMIT,
        }),
        select: expect.any(Object),
      });
    });

    it('deve respeitar override manual passado explicitamente no updateTenant', async () => {
      prisma.tenant.findUnique.mockResolvedValue({
        id: 't-3',
        nome: 'Igreja',
        plano: Plano.BASICO,
        limiteMembros: 200,
        ativo: true,
      });
      prisma.tenant.update.mockResolvedValue({ id: 't-3' });

      await service.updateTenant('t-3', { limiteMembros: 500 }, adminId);

      expect(prisma.tenant.update).toHaveBeenCalledWith({
        where: { id: 't-3' },
        data: expect.objectContaining({
          limiteMembros: 500,
        }),
        select: expect.any(Object),
      });
    });

    it('deve atualizar slug com sucesso quando novo slug estiver disponivel', async () => {
      prisma.tenant.findUnique
        .mockResolvedValueOnce({
          id: 't-1',
          nome: 'Igreja',
          slug: 'igreja-antiga',
        })
        .mockResolvedValueOnce(null);
      prisma.tenant.update.mockResolvedValue({
        id: 't-1',
        slug: 'igreja-nova',
      });

      await service.updateTenant('t-1', { slug: 'igreja-nova' }, adminId);

      expect(prisma.tenant.update).toHaveBeenCalledWith({
        where: { id: 't-1' },
        data: expect.objectContaining({ slug: 'igreja-nova' }),
        select: expect.any(Object),
      });
    });

    it('deve lancar ConflictException ao tentar atualizar para slug ja existente', async () => {
      prisma.tenant.findUnique
        .mockResolvedValueOnce({
          id: 't-1',
          nome: 'Igreja',
          slug: 'igreja-antiga',
        })
        .mockResolvedValueOnce({ id: 't-outro', slug: 'igreja-existente' });

      await expect(
        service.updateTenant('t-1', { slug: 'igreja-existente' }, adminId),
      ).rejects.toThrow(ConflictException);
    });

    it('deve lancar BadRequestException ao tentar criar ou atualizar tenant com slug reservado', async () => {
      await expect(
        service.createTenant(
          {
            nome: 'Igreja Teste',
            slug: 'login',
            adminNome: 'Admin',
            adminEmail: 'admin@igreja.com',
            adminSenha: 'password123',
          },
          adminId,
        ),
      ).rejects.toThrow(BadRequestException);

      prisma.tenant.findUnique.mockResolvedValueOnce({
        id: 't-1',
        nome: 'Igreja',
        slug: 'igreja-antiga',
      });

      await expect(
        service.updateTenant('t-1', { slug: 'configuracoes' }, adminId),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve resetar limiteMembros defensivamente ao fazer downgrade mesmo quando dto repetir o limite antigo', async () => {
      prisma.tenant.findUnique.mockResolvedValue({
        id: 't-downgrade',
        nome: 'Igreja Pro',
        slug: 'igreja-pro',
        plano: Plano.PROFISSIONAL,
        limiteMembros: DEFAULT_UNLIMITED_STORED_LIMIT,
      });
      prisma.tenant.update.mockResolvedValue({
        id: 't-downgrade',
        plano: Plano.GRATUITO,
        limiteMembros: 50,
      });

      await service.updateTenant(
        't-downgrade',
        { plano: Plano.GRATUITO, limiteMembros: DEFAULT_UNLIMITED_STORED_LIMIT },
        adminId,
      );

      expect(prisma.tenant.update).toHaveBeenCalledWith({
        where: { id: 't-downgrade' },
        data: expect.objectContaining({
          plano: Plano.GRATUITO,
          limiteMembros: 50,
        }),
        select: expect.any(Object),
      });
    });

    it('deve limpar inadimplência, carência, assinatura atrasada e faturas pendentes ao ativar/atualizar plano manualmente', async () => {
      prisma.tenant.findUnique.mockResolvedValue({
        id: 't-delinquent',
        nome: 'Igreja Atrasada',
        slug: 'igreja-atrasada',
        plano: Plano.BASICO,
        limiteMembros: 100,
        ativo: false,
        statusAssinatura: StatusAssinatura.SUSPENSA,
        gracePeriodEndsAt: new Date('2026-01-01T00:00:00Z'),
      });
      prisma.tenant.update.mockResolvedValue({
        id: 't-delinquent',
        plano: Plano.PROFISSIONAL,
        ativo: true,
        statusAssinatura: StatusAssinatura.ATIVA,
      });
      prisma.tenantSubscription = {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([
          { providerSubscriptionId: 'sub_asaas_1' },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      };
      prisma.billingInvoice = {
        findMany: jest.fn().mockResolvedValue([
          { providerPaymentId: 'pay_asaas_1' },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      };
      const mockAsaas = {
        cancelSubscription: jest.fn().mockResolvedValue(undefined),
        cancelPayment: jest.fn().mockResolvedValue(undefined),
      };
      (service as any).asaasProvider = mockAsaas;

      await service.updateTenant(
        't-delinquent',
        { ativo: true, plano: Plano.PROFISSIONAL },
        adminId,
      );

      expect(mockAsaas.cancelSubscription).toHaveBeenCalledWith('sub_asaas_1');
      expect(mockAsaas.cancelPayment).toHaveBeenCalledWith('pay_asaas_1');

      expect(prisma.tenant.update).toHaveBeenCalledWith({
        where: { id: 't-delinquent' },
        data: expect.objectContaining({
          ativo: true,
          plano: Plano.PROFISSIONAL,
          statusAssinatura: StatusAssinatura.ATIVA,
        }),
        select: expect.any(Object),
      });
      expect(prisma.tenantSubscription.updateMany).toHaveBeenCalledWith({
        where: {
          tenantId: 't-delinquent',
          status: {
            in: ['OVERDUE', 'SUSPENDED'],
          },
        },
        data: {
          status: 'ENDED',
          graceEndsAt: null,
          overdueSince: null,
        },
      });
      expect(prisma.billingInvoice.updateMany).toHaveBeenCalledWith({
        where: {
          tenantId: 't-delinquent',
          status: {
            in: ['PENDING', 'OVERDUE'],
          },
        },
        data: {
          status: 'CANCELED',
        },
      });
    });

    it('deve definir statusAssinatura ATIVA quando criar tenant no plano GRATUITO', async () => {
      prisma.tenant.findUnique.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.tenant.create.mockImplementation(({ data }: any) => ({
        id: 'tenant-free-1',
        ...data,
      }));
      prisma.user.create.mockResolvedValue({
        id: 'user-free-1',
        nome: 'Admin',
        email: 'admin@free.com',
        role: Role.ADMIN,
      });

      await service.createTenant(
        {
          nome: 'Igreja Gratuita Ativa',
          slug: 'igreja-gratuita-ativa',
          plano: Plano.GRATUITO,
          adminNome: 'Admin',
          adminEmail: 'admin@free.com',
          adminSenha: 'password123',
        },
        adminId,
      );

      expect(prisma.tenant.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          plano: Plano.GRATUITO,
          statusAssinatura: StatusAssinatura.ATIVA,
        }),
      });
    });

    it('deve bloquear criacao de usuario ADMIN/STAFF acima da cota do plano mesmo pelo Super Admin', async () => {
      prisma.tenant.findUnique.mockResolvedValue({
        id: 'tenant-free',
        nome: 'Igreja Free',
        plano: Plano.GRATUITO,
      });
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.user.count = jest.fn().mockResolvedValue(2);

      const planEnforcement = new PlanEnforcementService(prisma as unknown as PrismaService);
      const enforcedService = new SuperAdminService(
        prisma as unknown as PrismaService,
        { signAsync: jest.fn() } as any,
        { get: jest.fn() } as any,
        { uploadTenantLogo: jest.fn(), removeTenantLogo: jest.fn() } as any,
        planEnforcement,
      );

      await expect(
        enforcedService.createTenantUser(
          'tenant-free',
          {
            nome: 'Terceiro Gestor',
            email: 'terceiro@igreja.com',
            role: Role.STAFF,
          },
          adminId,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('creates a PENDING user without password, links a Membro, and returns activationLink', async () => {
      const tx = {
        membro: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'membro-1' }),
        },
        user: {
          create: jest.fn().mockResolvedValue({
            id: 'user-pending-1',
            nome: 'Maria Silva',
            email: 'maria@igreja.com',
            role: Role.ADMIN,
            status: UserStatus.PENDING,
            memberId: 'membro-1',
            activationExpiresAt: new Date('2026-12-21T00:00:00.000Z'),
            createdAt: new Date('2026-12-18T00:00:00.000Z'),
          }),
        },
        auditLog: {
          create: jest.fn().mockResolvedValue({ id: 'log-1' }),
        },
      };

      const prisma = {
        tenant: {
          findUnique: jest.fn().mockResolvedValue({ id: 'tenant-1', nome: 'Igreja Central' }),
        },
        user: {
          findFirst: jest.fn().mockResolvedValue(null),
          count: jest.fn().mockResolvedValue(0),
        },
        $transaction: jest.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
      };

      const testService = new SuperAdminService(
        prisma as unknown as PrismaService,
        { signAsync: jest.fn() } as any,
        { get: jest.fn((key: string) => (key === 'CORS_ORIGIN' ? 'https://app.oneelo.com.br' : undefined)) } as any,
        { uploadTenantLogo: jest.fn(), removeTenantLogo: jest.fn() } as any,
      );

      const result = await testService.createTenantUser(
        'tenant-1',
        {
          nome: 'Maria Silva',
          email: 'Maria@Igreja.com',
          role: Role.ADMIN,
        },
        adminId,
      );

      expect(tx.membro.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: 'tenant-1',
            nome: 'Maria Silva',
            email: 'maria@igreja.com',
          }),
        }),
      );
      expect(tx.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: 'tenant-1',
            nome: 'Maria Silva',
            email: 'maria@igreja.com',
            senhaHash: null,
            role: Role.ADMIN,
            status: UserStatus.PENDING,
            ativo: false,
            memberId: 'membro-1',
            activationTokenHash: expect.any(String),
            activationExpiresAt: expect.any(Date),
            activationCreatedAt: expect.any(Date),
          }),
        }),
      );
      expect(result.memberId).toBe('membro-1');
      expect(result.activationLink).toMatch(/^https:\/\/app\.oneelo\.com\.br\/activate\/[a-f0-9]{64}$/);
    });
  });
});
