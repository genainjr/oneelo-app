import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { FinanceRole, MinistryRole, Plano, Role, StatusMembro } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/common/prisma/prisma.service';
import { TurnstileService } from '../../src/common/security/turnstile.service';
import { resolveSafeE2eDatabaseUrl } from './e2e-db-safety';

export interface E2eUserSession {
  userId: string;
  memberId?: string;
  email: string;
  password: string;
  cookie: string;
  role: Role;
}

export interface E2eTenantContext {
  tenantId: string;
  slug: string;
  plano: Plano;
  admin: E2eUserSession;
  staff: E2eUserSession;
  basic: E2eUserSession;
}

export function extractCookieHeader(setCookie: string[] | string | undefined): string {
  if (!setCookie) return '';
  const list = Array.isArray(setCookie) ? setCookie : [setCookie];
  return list.map((c) => c.split(';')[0]).join('; ');
}

export class E2eTestHarness {
  public app!: INestApplication;
  public prisma!: PrismaService;
  private readonly createdTenantIds = new Set<string>();
  private readonly createdSuperAdminIds = new Set<string>();

  async init(): Promise<void> {
    resolveSafeE2eDatabaseUrl();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .overrideProvider(TurnstileService)
      .useValue({
        verifyToken: async () => ({ verified: true, bypassed: true }),
      })
      .compile();

    this.app = moduleRef.createNestApplication({ bodyParser: false });
    const httpAdapter = this.app.getHttpAdapter().getInstance();
    httpAdapter.set('trust proxy', 1);

    this.app.use('/api/export/xlsx', json({ limit: '5mb' }));
    this.app.use(json({ limit: '100kb' }));
    this.app.use(urlencoded({ extended: true, limit: '100kb' }));
    this.app.setGlobalPrefix('api');
    this.app.use(cookieParser());
    this.app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await this.app.init();
    this.prisma = this.app.get(PrismaService);
  }

  get server() {
    return this.app.getHttpServer();
  }

  trackTenant(tenantId: string): void {
    this.createdTenantIds.add(tenantId);
  }

  async loginSession(email: string, senha: string): Promise<string> {
    const res = await request(this.server)
      .post('/api/auth/login')
      .send({ email, senha })
      .expect(200);
    return extractCookieHeader(res.headers['set-cookie']);
  }

  async createSuperAdminSession(): Promise<E2eUserSession> {
    const id = randomUUID().slice(0, 8);
    const email = `e2e-superadmin-${id}@test.local`;
    const password = 'E2ePassword@123';
    const senhaHash = await bcrypt.hash(password, 6);

    const user = await this.prisma.user.create({
      data: {
        nome: `Super Admin E2E ${id}`,
        email,
        senhaHash,
        role: Role.SUPER_ADMIN,
        ativo: true,
        onboardingCompletedAt: new Date(),
      },
    });
    this.createdSuperAdminIds.add(user.id);

    const adminRes = await request(this.server)
      .post('/api/admin/auth/login')
      .send({ email, senha: password })
      .expect(200);
    const cookie = extractCookieHeader(adminRes.headers['set-cookie']);
    return {
      userId: user.id,
      email,
      password,
      cookie,
      role: Role.SUPER_ADMIN,
    };
  }

  async createTenantWithSessions(options?: {
    suitePrefix?: string;
    plano?: Plano;
  }): Promise<E2eTenantContext> {
    const uid = randomUUID().slice(0, 8);
    const prefix = options?.suitePrefix || 'suite';
    const slug = `e2e-${prefix}-${uid}`.toLowerCase();
    const plano = options?.plano ?? Plano.PROFISSIONAL;
    const password = 'E2ePassword@123';
    const senhaHash = await bcrypt.hash(password, 6);

    const tenant = await this.prisma.tenant.create({
      data: {
        nome: `Igreja E2E ${prefix} ${uid}`,
        slug,
        plano,
        ativo: true,
      },
    });
    this.createdTenantIds.add(tenant.id);

    const createRoleUser = async (
      role: Role,
      label: string,
      withMember: boolean,
    ): Promise<E2eUserSession> => {
      const email = `${slug}-${label}@test.local`;
      let memberId: string | undefined;
      if (withMember) {
        const membro = await this.prisma.membro.create({
          data: {
            tenantId: tenant.id,
            nome: `${label.toUpperCase()} E2E ${uid}`,
            email,
            status: StatusMembro.ATIVO,
          },
        });
        memberId = membro.id;
      }

      const user = await this.prisma.user.create({
        data: {
          tenantId: tenant.id,
          memberId,
          nome: `${label.toUpperCase()} E2E ${uid}`,
          email,
          senhaHash,
          role,
          ativo: true,
          onboardingCompletedAt: new Date(),
        },
      });

      const cookie = await this.loginSession(email, password);
      return {
        userId: user.id,
        memberId,
        email,
        password,
        cookie,
        role,
      };
    };

    const admin = await createRoleUser(Role.ADMIN, 'admin', true);
    const staff = await createRoleUser(Role.STAFF, 'staff', true);
    const basic = await createRoleUser(Role.BASIC, 'basic', true);

    return {
      tenantId: tenant.id,
      slug,
      plano,
      admin,
      staff,
      basic,
    };
  }

