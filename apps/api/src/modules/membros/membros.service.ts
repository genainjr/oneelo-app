import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
  ForbiddenException,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { CreateMembroDto } from './dto/create-membro.dto';
import { UpdateMembroDto } from './dto/update-membro.dto';
import { FilterMembrosDto } from './dto/filter-membros.dto';
import { FilterMembrosVisualizacaoDto } from './dto/filter-membros-visualizacao.dto';
import { ExportMembrosDto } from './dto/export-membros.dto';
import type { MembrosDocumentInput } from './export/membros-document.types';
import { BulkTagMembrosDto } from './dto/bulk-tag-membros.dto';
import { PromoteVisitanteDto } from './dto/promote-visitante.dto';
import { CreateMembroUserDto } from './dto/create-membro-user.dto';
import { JwtPayload } from '../../common/types/jwt-payload.interface';
import { AcaoAuditoria, MinistryRole, Prisma, Role, StatusMembro, UserStatus } from '@prisma/client';
import { AuthService } from '../auth/auth.service';
import { SupabaseStorageService } from '../../common/storage/supabase-storage.service';
import type { Multer } from 'multer';
import {
  getMemberPhotoPath,
  validateImageUpload,
} from '../../common/storage/image-upload';
import { includesNormalizedText } from '../../common/utils/search-text';
import {
  canAddMember,
  getEffectiveMemberLimit,
  throwPlanLimitReached,
} from '../../common/utils/tenant-plan';

const memberListInclude = {
  user: {
    select: {
      id: true,
      nome: true,
      email: true,
      role: true,
      ativo: true,
      status: true,
      activationExpiresAt: true,
    },
  },
  tags: {
    include: {
      tag: true,
    },
  },
  ministerios: {
    where: {
      ministerio: { ativo: true },
    },
    include: {
      ministerio: { select: { id: true, nome: true } },
    },
    orderBy: {
      ministerio: { nome: 'asc' as const },
    },
  },
};

