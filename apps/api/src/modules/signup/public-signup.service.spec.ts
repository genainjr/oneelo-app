import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  AcaoAuditoria,
  FinanceRole,
  Plano,
  Prisma,
  Role,
  StatusAssinatura,
  StatusMembro,
  TenantOrigin,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TurnstileService } from '../../common/security/turnstile.service';
import { AuthService } from '../auth/auth.service';
import { PublicSignupController } from './public-signup.controller';
import { PublicSignupService } from './public-signup.service';

describe('PublicSignupService & PublicSignupController', () => {
  let service: PublicSignupService;
  let prisma: any;
  let authService: any;
  let turnstileService: any;

  const validDto = {
    nomeIgreja: 'Igreja Esperança Viva',
    slug: 'Igreja Esperança Viva',
    nome: 'Pastor Lucas Silva',
    email: 'Lucas@Esperanca.org',
    whatsapp: '+5511999998888',
    senha: 'SenhaForte123',
    confirmarSenha: 'SenhaForte123',
    acceptTerms: true,
    turnstileToken: 'ok',
    website: '',
  };

  beforeEach(() => {
    prisma = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
      },
      membro: {
        create: jest.fn(),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue(null),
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

    authService = {
      createSessionForUser: jest.fn().mockResolvedValue({
        accessToken: 'signed-jwt',
        expiresIn: '1d',
        expiresAt: '2026-12-01T12:00:00.000Z',
        user: {
          id: 'user-1',
          nome: 'Pastor Lucas Silva',
          email: 'lucas@esperanca.org',
          role: Role.ADMIN,
          tenant: {
            nome: 'Igreja Esperança Viva',
            slug: 'igreja-esperanca-viva',
            plano: Plano.GRATUITO,
          },
        },
      }),
    };

    turnstileService = {
      verifyToken: jest.fn().mockResolvedValue({ verified: true, bypassed: false }),
    };

    service = new PublicSignupService(
      prisma as unknown as PrismaService,
      authService as unknown as AuthService,
      turnstileService as unknown as TurnstileService,
    );
  });

  describe('checkSlugAvailability', () => {
    it('rejeita slugs reservados (ex: comecar, termos, privacidade, oneelo)', async () => {
      const res = await service.checkSlugAvailability('comecar');
      expect(res).toEqual({
        available: false,
        normalizedSlug: 'comecar',
        reason: 'RESERVED',
      });
      expect(prisma.tenant.findUnique).not.toHaveBeenCalled();
    });

    it('rejeita slug com formato invalido (menos de 3 caracteres)', async () => {
      const res = await service.checkSlugAvailability('ab');
      expect(res).toEqual({
        available: false,
        normalizedSlug: 'ab',
        reason: 'INVALID_FORMAT',
      });
    });

    it('retorna available false com reason TAKEN sem vazar nome de outra igreja', async () => {
      prisma.tenant.findUnique.mockResolvedValue({ id: 'existing-tenant' });
      const res = await service.checkSlugAvailability('Igreja-Central');
      expect(res).toEqual({
        available: false,
        normalizedSlug: 'igreja-central',
        reason: 'TAKEN',
      });
    });

    it('retorna available true quando disponivel e valido', async () => {
      const res = await service.checkSlugAvailability('Comunidade Graça!');
      expect(res).toEqual({
        available: true,
        normalizedSlug: 'comunidade-graca',
      });
    });
  });

  describe('registerChurch', () => {
    it('rejeita quando honeypot website for preenchido sem chamar transacao nem Turnstile', async () => {
      await expect(
        service.registerChurch({ ...validDto, website: 'http://bot.spam' }, '127.0.0.1'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(turnstileService.verifyToken).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejeita quando acceptTerms for false ou senhas divergirem', async () => {
      await expect(
        service.registerChurch({ ...validDto, acceptTerms: false }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.registerChurch({ ...validDto, confirmarSenha: 'OutraSenha123' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('provisiona atomicamente Tenant GRATUITO/ATIVA/SELF_SERVICE + Membro + User ADMIN + FINANCE_MANAGER + AuditLog', async () => {
      prisma.tenant.create.mockResolvedValue({
        id: 'tenant-new',
        nome: 'Igreja Esperança Viva',
        slug: 'igreja-esperanca-viva',
        plano: Plano.GRATUITO,
        limiteMembros: 50,
        logoUrl: null,
        logoKey: null,
        pwaShortName: null,
        pwaIconUrl: null,
        pwaIconKey: null,
        pwaUpdatedAt: null,
        themePalette: null,
        primaryColor: null,
      });
      prisma.membro.create.mockResolvedValue({ id: 'membro-new' });
      prisma.user.create.mockResolvedValue({
        id: 'user-new',
        nome: 'Pastor Lucas Silva',
        email: 'lucas@esperanca.org',
        role: Role.ADMIN,
        memberId: 'membro-new',
        onboardingCompletedAt: new Date(),
        tenantId: 'tenant-new',
      });

      const res = await service.registerChurch(validDto, '203.0.113.10');

      expect(turnstileService.verifyToken).toHaveBeenCalledWith('ok', '203.0.113.10');
      expect(prisma.tenant.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            slug: 'igreja-esperanca-viva',
            plano: Plano.GRATUITO,
            statusAssinatura: StatusAssinatura.ATIVA,
            limiteMembros: 50,
            origemCadastro: TenantOrigin.SELF_SERVICE,
            termsAcceptedAt: expect.any(Date),
            termsVersion: expect.any(String),
          }),
        }),
      );
      expect(prisma.membro.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: 'tenant-new',
            status: StatusMembro.ATIVO,
            whatsapp: '+5511999998888',
          }),
        }),
      );
      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: 'tenant-new',
            memberId: 'membro-new',
            role: Role.ADMIN,
            status: UserStatus.ACTIVE,
            telefoneLogin: '+5511999998888',
          }),
        }),
      );
      expect(prisma.financePermission.create).toHaveBeenCalledWith({
        data: {
          tenantId: 'tenant-new',
          userId: 'user-new',
          role: FinanceRole.FINANCE_MANAGER,
          createdByUserId: 'user-new',
          updatedByUserId: 'user-new',
        },
      });
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: 'tenant-new',
            userId: 'user-new',
            acao: AcaoAuditoria.CRIAR,
          }),
        }),
      );
      expect(authService.createSessionForUser).toHaveBeenCalled();
      expect(res.accessToken).toBe('signed-jwt');
    });

    it('trata race condition Prisma P2002 na transacao como 409 Conflict amigavel sem vazar outra igreja', async () => {
      const p2002Error = new Prisma.PrismaClientKnownRequestError(
        'Unique constraint failed',
        {
          code: 'P2002',
          clientVersion: '5.0.0',
          meta: { target: ['email'] },
        },
      );
      prisma.$transaction.mockRejectedValueOnce(p2002Error);

      await expect(service.registerChurch(validDto)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('emite cookies access_token e oneelo_tenant_brand no controller sem expor accessToken no JSON', async () => {
      const controller = new PublicSignupController(service);
      jest.spyOn(service, 'registerChurch').mockResolvedValue({
        message: 'Igreja criada com sucesso! Bem-vindo à One Elo.',
        accessToken: 'secret-jwt',
        expiresIn: '1d',
        expiresAt: '2026-12-01T12:00:00.000Z',
        user: {
          id: 'user-1',
          nome: 'Pastor Lucas',
          email: 'lucas@esperanca.org',
          role: Role.ADMIN,
          tenant: {
            nome: 'Igreja Esperança Viva',
            slug: 'igreja-esperanca-viva',
          },
        },
      } as any);

      const res = { cookie: jest.fn() } as any;
      const req = { secure: true, headers: {}, ip: '127.0.0.1' } as any;

      const body = await controller.registerChurch(validDto, res, req);

      expect((body as any).accessToken).toBeUndefined();
      expect(res.cookie).toHaveBeenCalledWith(
        'access_token',
        'secret-jwt',
        expect.objectContaining({ httpOnly: true, secure: true }),
      );
      expect(res.cookie).toHaveBeenCalledWith(
        'oneelo_tenant_brand',
        expect.stringContaining('igreja-esperanca-viva'),
        expect.objectContaining({ httpOnly: false, path: '/' }),
      );
    });
  });
});