  async createMemberUserSession(
    tenantId: string,
    slug: string,
    label: string,
    options?: {
      role?: Role;
      financeRole?: FinanceRole;
      ministryLeader?: { ministerioId: string; ministryRole: MinistryRole };
    },
  ): Promise<E2eUserSession> {
    const uid = randomUUID().slice(0, 6);
    const email = `${slug}-${label}-${uid}@test.local`;
    const password = 'E2ePassword@123';
    const senhaHash = await bcrypt.hash(password, 6);
    const role = options?.role ?? Role.BASIC;

    const membro = await this.prisma.membro.create({
      data: {
        tenantId,
        nome: `${label} ${uid}`,
        email,
        status: StatusMembro.ATIVO,
      },
    });

    const user = await this.prisma.user.create({
      data: {
        tenantId,
        memberId: membro.id,
        nome: `${label} ${uid}`,
        email,
        senhaHash,
        role,
        ativo: true,
        onboardingCompletedAt: new Date(),
      },
    });

    if (options?.financeRole) {
      await this.prisma.financePermission.create({
        data: {
          tenantId,
          userId: user.id,
          role: options.financeRole,
        },
      });
    }

    if (options?.ministryLeader) {
      await this.prisma.ministerioMembro.create({
        data: {
          ministerioId: options.ministryLeader.ministerioId,
          membroId: membro.id,
          role: options.ministryLeader.ministryRole,
          podeSerEscalado: true,
        },
      });
    }

    const cookie = await this.loginSession(email, password);
    return {
      userId: user.id,
      memberId: membro.id,
      email,
      password,
      cookie,
      role,
    };
  }

  async cleanupTenant(tenantId: string): Promise<void> {
    await this.prisma.documentJob.deleteMany({ where: { tenantId } });
    await this.prisma.notificationRecipient.deleteMany({
      where: { notification: { tenantId } },
    });
    await this.prisma.notification.deleteMany({ where: { tenantId } });
    await this.prisma.auditLog.deleteMany({ where: { tenantId } });

    await this.prisma.escalaItem.deleteMany({
      where: { escalaDia: { escala: { tenantId } } },
    });
    await this.prisma.escalaDia.deleteMany({
      where: { escala: { tenantId } },
    });
    await this.prisma.escala.deleteMany({ where: { tenantId } });

    await this.prisma.eventoInscricao.deleteMany({
      where: { tenantId },
    });
    await this.prisma.eventoMinisterio.deleteMany({
      where: { evento: { tenantId } },
    });
    await this.prisma.evento.deleteMany({ where: { tenantId } });

    await this.prisma.compatibilidadeFuncao.deleteMany({ where: { tenantId } });
    const ministerioIds = (
      await this.prisma.ministerio.findMany({
        where: { tenantId },
        select: { id: true },
      })
    ).map((m) => m.id);
    if (ministerioIds.length > 0) {
      await this.prisma.ministerioMembroFuncao.deleteMany({
        where: { ministerioId: { in: ministerioIds } },
      });
    }
    await this.prisma.ministerioMembro.deleteMany({
      where: { ministerio: { tenantId } },
    });
    await this.prisma.ministerioFuncao.deleteMany({
      where: { ministerio: { tenantId } },
    });
    await this.prisma.ministerio.deleteMany({ where: { tenantId } });

    await this.prisma.membroTag.deleteMany({
      where: { membro: { tenantId } },
    });
    await this.prisma.tag.deleteMany({ where: { tenantId } });
    await this.prisma.solicitacaoCadastroMembro.deleteMany({ where: { tenantId } });

    await this.prisma.financialTransaction.deleteMany({ where: { tenantId } });
    await this.prisma.financialCategory.deleteMany({ where: { tenantId } });
    await this.prisma.financialAccount.deleteMany({ where: { tenantId } });
    await this.prisma.tenantPixConfig.deleteMany({ where: { tenantId } });
    await this.prisma.financePermission.deleteMany({ where: { tenantId } });

    await this.prisma.user.deleteMany({ where: { tenantId } });
    await this.prisma.membro.deleteMany({ where: { tenantId } });
    await this.prisma.tenant.deleteMany({ where: { id: tenantId } });

    this.createdTenantIds.delete(tenantId);
  }

  async cleanupOrphanE2eTenants(): Promise<void> {
    const orphans = await this.prisma.tenant.findMany({
      where: { slug: { startsWith: 'e2e-' } },
      select: { id: true },
    });
    for (const orphan of orphans) {
      await this.cleanupTenant(orphan.id);
    }
  }

  async close(): Promise<void> {
    for (const tenantId of Array.from(this.createdTenantIds)) {
      await this.cleanupTenant(tenantId);
    }
    if (this.createdSuperAdminIds.size > 0) {
      await this.prisma.user.deleteMany({
        where: { id: { in: Array.from(this.createdSuperAdminIds) } },
      });
      this.createdSuperAdminIds.clear();
    }
    if (this.app) {
      await this.app.close();
    }
  }
}
