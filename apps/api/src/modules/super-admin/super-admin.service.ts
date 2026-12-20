import {
  BadRequestException,
  Injectable,
  Optional,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PlanEnforcementService } from '../../common/plan/plan-enforcement.service';
import { JwtPayload } from '../../common/types/jwt-payload.interface';
import { TenantMediaService } from '../../common/storage/tenant-media.service';
import {
  isValidCpf,
  normalizeDocument,
  validateAndDetectDocument,
} from '../billing/billing-document.util';
import { AsaasBillingProvider } from '../billing/providers/asaas-billing.provider';
import { AdminLoginDto } from './dto/admin-login.dto';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { CreateTenantUserDto } from './dto/create-tenant-user.dto';
import { ListAdminLogsQueryDto } from './dto/list-admin-logs-query.dto';
import {
  BillingInvoiceStatus,
  Role,
  AcaoAuditoria,
  FinanceRole,
  StatusAssinatura,
  StatusMembro,
  SubscriptionStatus,
  UserStatus,
  Plano,
} from '@prisma/client';
import { getDefaultStoredMemberLimit } from '../../common/utils/tenant-plan';
import {
  isReservedSlug,
  normalizeSlug,
  RESERVED_SLUG_ERROR_MESSAGE,
} from '../../common/constants/reserved-slugs';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import type { Multer } from 'multer';
import { buildActivationLink } from '../auth/activation-link';
import { AuthService } from '../auth/auth.service';