@Injectable()
export class MembrosService {
  private readonly memberPhotoBucket = 'member-photos';

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: SupabaseStorageService,
    @Optional()
    @Inject(forwardRef(() => AuthService))
    private readonly authService?: AuthService,
    @Optional()
    private readonly auditLog?: AuditLogService,
  ) {}

  private sortByVisualizacao(
    membros: Array<{ nome: string; dataNascimento?: Date | null }>,
    ordenacao?: 'nome' | 'dataNascimento',
  ) {
    const arr = [...membros];

    if (ordenacao === 'dataNascimento') {
      arr.sort((a, b) => {
        const dateA = a.dataNascimento ? new Date(a.dataNascimento) : null;
        const dateB = b.dataNascimento ? new Date(b.dataNascimento) : null;

        if (!dateA && !dateB) return a.nome.localeCompare(b.nome, 'pt-BR');
        if (!dateA) return 1;
        if (!dateB) return -1;

        const monthDayA = (dateA.getUTCMonth() + 1) * 100 + dateA.getUTCDate();
        const monthDayB = (dateB.getUTCMonth() + 1) * 100 + dateB.getUTCDate();

        if (monthDayA !== monthDayB) return monthDayA - monthDayB;
        return a.nome.localeCompare(b.nome, 'pt-BR');
      });
      return arr;
    }

    arr.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    return arr;
  }

  private applyTagFilter(where: any, tags?: string, operacao?: 'AND' | 'OR') {
    if (!tags) return;

    const tagList = tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    if (tagList.length === 0) return;

    if (operacao === 'AND') {
      where.AND = [
        ...(where.AND ?? []),
        ...tagList.map((tagNome) => ({
          tags: {
            some: {
              tag: {
                nome: { equals: tagNome, mode: 'insensitive' },
              },
            },
          },
        })),
      ];
      return;
    }

    where.tags = {
      some: {
        tag: {
          nome: { in: tagList, mode: 'insensitive' },
        },
      },
    };
  }

  private async applyVisualizacaoScope(
    where: any,
    user: JwtPayload,
    query: FilterMembrosVisualizacaoDto,
  ): Promise<boolean> {
    const ministryFilter: any = {};

    if (query.ministerioId) {
      ministryFilter.ministerioId = query.ministerioId;
    }

    if (query.ministerioRole) {
      ministryFilter.role = query.ministerioRole;
    }

    if (user.role === Role.BASIC) {
      if (!user.memberId) return false;

      const liderancas = await this.prisma.ministerioMembro.findMany({
        where: {
          membroId: user.memberId,
          role: { in: [MinistryRole.LEADER, MinistryRole.ASSISTANT_LEADER] },
          ministerio: { ativo: true },
        },
        select: { ministerioId: true },
      });

      const ministerioIds = liderancas.map(
        (lideranca) => lideranca.ministerioId,
      );
      if (ministerioIds.length === 0) return false;

      if (query.ministerioId && !ministerioIds.includes(query.ministerioId)) {
        return false;
      }

      ministryFilter.ministerioId = query.ministerioId
        ? query.ministerioId
        : { in: ministerioIds };
    }

    if (Object.keys(ministryFilter).length > 0) {
      where.ministerios = { some: ministryFilter };
    }

    return true;
  }

  async create(tenantId: string, dto: CreateMembroDto) {
    // 1. Buscar o tenant para validar o limite de membros
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });

    if (!tenant) {
      throw new NotFoundException('Tenant não encontrado.');
    }

    // 2. Validar cota apenas para membros ATIVO (VISITANTE/INATIVO/TRANSFERIDO não consomem cota)
    const targetStatus = dto.status ?? StatusMembro.ATIVO;
    if (targetStatus === StatusMembro.ATIVO) {
      const totalAtivos = await this.prisma.client.membro.count({
        where: { tenantId, status: StatusMembro.ATIVO },
      });

      if (!canAddMember(tenant, totalAtivos)) {
        const effectiveLimit = getEffectiveMemberLimit(tenant)!;
        throwPlanLimitReached({
          limit: 'maxActiveMembers',
          current: totalAtivos,
          max: effectiveLimit,
          currentPlan: tenant.plano,
        });
      }
    }

    // 3. Criar membro
    const created = await this.prisma.client.membro.create({
      data: {
        ...dto,
        tenantId,
      },
      include: memberListInclude,
    });

    void this.auditLog?.record({
      tenantId,
      entidade: 'membro',
      entidadeId: created.id,
      acao: AcaoAuditoria.CRIAR,
      category: 'MEMBERS',
      description: `Membro criado: ${created.nome}`,
      metadata: {
        memberId: created.id,
        status: created.status,
      },
    });

    return created;
  }

  async findAll(tenantId: string, query: FilterMembrosDto) {
    const { nome, status, whatsapp, tags, operacao } = query;
    const where: any = { tenantId };

    // Filtros de busca textual
    if (status) {
      where.status = status;
    }
    if (whatsapp) {
      where.whatsapp = { contains: whatsapp };
    }

    // Filtro composto de tags (AND / OR)
    if (tags) {
      const tagList = tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      if (tagList.length > 0) {
        if (operacao === 'AND') {
          where.AND = tagList.map((tagNome) => ({
            tags: {
              some: {
                tag: {
                  nome: { equals: tagNome, mode: 'insensitive' },
                },
              },
            },
          }));
        } else {
          // OR por padrão
          where.tags = {
            some: {
              tag: {
                nome: { in: tagList, mode: 'insensitive' },
              },
            },
          };
        }
      }
    }

    const membros = await this.prisma.client.membro.findMany({
      where,
      include: memberListInclude,
      orderBy: {
        nome: 'asc',
      },
    });

    return membros.filter((membro) =>
      includesNormalizedText(membro.nome, nome),
    );
  }

  async findOne(tenantId: string, id: string) {
    const membro = await this.prisma.client.membro.findFirst({
      where: { id, tenantId },
      include: memberListInclude,
    });

    if (!membro) {
      throw new NotFoundException('Membro não encontrado.');
    }

    return membro;
  }

  async findVisualizacao(
    tenantId: string,
    query: FilterMembrosVisualizacaoDto,
    user: JwtPayload,
  ) {
    const {
      nome,
      status,
      whatsapp,
      tags,
      operacao,
      aniversarioMes,
      semTelefone,
    } = query;
    const where: any = { tenantId };
    const ordenacao = query.ordenacao ?? 'nome';

    if (status) {
      where.status = status;
    }
    if (whatsapp) {
      where.whatsapp = { contains: whatsapp };
    }
    if (semTelefone === 'true') {
      where.AND = [
        ...(where.AND ?? []),
        {
          OR: [{ whatsapp: null }, { whatsapp: '' }],
        },
      ];
    }

    this.applyTagFilter(where, tags, operacao);

    const hasAccess = await this.applyVisualizacaoScope(where, user, query);
    if (!hasAccess) return [];

    const membros = (
      await this.prisma.client.membro.findMany({
        where,
        include: {
          tags: {
            include: {
              tag: true,
            },
          },
          ministerios: {
            where: {
              ministerio: { ativo: true },
            },
            include: {
              ministerio: { select: { id: true, nome: true } },
              funcoesDisponiveis: {
                include: { funcao: { select: { id: true, nome: true } } },
              },
            },
            orderBy: {
              ministerio: { nome: 'asc' as const },
            },
          },
          _count: {
            select: { escalas: true },
          },
        },
        orderBy: { nome: 'asc' },
      })
    ).filter((membro) => includesNormalizedText(membro.nome, nome));

    const mes = Number.parseInt(aniversarioMes ?? '', 10);
    if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
      return this.sortByVisualizacao(membros, ordenacao);
    }

    const filtrados = membros.filter((membro) => {
      if (!membro.dataNascimento) return false;
      return membro.dataNascimento.getUTCMonth() + 1 === mes;
    });

    return this.sortByVisualizacao(filtrados, ordenacao);
  }

  async findAniversariantes(
    tenantId: string,
    query: FilterMembrosVisualizacaoDto,
    user: JwtPayload,
  ) {
    const mesAtual = new Date().getMonth() + 1;
    const aniversarioMes = query.aniversarioMes ?? String(mesAtual);
    const membros = await this.findVisualizacao(
      tenantId,
      { ...query, aniversarioMes },
      user,
    );

    return this.sortByVisualizacao(
      membros.filter((membro) => membro.dataNascimento),
      'dataNascimento',
    );
  }

  async preparePdfExportData(
    tenantId: string,
    user: JwtPayload,
    query: ExportMembrosDto,
  ): Promise<MembrosDocumentInput> {
    const [membros, tenant, ministerio] = await Promise.all([
      this.findVisualizacao(tenantId, query, user),
      this.prisma.client.tenant.findUnique({
        where: { id: tenantId },
        select: { nome: true, logoUrl: true },
      }),
      query.ministerioId
        ? this.prisma.client.ministerio.findFirst({
            where: { id: query.ministerioId, tenantId },
            select: { nome: true },
          })
        : Promise.resolve(null),
    ]);

    const currentMonth = new Date().getUTCMonth() + 1;
    const isAdminOrStaff = user.role === Role.ADMIN || user.role === Role.STAFF;
    const rows = membros as any[];

    return {
      tenantId,
      organizationName: tenant?.nome ?? 'Igreja',
      logoUrl: tenant?.logoUrl ?? null,
      issuedAt: new Date(),
      isAdminOrStaff,
      filters: {
        nome: query.nome,
        status: query.status,
        ministerioNome: ministerio?.nome ?? undefined,
        aniversarioMes: query.aniversarioMes,
        semTelefone: query.semTelefone === 'true',
        tags: query.tags,
        ordenacao: query.ordenacao,
      },
      summary: {
        total: rows.length,
        ativos: rows.filter((m) => m.status === StatusMembro.ATIVO).length,
        comMinisterio: rows.filter((m) => (m.ministerios?.length ?? 0) > 0).length,
        aniversariantes: rows.filter(
          (m) => m.dataNascimento && new Date(m.dataNascimento).getUTCMonth() + 1 === currentMonth,
        ).length,
        semTelefone: rows.filter((m) => !m.whatsapp).length,
      },
      membros: rows.map((m) => ({
        id: m.id,
        nome: m.nome,
        status: m.status,
        whatsapp: m.whatsapp ?? null,
        email: m.email ?? null,
        dataNascimento: m.dataNascimento ?? null,
        tags: (m.tags ?? [])
          .map((t: any) => t?.tag?.nome)
          .filter((name: unknown): name is string => typeof name === 'string' && name.length > 0),
        ministerios: (m.ministerios ?? []).map((min: any) => ({
          nome: min?.ministerio?.nome ?? '',
          role: min?.role ?? 'MEMBRO',
        })),
      })),
    };
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateMembroDto,
    actorUserId?: string,
    ip?: string,
  ) {
    const { desativarUsuario, reativarUsuario, ...memberData } = dto;

    // Garante existência e pertencimento ao tenant (não deletado) incluindo usuário vinculado
    const existing = await this.prisma.client.membro.findFirst({
      where: { id, tenantId },
      include: {
        user: {
          select: {
            id: true,
            nome: true,
            email: true,
            telefoneLogin: true,
            role: true,
            status: true,
            ativo: true,
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Membro não encontrado.');
    }

    const targetStatus = memberData.status ?? existing.status;

    // Valida cota do plano apenas quando um membro não-ativo passa ou retorna para ATIVO
    if (
      existing.status !== StatusMembro.ATIVO &&
      targetStatus === StatusMembro.ATIVO
    ) {
      const tenant = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
      });
      if (!tenant) {
        throw new NotFoundException('Tenant não encontrado.');
      }
      const totalAtivos = await this.prisma.client.membro.count({
        where: { tenantId, deletedAt: null, status: StatusMembro.ATIVO },
      });
      if (!canAddMember(tenant, totalAtivos)) {
        const effectiveLimit = getEffectiveMemberLimit(tenant)!;
        throwPlanLimitReached({
          limit: 'maxActiveMembers',
          current: totalAtivos,
          max: effectiveLimit,
          currentPlan: tenant.plano,
        });
      }
    }

    const isLeavingStatus =
      targetStatus === StatusMembro.INATIVO ||
      targetStatus === StatusMembro.TRANSFERIDO;
    const shouldDisableUser =
      Boolean(desativarUsuario) && isLeavingStatus && Boolean(existing.user);
    const shouldReactivateUser =
      Boolean(reativarUsuario) &&
      targetStatus === StatusMembro.ATIVO &&
      Boolean(existing.user);

    if (shouldDisableUser && existing.user!.role !== Role.BASIC) {
      throw new ForbiddenException(
        'Contas administrativas (ADMIN/STAFF) não podem ser desativadas pelo cadastro de membros. Gerencie em Configurações > Usuários.',
      );
    }

    if (shouldReactivateUser && existing.user!.role !== Role.BASIC) {
      throw new ForbiddenException(
        'Contas administrativas (ADMIN/STAFF) não podem ser reativadas pelo cadastro de membros.',
      );
    }

    const canDisableBasic =
      shouldDisableUser &&
      (existing.user!.ativo || existing.user!.status !== UserStatus.DISABLED);
    const canReactivateBasic =
      shouldReactivateUser &&
      (existing.user!.status === UserStatus.DISABLED || !existing.user!.ativo);

    if (!canDisableBasic && !canReactivateBasic) {
      const updated = await this.prisma.client.membro.update({
        where: { id },
        data: memberData,
        include: memberListInclude,
      });
      if (
        (memberData.status === StatusMembro.INATIVO ||
          memberData.status === StatusMembro.TRANSFERIDO) &&
        (this.prisma as any).grupoMembro
      ) {
        await (this.prisma as any).grupoMembro.updateMany({
          where: { tenantId, membroId: id, ativo: true },
          data: { ativo: false, saiuEm: new Date() },
        });
      }
      return updated;
    }

    return this.prisma.$transaction(async (tx) => {
      let activationLink: string | null = null;

      if (canDisableBasic) {
        await tx.user.update({
          where: { id: existing.user!.id },
          data: {
            ativo: false,
            status: UserStatus.DISABLED,
            activationTokenHash: null,
            activationExpiresAt: null,
            activationCreatedAt: null,
          },
        });

        await tx.auditLog.create({
          data: {
            tenantId,
            userId: actorUserId ?? null,
            entidade: 'usuarios',
            entidadeId: existing.user!.id,
            acao: AcaoAuditoria.DELETAR,
            payloadBefore: {
              status: existing.user!.status,
              ativo: existing.user!.ativo,
            },
            payloadAfter: {
              status: UserStatus.DISABLED,
              ativo: false,
              origem: 'inativacao_membro',
              membroId: existing.id,
            },
            ipAddress: ip,
          },
        });
      } else if (canReactivateBasic) {
        if (!this.authService) {
          throw new InternalServerErrorException(
            'Serviço de autenticação indisponível para reativar acesso do membro.',
          );
        }

        const resolvedEmail = (
          memberData.email !== undefined
            ? memberData.email
            : existing.email ?? existing.user!.email
        ) || existing.user!.email;
        const resolvedPhone =
          memberData.whatsapp !== undefined
            ? memberData.whatsapp
            : existing.whatsapp;

        const reactivated = await this.authService.reactivateDisabledUserInTx(
          tx,
          {
            userId: existing.user!.id,
            tenantId,
            actorId: actorUserId || null,
            ip,
            nome: (memberData.nome ?? existing.nome).trim(),
            email: resolvedEmail,
            telefoneLogin: resolvedPhone,
            ignorarTelefoneSeEmUso: true,
            origemAuditoria: 'reativacao_membro_edicao',
          },
        );
        activationLink = reactivated.activationLink;
      }

      if (
        (memberData.status === StatusMembro.INATIVO ||
          memberData.status === StatusMembro.TRANSFERIDO) &&
        (tx as any).grupoMembro
      ) {
        await (tx as any).grupoMembro.updateMany({
          where: { tenantId, membroId: id, ativo: true },
          data: { ativo: false, saiuEm: new Date() },
        });
      }

      const updated = await tx.membro.update({
        where: { id },
        data: memberData,
        include: memberListInclude,
      });

      return activationLink ? { ...updated, activationLink } : updated;
    });
  }

  /**
   * Promove um visitante cadastrado para Membro ATIVO, validando cota do plano
   * e criando opcionalmente o usuário PENDING com link de ativação.
   */
  async promoteVisitante(
    tenantId: string,
    id: string,
    dto: PromoteVisitanteDto,
    actorId?: string,
    ip?: string,
  ) {
    const criarAcesso = dto.criarAcesso !== false;

    const result = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.findUnique({
        where: { id: tenantId },
      });

      if (!tenant) {
        throw new NotFoundException('Tenant não encontrado.');
      }

      const membro = await tx.membro.findFirst({
        where: { id, tenantId, deletedAt: null },
        include: {
          user: {
            select: {
              id: true,
              nome: true,
              email: true,
              telefoneLogin: true,
              role: true,
              ativo: true,
              status: true,
              activationExpiresAt: true,
              memberId: true,
              createdAt: true,
            },
          },
        },
      });

      if (!membro) {
        throw new NotFoundException('Membro não encontrado.');
      }

      if (membro.status !== StatusMembro.VISITANTE) {
        throw new ConflictException(
          'Apenas cadastros com status Visitante podem ser promovidos a Membro.',
        );
      }

      const totalAtivos = await tx.membro.count({
        where: { tenantId, deletedAt: null, status: StatusMembro.ATIVO },
      });

      if (!canAddMember(tenant, totalAtivos)) {
        const effectiveLimit = getEffectiveMemberLimit(tenant)!;
        throwPlanLimitReached({
          limit: 'maxActiveMembers',
          current: totalAtivos,
          max: effectiveLimit,
          currentPlan: tenant.plano,
        });
      }

      const normalizedEmail =
        dto.email !== undefined
          ? dto.email.trim().toLowerCase() || null
          : membro.email?.trim().toLowerCase() || null;
      const finalWhatsapp =
        dto.whatsapp !== undefined
          ? dto.whatsapp.trim() || null
          : membro.whatsapp;

      if (criarAcesso && !membro.user && !normalizedEmail) {
        throw new BadRequestException(
          'Informe um e-mail válido para criar o acesso de usuário do membro.',
        );
      }

      if (criarAcesso && !membro.user && !this.authService) {
        throw new InternalServerErrorException(
          'Serviço de autenticação indisponível para criar acesso do membro.',
        );
      }

      const updatedMembro = await tx.membro.update({
        where: { id: membro.id },
        data: {
          status: StatusMembro.ATIVO,
          ...(dto.email !== undefined ? { email: normalizedEmail } : {}),
          ...(dto.whatsapp !== undefined ? { whatsapp: finalWhatsapp } : {}),
        },
        include: memberListInclude,
      });

      let userResult: { user: any; activationLink: string | null } = {
        user: membro.user ?? null,
        activationLink: null,
      };

      if (criarAcesso && !membro.user && this.authService) {
        userResult = await this.authService.createPendingBasicUserInTx(tx, {
          tenantId,
          nome: updatedMembro.nome,
          email: normalizedEmail!,
          telefoneLogin: updatedMembro.whatsapp,
          memberId: updatedMembro.id,
          actorId,
          ip,
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorId ?? null,
          entidade: 'membros',
          entidadeId: updatedMembro.id,
          acao: AcaoAuditoria.ATUALIZAR,
          payloadBefore: { status: membro.status },
          payloadAfter: {
            origem: 'promocao_visitante_para_membro',
            statusAnterior: membro.status,
            novoStatus: StatusMembro.ATIVO,
            criarAcesso,
            userCriadoId: userResult.user?.id ?? null,
          },
          ipAddress: ip ?? null,
        },
      });

      const promotedUser = userResult.user
        ? {
            id: userResult.user.id,
            nome: userResult.user.nome,
            email: userResult.user.email,
            role: userResult.user.role,
            status: userResult.user.status,
            activationExpiresAt: userResult.user.activationExpiresAt ?? null,
          }
        : null;

      return {
        membro: {
          ...updatedMembro,
          user: promotedUser,
        },
        user: userResult.user,
        activationLink: userResult.activationLink,
      };
    });

    if (result.activationLink && result.user?.email && this.authService?.sendActivationEmail) {
      const tenant = await this.prisma.tenant?.findUnique({
        where: { id: tenantId },
        select: { nome: true, logoUrl: true },
      });
      void this.authService
        .sendActivationEmail({
          to: result.user.email,
          nome: result.user.nome,
          activationLink: result.activationLink,
          tenant,
        })
        .catch(() => undefined);
    }

    return result;
  }

  async createUserForMember(
    tenantId: string,
    id: string,
    dto: CreateMembroUserDto,
    actorId?: string,
    ip?: string,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const membro = await tx.membro.findFirst({
        where: { id, tenantId, deletedAt: null },
        include: {
          user: {
            select: {
              id: true,
              nome: true,
              email: true,
              telefoneLogin: true,
              role: true,
              ativo: true,
              status: true,
              activationExpiresAt: true,
              memberId: true,
              createdAt: true,
            },
          },
        },
      });

      if (!membro) {
        throw new NotFoundException('Membro não encontrado.');
      }

      if (membro.user) {
        throw new ConflictException(
          'Este membro já possui um usuário vinculado.',
        );
      }

      const normalizedEmail =
        dto.email !== undefined
          ? dto.email.trim().toLowerCase() || null
          : membro.email?.trim().toLowerCase() || null;
      const finalWhatsapp =
        dto.whatsapp !== undefined
          ? dto.whatsapp.trim() || null
          : membro.whatsapp;

      if (!normalizedEmail) {
        throw new BadRequestException(
          'Informe um e-mail válido para criar o acesso de usuário do membro.',
        );
      }

      if (!this.authService) {
        throw new InternalServerErrorException(
          'Serviço de autenticação indisponível para criar acesso do membro.',
        );
      }

      const userResult = await this.authService.createPendingBasicUserInTx(tx, {
        tenantId,
        nome: membro.nome,
        email: normalizedEmail,
        telefoneLogin: finalWhatsapp,
        memberId: membro.id,
        actorId,
        ip,
      });

      const updatedMembro = await tx.membro.update({
        where: { id: membro.id },
        data: {
          ...(dto.email !== undefined ? { email: normalizedEmail } : {}),
          ...(dto.whatsapp !== undefined ? { whatsapp: finalWhatsapp } : {}),
        },
        include: memberListInclude,
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorId ?? null,
          entidade: 'membros',
          entidadeId: updatedMembro.id,
          acao: AcaoAuditoria.ATUALIZAR,
          payloadBefore: { userId: null },
          payloadAfter: {
            origem: 'criar_usuario_para_membro',
            userCriadoId: userResult.user?.id ?? null,
          },
          ipAddress: ip ?? null,
        },
      });

      const createdUser = userResult.user
        ? {
            id: userResult.user.id,
            nome: userResult.user.nome,
            email: userResult.user.email,
            role: userResult.user.role,
            status: userResult.user.status,
            activationExpiresAt: userResult.user.activationExpiresAt ?? null,
          }
        : null;

      return {
        membro: {
          ...updatedMembro,
          user: createdUser,
        },
        user: userResult.user,
        activationLink: userResult.activationLink,
      };
    });

    if (result.activationLink && result.user?.email && this.authService?.sendActivationEmail) {
      const tenant = await this.prisma.tenant?.findUnique({
        where: { id: tenantId },
        select: { nome: true, logoUrl: true },
      });
      void this.authService
        .sendActivationEmail({
          to: result.user.email,
          nome: result.user.nome,
          activationLink: result.activationLink,
          tenant,
        })
        .catch(() => undefined);
    }

    return result;
  }

  /**
   * Gera (ou regenera) link de ativação para membro cujo usuário BASIC ainda está PENDING.
   * Disponível para ADMIN e STAFF diretamente no gerenciamento de membros.
   */
  async generateActivationLink(
    tenantId: string,
    id: string,
    actorId: string,
    ip?: string,
  ) {
    const membro = await this.prisma.client.membro.findFirst({
      where: { id, tenantId },
      include: memberListInclude,
    });

    if (!membro) {
      throw new NotFoundException('Membro não encontrado.');
    }

    if (!membro.user) {
      throw new BadRequestException(
        'Este membro não possui usuário de acesso vinculado.',
      );
    }

    if (membro.user.role !== Role.BASIC) {
      throw new ForbiddenException(
        'Apenas usuários com perfil Membro podem receber link de ativação por esta tela.',
      );
    }

    if (membro.user.status !== UserStatus.PENDING) {
      throw new BadRequestException(
        'Este usuário já concluiu a ativação ou não está pendente.',
      );
    }

    if (!this.authService) {
      throw new InternalServerErrorException(
        'Serviço de autenticação indisponível para gerar link de ativação.',
      );
    }

    const regenerated = await this.authService.regenerateActivationLink(
      membro.user.id,
      tenantId,
      actorId,
      ip,
    );

    return {
      membro: {
        ...membro,
        user: {
          id: regenerated.id,
          nome: regenerated.nome,
          email: regenerated.email,
          role: regenerated.role,
          status: regenerated.status,
          activationExpiresAt: regenerated.activationExpiresAt ?? null,
        },
      },
      user: regenerated,
      activationLink: regenerated.activationLink,
    };
  }

  async uploadMemberPhoto(
    tenantId: string,
    memberId: string,
    file: Multer.File,
  ) {
    validateImageUpload(file, 'foto');

    const member = await this.prisma.client.membro.findFirst({
      where: { id: memberId, tenantId },
      select: { id: true, fotoKey: true },
    });

    if (!member) {
      throw new NotFoundException('Membro nao encontrado.');
    }

    const path = getMemberPhotoPath(tenantId, memberId, file);
    const photoUrl = await this.storageService.uploadPublicObject(
      this.memberPhotoBucket,
      path,
      file.buffer,
      file.mimetype,
    );

    const updated = await this.prisma.client.membro.update({
      where: { id: memberId },
      data: {
        fotoUrl: photoUrl,
        fotoKey: path,
      },
      include: memberListInclude,
    });

    if (member.fotoKey && member.fotoKey !== path) {
      await this.storageService
        .deleteObject(this.memberPhotoBucket, member.fotoKey)
        .catch(() => undefined);
    }

    return updated;
  }

  async removeMemberPhoto(tenantId: string, memberId: string) {
    const member = await this.prisma.client.membro.findFirst({
      where: { id: memberId, tenantId },
      select: { id: true, fotoKey: true },
    });

    if (!member) {
      throw new NotFoundException('Membro nao encontrado.');
    }

    const updated = await this.prisma.client.membro.update({
      where: { id: memberId },
      data: {
        fotoUrl: null,
        fotoKey: null,
      },
      include: memberListInclude,
    });

    await this.storageService.deleteObject(
      this.memberPhotoBucket,
      member.fotoKey,
    );

    return updated;
  }

  private async handleLinkedUsersOnMemberDeletionInTx(
    tx: Prisma.TransactionClient,
    tenantId: string,
    members: Array<{
      id: string;
      nome: string;
      user?: {
        id: string;
        role: Role;
        status: UserStatus;
        ativo: boolean;
        email: string;
      } | null;
    }>,
    options: {
      desativarUsuario: boolean;
      actorUserId?: string;
      ip?: string;
      origem: string;
    },
  ) {
    const membersWithUsers = members.filter((m) => Boolean(m.user));
    if (membersWithUsers.length === 0) return;

    for (const member of membersWithUsers) {
      const linkedUser = member.user!;

      // Contas administrativas nunca têm login desativado ao excluir registro de membro; apenas desvincula memberId
      if (linkedUser.role !== Role.BASIC) {
        await tx.user.update({
          where: { id: linkedUser.id },
          data: { memberId: null },
        });
        continue;
      }

      if (!options.desativarUsuario) {
        await tx.user.update({
          where: { id: linkedUser.id },
          data: { memberId: null },
        });
        continue;
      }

      let canHardDeletePendingUser = false;
      if (linkedUser.status === UserStatus.PENDING) {
        const [auditCount, escalaCount, txCount, permCount] =
          await Promise.all([
            tx.auditLog.count({ where: { userId: linkedUser.id } }),
            tx.escalaItem.count({ where: { userId: linkedUser.id } }),
            tx.financialTransaction.count({
              where: {
                OR: [
                  { createdByUserId: linkedUser.id },
                  { cancelledByUserId: linkedUser.id },
                ],
              },
            }),
            tx.financePermission.count({
              where: {
                OR: [
                  { createdByUserId: linkedUser.id },
                  { updatedByUserId: linkedUser.id },
                ],
              },
            }),
          ]);
        canHardDeletePendingUser =
          auditCount === 0 &&
          escalaCount === 0 &&
          txCount === 0 &&
          permCount === 0;
      }

      if (canHardDeletePendingUser) {
        await tx.user.delete({
          where: { id: linkedUser.id },
        });

        await tx.auditLog.create({
          data: {
            tenantId,
            userId: options.actorUserId ?? null,
            entidade: 'usuarios',
            entidadeId: linkedUser.id,
            acao: AcaoAuditoria.DELETAR,
            payloadBefore: {
              email: linkedUser.email,
              status: linkedUser.status,
              membroId: member.id,
            },
            payloadAfter: {
              removidoFisicamente: true,
              origem: options.origem,
            },
            ipAddress: options.ip,
          },
        });
        continue;
      }

      await tx.user.update({
        where: { id: linkedUser.id },
        data: {
          ativo: false,
          status: UserStatus.DISABLED,
          memberId: null,
          email: `deleted+${linkedUser.id}@deleted.oneelo.local`,
          telefoneLogin: null,
          activationTokenHash: null,
          activationExpiresAt: null,
          activationCreatedAt: null,
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
          passwordResetCreatedAt: null,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: options.actorUserId ?? null,
          entidade: 'usuarios',
          entidadeId: linkedUser.id,
          acao: AcaoAuditoria.DELETAR,
          payloadBefore: {
            email: linkedUser.email,
            status: linkedUser.status,
            ativo: linkedUser.ativo,
            membroId: member.id,
          },
          payloadAfter: {
            status: UserStatus.DISABLED,
            ativo: false,
            memberId: null,
            emailLiberado: true,
            telefoneLoginLiberado: true,
            origem: options.origem,
          },
          ipAddress: options.ip,
        },
      });
    }
  }

  async remove(
    tenantId: string,
    id: string,
    options: {
      desativarUsuario?: boolean;
      actorUserId?: string;
      ip?: string;
    } = {},
  ) {
    const member = await this.prisma.client.membro.findFirst({
      where: { id, tenantId },
      select: {
        id: true,
        nome: true,
        fotoKey: true,
        user: {
          select: {
            id: true,
            role: true,
            status: true,
            ativo: true,
            email: true,
          },
        },
      },
    });

    if (!member) {
      throw new NotFoundException('Membro nao encontrado.');
    }

    if (member.fotoKey) {
      await this.storageService
        .deleteObject(this.memberPhotoBucket, member.fotoKey)
        .catch(() => undefined);
    }

    const deletedAt = new Date();
    const desativarUsuario = options.desativarUsuario !== false;

    await this.prisma.$transaction(async (tx) => {
      await tx.ministerioMembroFuncao.deleteMany({
        where: { membroId: id },
      });
      await tx.ministerioMembro.deleteMany({
        where: { membroId: id },
      });
      if ((tx as any).grupoMembro) {
        await (tx as any).grupoMembro.updateMany({
          where: { tenantId, membroId: id, ativo: true },
          data: { ativo: false, saiuEm: deletedAt },
        });
      }
      if ((tx as any).membroTag) {
        await tx.membroTag.deleteMany({
          where: { membroId: id },
        });
      }

      await this.handleLinkedUsersOnMemberDeletionInTx(tx, tenantId, [member], {
        desativarUsuario,
        actorUserId: options.actorUserId,
        ip: options.ip,
        origem: 'exclusao_membro',
      });

      await tx.membro.update({
        where: { id },
        data: {
          deletedAt,
          fotoUrl: null,
          fotoKey: null,
        },
      });

      if (options.actorUserId && (tx as any).auditLog) {
        await tx.auditLog.create({
          data: {
            tenantId,
            userId: options.actorUserId,
            entidade: 'membros',
            entidadeId: id,
            acao: AcaoAuditoria.DELETAR,
            payloadBefore: { nome: member.nome },
            payloadAfter: {
              deletedAt: deletedAt.toISOString(),
              desativarUsuario,
            },
            ipAddress: options.ip,
          },
        });
      }
    });

    return { message: 'Membro removido com sucesso (soft delete).' };
  }

  async bulkRemove(
    tenantId: string,
    ids: string[],
    actorUserId?: string,
    options: { desativarUsuarios?: boolean; ip?: string } = {},
  ) {
    if (!ids || ids.length === 0) {
      return { count: 0, message: 'Nenhum membro selecionado.' };
    }

    const uniqueIds = Array.from(new Set(ids));

    // 1. Buscar membros pertencentes ao tenant
    const members = await this.prisma.client.membro.findMany({
      where: {
        id: { in: uniqueIds },
        tenantId,
        deletedAt: null,
      },
      select: {
        id: true,
        nome: true,
        fotoKey: true,
        user: {
          select: {
            id: true,
            role: true,
            status: true,
            ativo: true,
            email: true,
          },
        },
      },
    });

    if (members.length === 0) {
      throw new NotFoundException('Nenhum membro válido encontrado para exclusão.');
    }

    const targetIds = members.map((m) => m.id);

    // 2. Remover fotos do storage se existirem
    for (const m of members) {
      if (m.fotoKey) {
        await this.storageService
          .deleteObject(this.memberPhotoBucket, m.fotoKey)
          .catch(() => undefined);
      }
    }

    const deletedAt = new Date();
    const desativarUsuarios = options.desativarUsuarios !== false;

    // 3. Transação atômica de desvinculação, tratamento de usuários, soft delete e auditoria
    await this.prisma.$transaction(async (tx) => {
      // Remover vínculos com funções ministeriais
      await tx.ministerioMembroFuncao.deleteMany({
        where: { membroId: { in: targetIds } },
      });

      // Remover vínculos com ministérios
      await tx.ministerioMembro.deleteMany({
        where: { membroId: { in: targetIds } },
      });

      // Encerrar vínculos ativos em grupos preservando histórico
      if ((tx as any).grupoMembro) {
        await (tx as any).grupoMembro.updateMany({
          where: { tenantId, membroId: { in: targetIds }, ativo: true },
          data: { ativo: false, saiuEm: deletedAt },
        });
      }

      // Remover vínculos com tags
      await tx.membroTag.deleteMany({
        where: { membroId: { in: targetIds } },
      });

      // Tratar usuários vinculados aos membros excluídos
      await this.handleLinkedUsersOnMemberDeletionInTx(tx, tenantId, members, {
        desativarUsuario: desativarUsuarios,
        actorUserId,
        ip: options.ip,
        origem: 'exclusao_membros_lote',
      });

      // Soft delete dos membros
      await tx.membro.updateMany({
        where: { id: { in: targetIds } },
        data: {
          deletedAt,
          fotoUrl: null,
          fotoKey: null,
        },
      });

      // Auditoria consolidada
      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          entidade: 'Membro',
          entidadeId: 'BULK_DELETE',
          acao: AcaoAuditoria.DELETAR,
          payloadBefore: {
            total: targetIds.length,
            ids: targetIds,
            nomes: members.map((m) => m.nome),
          },
          payloadAfter: {
            deletados: targetIds.length,
            desativarUsuarios,
          },
          ipAddress: options.ip,
        },
      });
    });

    return {
      count: targetIds.length,
      message: `${targetIds.length} membro(s) removido(s) com sucesso.`,
    };
  }

  async bulkTag(tenantId: string, dto: BulkTagMembrosDto) {
    const { membrosIds, tagsIds, acao } = dto;

    // 1. Validar membros no tenant
    const membros = await this.prisma.client.membro.findMany({
      where: {
        id: { in: membrosIds },
        tenantId,
      },
    });

    if (membros.length !== membrosIds.length) {
      throw new NotFoundException('Um ou mais membros não foram encontrados.');
    }

    // 2. Validar tags no tenant
    const tags = await this.prisma.client.tag.findMany({
      where: {
        id: { in: tagsIds },
        tenantId,
      },
    });

    if (tags.length !== tagsIds.length) {
      throw new NotFoundException('Uma ou mais tags não foram encontradas.');
    }

    // 3. Operação em lote
    const operations: any[] = [];
    for (const membroId of membrosIds) {
      for (const tagId of tagsIds) {
        if (acao === 'ADD') {
          operations.push(
            this.prisma.membroTag.upsert({
              where: {
                membroId_tagId: { membroId, tagId },
              },
              create: { membroId, tagId },
              update: {},
            }),
          );
        } else if (acao === 'REMOVE') {
          operations.push(
            this.prisma.membroTag.deleteMany({
              where: { membroId, tagId },
            }),
          );
        }
      }
    }

    await this.prisma.$transaction(operations);

    return { message: 'Ação em lote executada com sucesso.' };
  }
}
