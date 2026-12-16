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
import { AdminLoginDto } from './dto/admin-login.dto';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { CreateTenantUserDto } from './dto/create-tenant-user.dto';
import { ListAdminLogsQueryDto } from './dto/list-admin-logs-query.dto';
import {
  Role,
  AcaoAuditoria,
  FinanceRole,
  StatusAssinatura,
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
import type { Multer } from 'multer';

@Injectable()
export class SuperAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly tenantMediaService: TenantMediaService,
    @Optional()
    private readonly planEnforcement?: PlanEnforcementService,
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
      },
    });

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

    const emailExists = await this.prisma.user.findFirst({
      where: { email: dto.email },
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

    const senhaHash = await bcrypt.hash(dto.senha, 10);
    const newUser = await this.prisma.user.create({
      data: {
        tenantId,
        nome: dto.nome,
        email: dto.email,
        senhaHash,
        role: targetRole,
        status: UserStatus.ACTIVE,
        ativo: true,
        activatedAt: new Date(),
      },
      select: {
        id: true,
        nome: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        tenantId,
        entidade: 'User',
        entidadeId: newUser.id,
        acao: AcaoAuditoria.CRIAR,
        ipAddress: ip ?? null,
        payloadAfter: { nome: dto.nome, email: dto.email, role: dto.role },
      },
    });

    return newUser;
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
}