@Injectable()
export class SuperAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly tenantMediaService: TenantMediaService,
    @Optional()
    private readonly planEnforcement?: PlanEnforcementService,
    @Optional()
    private readonly asaasProvider?: AsaasBillingProvider,
    @Optional()
    private readonly authService?: AuthService,
  ) {}

  async login(dto: AdminLoginDto) {
    const user = await this.prisma.user.findFirst({
      where: {
        email: dto.email,
        tenantId: null,
        role: Role.SUPER_ADMIN,
        ativo: true,
        status: UserStatus.ACTIVE,
      },
    });

    if (!user) throw new UnauthorizedException('Credenciais inválidas.');

    if (!user.senhaHash)
      throw new UnauthorizedException('Credenciais invalidas.');

    const senhaValida = await bcrypt.compare(dto.senha, user.senhaHash);
    if (!senhaValida) throw new UnauthorizedException('Credenciais inválidas.');

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.configService.get<string>('JWT_SECRET'),
      expiresIn: '8h',
    });

    return {
      accessToken,
      user: {
        id: user.id,
        nome: user.nome,
        email: user.email,
        role: user.role,
      },
    };
  }

  async listTenants() {
    const tenants = await this.prisma.tenant.findMany({
      select: {
        id: true,
        nome: true,
        slug: true,
        plano: true,
        limiteMembros: true,
        statusAssinatura: true,
        ativo: true,
        email: true,
        telefone: true,
        idioma: true,
        logoUrl: true,
        logoKey: true,
        origemCadastro: true,
        termsAcceptedAt: true,
        termsVersion: true,
        createdAt: true,
        _count: { select: { users: true } },
        billingProfile: {
          select: {
            documentType: true,
            document: true,
            legalName: true,
            billingEmail: true,
            phone: true,
            address: true,
            legalRepresentativeName: true,
            legalRepresentativeCpf: true,
          },
        },
        subscription: {
          select: {
            status: true,
            providerSubscriptionId: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return tenants.map(({ subscription, ...tenant }) => ({
      ...tenant,
      billingManaged: Boolean(
        subscription?.providerSubscriptionId &&
          subscription.status !== SubscriptionStatus.ENDED,
      ),
    }));
  }

  async createTenant(dto: CreateTenantDto, adminId: string, ip?: string) {
    const cleanSlug = normalizeSlug(dto.slug);
    if (isReservedSlug(cleanSlug)) {
      throw new BadRequestException(RESERVED_SLUG_ERROR_MESSAGE);
    }
    const slugExists = await this.prisma.tenant.findUnique({
      where: { slug: cleanSlug },
    });
    if (slugExists) throw new ConflictException('Slug já está em uso.');

    const emailExists = await this.prisma.user.findFirst({
      where: { email: dto.adminEmail },
    });
    if (emailExists)
      throw new ConflictException('E-mail do administrador já está em uso.');

    const plano = dto.plano ?? Plano.GRATUITO;
    const limiteMembros =
      dto.limiteMembros ?? getDefaultStoredMemberLimit(plano);

    const result = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          nome: dto.nome,
          slug: cleanSlug,
          plano,
          limiteMembros,
          ...(plano === Plano.GRATUITO
            ? { statusAssinatura: StatusAssinatura.ATIVA }
            : {}),
          email: dto.email,
          telefone: dto.telefone,
          idioma: dto.idioma,
        },
      });

      const senhaHash = await bcrypt.hash(dto.adminSenha, 10);
      const adminUser = await tx.user.create({
        data: {
          tenantId: tenant.id,
          nome: dto.adminNome,
          email: dto.adminEmail,
          senhaHash,
          role: Role.ADMIN,
          status: UserStatus.ACTIVE,
          ativo: true,
          activatedAt: new Date(),
        },
        select: { id: true, nome: true, email: true, role: true },
      });

      await tx.financePermission.create({
        data: {
          tenantId: tenant.id,
          userId: adminUser.id,
          role: FinanceRole.FINANCE_MANAGER,
          createdByUserId: adminId,
          updatedByUserId: adminId,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: adminId,
          entidade: 'Tenant',
          entidadeId: tenant.id,
          acao: AcaoAuditoria.CRIAR,
          ipAddress: ip ?? null,
          payloadAfter: {
            nome: dto.nome,
            slug: cleanSlug,
            plano,
            limiteMembros,
          },
        },
      });

      return { tenant, adminUser };
    });

    return result;
  }

  async updateTenant(
    id: string,
    dto: UpdateTenantDto,
    adminId: string,
    ip?: string,
  ) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id } });
    if (!tenant) throw new NotFoundException('Tenant não encontrado.');

    if (dto.slug !== undefined) {
      const cleanSlug = normalizeSlug(dto.slug);
      if (isReservedSlug(cleanSlug)) {
        throw new BadRequestException(RESERVED_SLUG_ERROR_MESSAGE);
      }
      if (cleanSlug !== tenant.slug) {
        const existingSlug = await this.prisma.tenant.findUnique({
          where: { slug: cleanSlug },
        });
        if (existingSlug) {
          throw new ConflictException('Já existe uma igreja com este slug.');
        }
      }
    }

    let newLimiteMembros = dto.limiteMembros;
    if (
      dto.plano !== undefined &&
      dto.plano !== tenant.plano &&
      (newLimiteMembros === undefined ||
        newLimiteMembros === tenant.limiteMembros)
    ) {
      newLimiteMembros = getDefaultStoredMemberLimit(dto.plano);
    }

    if (dto.billingProfile) {
      await this.upsertTenantBillingProfile(id, adminId, dto.billingProfile);
    }

    const shouldClearDelinquency =
      dto.ativo === true ||
      (dto.ativo === undefined && tenant.ativo) ||
      dto.plano !== undefined;

    const updated = await this.prisma.tenant.update({
      where: { id },
      data: {
        ...(dto.nome !== undefined && { nome: dto.nome }),
        ...(dto.slug !== undefined && { slug: normalizeSlug(dto.slug) }),
        ...(dto.plano !== undefined && { plano: dto.plano }),
        ...(newLimiteMembros !== undefined && {
          limiteMembros: newLimiteMembros,
        }),
        ...(dto.ativo !== undefined && { ativo: dto.ativo }),
        ...(shouldClearDelinquency && {
          statusAssinatura: StatusAssinatura.ATIVA,
        }),
        ...(dto.email !== undefined && { email: dto.email?.trim() || null }),
        ...(dto.telefone !== undefined && { telefone: dto.telefone?.trim() || null }),
        ...(dto.idioma !== undefined && { idioma: dto.idioma }),
      },
      select: {
        id: true,
        nome: true,
        slug: true,
        plano: true,
        limiteMembros: true,
        statusAssinatura: true,
        ativo: true,
        email: true,
        telefone: true,
        idioma: true,
        logoUrl: true,
        logoKey: true,
        origemCadastro: true,
        termsAcceptedAt: true,
        termsVersion: true,
        createdAt: true,
        billingProfile: {
          select: {
            documentType: true,
            document: true,
            legalName: true,
            billingEmail: true,
            phone: true,
            address: true,
            legalRepresentativeName: true,
            legalRepresentativeCpf: true,
          },
        },
      },
    });

    if (
      shouldClearDelinquency &&
      typeof this.prisma.tenantSubscription?.updateMany === 'function'
    ) {
      if (
        this.asaasProvider &&
        typeof this.prisma.tenantSubscription?.findMany === 'function'
      ) {
        const subsToCancel = await this.prisma.tenantSubscription.findMany({
          where: {
            tenantId: id,
            status: {
              in: [SubscriptionStatus.OVERDUE, SubscriptionStatus.SUSPENDED],
            },
            providerSubscriptionId: { not: null },
          },
          select: { providerSubscriptionId: true },
        });
        for (const sub of subsToCancel) {
          if (!sub.providerSubscriptionId) continue;
          try {
            await this.asaasProvider.cancelSubscription(
              sub.providerSubscriptionId,
            );
          } catch {
            // Tolerate already-deleted (404) or transient Asaas errors on manual override
          }
        }
      }

      await this.prisma.tenantSubscription.updateMany({
        where: {
          tenantId: id,
          status: {
            in: [SubscriptionStatus.OVERDUE, SubscriptionStatus.SUSPENDED],
          },
        },
        data: {
          status: SubscriptionStatus.ENDED,
          graceEndsAt: null,
          overdueSince: null,
        },
      });
    }

    if (
      shouldClearDelinquency &&
      typeof this.prisma.billingInvoice?.updateMany === 'function'
    ) {
      if (
        this.asaasProvider &&
        typeof this.prisma.billingInvoice?.findMany === 'function'
      ) {
        const invoicesToCancel = await this.prisma.billingInvoice.findMany({
          where: {
            tenantId: id,
            status: {
              in: [BillingInvoiceStatus.PENDING, BillingInvoiceStatus.OVERDUE],
            },
          },
          select: { providerPaymentId: true },
        });
        for (const inv of invoicesToCancel) {
          if (!inv.providerPaymentId) continue;
          try {
            await this.asaasProvider.cancelPayment(inv.providerPaymentId);
          } catch {
            // Tolerate already-deleted (404) or transient Asaas errors on manual override
          }
        }
      }

      await this.prisma.billingInvoice.updateMany({
        where: {
          tenantId: id,
          status: {
            in: [BillingInvoiceStatus.PENDING, BillingInvoiceStatus.OVERDUE],
          },
        },
        data: {
          status: BillingInvoiceStatus.CANCELED,
        },
      });
    }

    const managedSub =
      dto.plano !== undefined &&
      dto.plano !== tenant.plano &&
      typeof this.prisma.tenantSubscription?.findUnique === 'function'
        ? await this.prisma.tenantSubscription.findUnique({
            where: { tenantId: id },
            select: { providerSubscriptionId: true, status: true },
          })
        : null;
    const manualOverrideOnBillingManaged = Boolean(
      managedSub?.providerSubscriptionId &&
        managedSub.status !== SubscriptionStatus.ENDED,
    );

    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        tenantId: id,
        entidade: 'Tenant',
        entidadeId: id,
        acao: AcaoAuditoria.ATUALIZAR,
        ipAddress: ip ?? null,
        payloadBefore: {
          nome: tenant.nome,
          slug: tenant.slug,
          plano: tenant.plano,
          limiteMembros: tenant.limiteMembros,
          ativo: tenant.ativo,
        },
        payloadAfter: {
          ...dto,
          ...(newLimiteMembros !== undefined
            ? { limiteMembros: newLimiteMembros }
            : {}),
          ...(manualOverrideOnBillingManaged
            ? { manualOverrideOnBillingManaged: true }
            : {}),
        } as any,
      },
    });

    return updated;
  }

  async uploadTenantLogo(
    tenantId: string,
    file: Multer.File,
    adminId: string,
    ip?: string,
  ) {
    return this.tenantMediaService.uploadTenantLogo(
      tenantId,
      file,
      adminId,
      ip,
    );
  }

  async removeTenantLogo(tenantId: string, adminId: string, ip?: string) {
    return this.tenantMediaService.removeTenantLogo(tenantId, adminId, ip);
  }

  async createTenantUser(
    tenantId: string,
    dto: CreateTenantUserDto,
    adminId: string,
    ip?: string,
  ) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });
    if (!tenant) throw new NotFoundException('Tenant não encontrado.');

    const normalizedEmail = dto.email.trim().toLowerCase();
    const emailExists = await this.prisma.user.findFirst({
      where: { email: normalizedEmail },
    });
    if (emailExists) throw new ConflictException('E-mail já está em uso.');

    const targetRole = dto.role ?? Role.ADMIN;
    if (targetRole === Role.ADMIN || targetRole === Role.STAFF) {
      const enforcer =
        this.planEnforcement ?? new PlanEnforcementService(this.prisma);
      if (typeof this.prisma.user?.count === 'function') {
        await enforcer.assertCanAddAdminStaffUser(tenantId);
      }
    }

    const token = randomBytes(32).toString('hex');
    const now = new Date();
    const activationTokenHash = createHash('sha256').update(token).digest('hex');
    const activationExpiresAt = new Date(now.getTime() + 72 * 60 * 60 * 1000);

    const newUser = await this.prisma.$transaction(async (tx) => {
      let member = await tx.membro.findFirst({
        where: {
          tenantId,
          email: normalizedEmail,
          user: { is: null },
        },
        select: { id: true },
      });

      if (!member) {
        member = await tx.membro.create({
          data: {
            tenantId,
            nome: dto.nome.trim(),
            email: normalizedEmail,
            status: StatusMembro.ATIVO,
          },
          select: { id: true },
        });
      }

      const createdUser = await tx.user.create({
        data: {
          tenantId,
          nome: dto.nome.trim(),
          email: normalizedEmail,
          senhaHash: null,
          role: targetRole,
          status: UserStatus.PENDING,
          ativo: false,
          memberId: member.id,
          activationTokenHash,
          activationExpiresAt,
          activationCreatedAt: now,
        },
        select: {
          id: true,
          nome: true,
          email: true,
          role: true,
          status: true,
          memberId: true,
          activationExpiresAt: true,
          createdAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: adminId,
          tenantId,
          entidade: 'User',
          entidadeId: createdUser.id,
          acao: AcaoAuditoria.CRIAR,
          ipAddress: ip ?? null,
          payloadAfter: {
            nome: createdUser.nome,
            email: createdUser.email,
            role: createdUser.role,
            status: UserStatus.PENDING,
            memberId: createdUser.memberId,
          },
        },
      });

      return createdUser;
    });

    const activationLink = buildActivationLink(
      token,
      this.configService.get<string>('CORS_ORIGIN'),
      this.configService.get<string>('NODE_ENV'),
    );

    if (newUser.email && this.authService) {
      const tenant = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { nome: true, logoUrl: true },
      });
      void this.authService
        .sendActivationEmail({
          to: newUser.email,
          nome: newUser.nome,
          activationLink,
          tenant,
        })
        .catch(() => undefined);
    }

    return {
      ...newUser,
      activationLink,
    };
  }

  async listAuditLogs(query: ListAdminLogsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    const now = new Date();
    const defaultStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const startDate = query.startDate ? new Date(query.startDate) : defaultStart;
    const endDate = query.endDate ? new Date(query.endDate) : now;

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new BadRequestException('Período inválido.');
    }

    const where: Record<string, unknown> = {
      createdAt: {
        gte: startDate,
        lte: endDate,
      },
    };

    if (query.tenantId) {
      where.tenantId = query.tenantId;
    }

    if (query.category) {
      where.category = query.category;
    }

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { description: { contains: search, mode: 'insensitive' } },
        { actorName: { contains: search, mode: 'insensitive' } },
        { actorEmail: { contains: search, mode: 'insensitive' } },
        { entidade: { contains: search, mode: 'insensitive' } },
        { user: { nome: { contains: search, mode: 'insensitive' } } },
        { user: { email: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          tenant: { select: { id: true, nome: true, slug: true } },
          user: { select: { id: true, nome: true, email: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        id: item.id,
        tenantId: item.tenantId,
        tenantName: item.tenant?.nome ?? null,
        tenantSlug: item.tenant?.slug ?? null,
        userId: item.userId,
        actorName: item.actorName ?? item.user?.nome ?? null,
        actorEmail: item.actorEmail ?? item.user?.email ?? null,
        entidade: item.entidade,
        entidadeId: item.entidadeId,
        acao: item.acao,
        category: item.category ?? 'LEGACY',
        description:
          item.description ?? `${item.acao} em ${item.entidade} (${item.entidadeId})`,
        metadata: item.metadata ?? item.payloadAfter ?? null,
        ipAddress: item.ipAddress,
        createdAt: item.createdAt,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  private async upsertTenantBillingProfile(
    tenantId: string,
    adminId: string,
    dto: NonNullable<UpdateTenantDto['billingProfile']>,
  ) {
    const existing = await this.prisma.tenantBillingProfile.findUnique({
      where: { tenantId },
    });

    const hasAnyValue = Object.values(dto).some(
      (value) => value !== undefined && value !== null && String(value).trim() !== '',
    );
    if (!existing && !hasAnyValue) {
      return;
    }

    let documentType = existing?.documentType;
    let documentDigits = existing?.document;
    if (dto.document !== undefined) {
      const trimmedDoc = dto.document.trim();
      if (trimmedDoc) {
        const validated = validateAndDetectDocument(trimmedDoc);
        documentType = validated.type;
        documentDigits = validated.digits;

        const duplicate = await this.prisma.tenantBillingProfile.findFirst({
          where: {
            document: documentDigits,
            tenantId: { not: tenantId },
          },
          select: { id: true },
        });
        if (duplicate) {
          throw new ConflictException(
            'Este CPF ou CNPJ já está vinculado a outra igreja cadastrada.',
          );
        }
      }
    }

    const legalName =
      dto.legalName !== undefined ? dto.legalName.trim() : existing?.legalName;
    const billingEmail =
      dto.billingEmail !== undefined
        ? dto.billingEmail.trim().toLowerCase()
        : existing?.billingEmail;

    if (!existing && (!documentType || !documentDigits || !legalName || !billingEmail)) {
      throw new BadRequestException(
        'Para criar o perfil de cobrança, informe documento (CPF/CNPJ), razão social e e-mail de cobrança.',
      );
    }

    let legalRepresentativeCpf = existing?.legalRepresentativeCpf ?? null;
    if (dto.legalRepresentativeCpf !== undefined) {
      const trimmedCpf = dto.legalRepresentativeCpf?.trim() ?? '';
      if (!trimmedCpf) {
        legalRepresentativeCpf = null;
      } else {
        const cpfDigits = normalizeDocument(trimmedCpf);
        if (!isValidCpf(cpfDigits)) {
          throw new BadRequestException('CPF do representante legal inválido.');
        }
        legalRepresentativeCpf = cpfDigits;
      }
    }

    await this.prisma.tenantBillingProfile.upsert({
      where: { tenantId },
      create: {
        tenantId,
        documentType: documentType!,
        document: documentDigits!,
        legalName: legalName!,
        billingEmail: billingEmail!,
        phone: dto.phone?.trim() || null,
        address: dto.address?.trim() || null,
        legalRepresentativeName: dto.legalRepresentativeName?.trim() || null,
        legalRepresentativeCpf,
        updatedByUserId: adminId,
      },
      update: {
        ...(documentType && documentDigits
          ? { documentType, document: documentDigits }
          : {}),
        ...(dto.legalName !== undefined && legalName ? { legalName } : {}),
        ...(dto.billingEmail !== undefined && billingEmail ? { billingEmail } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone?.trim() || null } : {}),
        ...(dto.address !== undefined ? { address: dto.address?.trim() || null } : {}),
        ...(dto.legalRepresentativeName !== undefined
          ? { legalRepresentativeName: dto.legalRepresentativeName?.trim() || null }
          : {}),
        ...(dto.legalRepresentativeCpf !== undefined
          ? { legalRepresentativeCpf }
          : {}),
        updatedByUserId: adminId,
      },
    });
  }
}
