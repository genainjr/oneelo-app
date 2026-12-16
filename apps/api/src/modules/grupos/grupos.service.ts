import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  GroupTerminology,
  GrupoMembroRole,
  PerfilGrupo,
  Prisma,
  Role,
  StatusEncontroGrupo,
  StatusGrupo,
  StatusMembro,
  StatusPresencaGrupo,
} from '@prisma/client';
import { AuthorizationService } from '../../common/authorization/authorization.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { JwtPayload } from '../../common/types/jwt-payload.interface';
import { normalizePhone } from '../membros/member-deduplication.helper';
import { CreateGrupoDto } from './dto/create-grupo.dto';
import { ExportGruposDto } from './dto/export-grupos.dto';
import { FilterGruposDto } from './dto/filter-grupos.dto';
import { AddGrupoMembroDto, UpdateGrupoMembroDto } from './dto/manage-grupo-membro.dto';
import { SaveGrupoEncontroDto } from './dto/save-grupo-encontro.dto';
import { UpdateGrupoDto, UpdateGrupoStatusDto } from './dto/update-grupo.dto';
import type { GruposDocumentInput } from './export/grupos-document.types';
import {
  classifyWeeklyReportStatus,
  getOperationalWeekBounds,
  getRollingDaysBounds,
  parseCivilDateToUtcDate,
} from './grupos-health.helper';

function normalizePerfis(
  perfis?: PerfilGrupo[],
  fallbackPerfil?: PerfilGrupo,
): PerfilGrupo[] {
  const source = perfis && perfis.length > 0 ? perfis : fallbackPerfil ? [fallbackPerfil] : [];
  const unique = Array.from(new Set(source));
  const specific = unique.filter((p) => p !== PerfilGrupo.MISTO);
  return specific.length > 0 ? specific : [PerfilGrupo.MISTO];
}

@Injectable()
export class GruposService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorization: AuthorizationService,
  ) {}

  async create(tenantId: string, dto: CreateGrupoDto) {
    return this.prisma.grupo.create({
      data: {
        tenantId,
        nome: dto.nome.trim(),
        descricao: dto.descricao?.trim() || null,
        perfis: normalizePerfis(dto.perfis, dto.perfil),
        modalidade: dto.modalidade,
        frequencia: dto.frequencia,
        diaSemana: dto.diaSemana ?? null,
        horario: dto.horario?.trim() || null,
        bairro: dto.bairro?.trim() || null,
        cidade: dto.cidade?.trim() || null,
        estado: dto.estado?.trim() || null,
        endereco: dto.endereco?.trim() || null,
        complemento: dto.complemento?.trim() || null,
        linkOnline: dto.linkOnline?.trim() || null,
        status: dto.status ?? StatusGrupo.ATIVO,
      },
    });
  }

  async findAll(tenantId: string, filters: FilterGruposDto, user: JwtPayload) {
    const where: Prisma.GrupoWhereInput = { tenantId };

    if (user.role === Role.BASIC) {
      const managedIds = await this.authorization.getManagedGroupIds(user);
      if (managedIds.length === 0) return [];
      where.id = { in: managedIds };
    }

    if (filters.status) where.status = filters.status;
    if (filters.perfil) where.perfis = { has: filters.perfil };
    if (filters.modalidade) where.modalidade = filters.modalidade;
    if (filters.diaSemana !== undefined) where.diaSemana = filters.diaSemana;
    if (filters.bairro?.trim()) {
      where.bairro = { contains: filters.bairro.trim(), mode: 'insensitive' };
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { nome: { contains: q, mode: 'insensitive' } },
        { bairro: { contains: q, mode: 'insensitive' } },
        { cidade: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (filters.liderMembroId) {
      where.membros = {
        some: {
          membroId: filters.liderMembroId,
          ativo: true,
          role: { in: [GrupoMembroRole.LEADER, GrupoMembroRole.CO_LEADER] },
        },
      };
    }

    const { weekStart, weekEnd } = getOperationalWeekBounds();

    const grupos = await this.prisma.grupo.findMany({
      where,
      orderBy: [{ status: 'asc' }, { nome: 'asc' }],
      include: {
        membros: {
          where: { ativo: true, membro: { deletedAt: null } },
          orderBy: [{ role: 'asc' }, { membro: { nome: 'asc' } }],
          include: {
            membro: {
              select: {
                id: true,
                nome: true,
                nomeExibicao: true,
                whatsapp: true,
                fotoUrl: true,
                status: true,
              },
            },
          },
        },
        encontros: {
          orderBy: { dataEncontro: 'desc' },
          select: {
            id: true,
            dataEncontro: true,
            status: true,
          },
          take: 1,
        },
        _count: {
          select: { encontros: true },
        },
      },
    });

    const mapped = grupos.map((grupo) => {
      const latestMeeting = grupo.encontros[0] ?? null;
      const hasReportThisWeek = Boolean(
        latestMeeting &&
          latestMeeting.dataEncontro >= weekStart &&
          latestMeeting.dataEncontro <= weekEnd,
      );
      const weeklyReportStatus = classifyWeeklyReportStatus({
        status: grupo.status,
        frequencia: grupo.frequencia,
        diaSemana: grupo.diaSemana,
        horario: grupo.horario,
        hasReportThisWeek,
        lastMeetingDate: latestMeeting?.dataEncontro ?? null,
      });

      return {
        ...grupo,
        activeMembersCount: grupo.membros.length,
        weeklyReportStatus,
        lastMeetingDate: latestMeeting?.dataEncontro ?? null,
      };
    });

    if (filters.reportStatus) {
      return mapped.filter((g) => g.weeklyReportStatus === filters.reportStatus);
    }

    return mapped;
  }

  async findAllVisualizacao(tenantId: string, user: JwtPayload) {
    const canSeeAllAddresses = this.authorization.canManageTenant(user);
    const activeParticipantGroupIds = new Set<string>();

    if (!canSeeAllAddresses && user.memberId) {
      const memberships = await this.prisma.grupoMembro.findMany({
        where: { tenantId, membroId: user.memberId, ativo: true },
        select: { grupoId: true },
      });
      for (const m of memberships) activeParticipantGroupIds.add(m.grupoId);
    }

    const grupos = await this.prisma.grupo.findMany({
      where: { tenantId, status: { not: StatusGrupo.ENCERRADO } },
      orderBy: { nome: 'asc' },
      include: {
        membros: {
          where: { ativo: true, membro: { deletedAt: null } },
          orderBy: [{ role: 'asc' }, { membro: { nome: 'asc' } }],
          include: {
            membro: {
              select: {
                id: true,
                nome: true,
                nomeExibicao: true,
                fotoUrl: true,
                status: true,
              },
            },
          },
        },
      },
    });

    return grupos.map((g) => {
      const canSeePrivateDetails =
        canSeeAllAddresses || activeParticipantGroupIds.has(g.id);
      return {
        ...g,
        endereco: canSeePrivateDetails ? g.endereco : null,
        complemento: canSeePrivateDetails ? g.complemento : null,
        linkOnline: canSeePrivateDetails ? g.linkOnline : null,
        membros: canSeePrivateDetails
          ? g.membros
          : g.membros.filter(
              (m) =>
                m.role === GrupoMembroRole.LEADER ||
                m.role === GrupoMembroRole.CO_LEADER,
            ),
        activeMembersCount: g.membros.length,
      };
    });
  }

  async findOne(tenantId: string, id: string, user: JwtPayload) {
    await this.authorization.assertCanManageGroup(user, id);

    const grupo = await this.prisma.grupo.findFirst({
      where: { id, tenantId },
      include: {
        membros: {
          where: { ativo: true, membro: { deletedAt: null } },
          orderBy: [{ role: 'asc' }, { membro: { nome: 'asc' } }],
          include: {
            membro: {
              select: {
                id: true,
                nome: true,
                nomeExibicao: true,
                email: true,
                whatsapp: true,
                fotoUrl: true,
                status: true,
              },
            },
          },
        },
        encontros: {
          orderBy: { dataEncontro: 'desc' },
          take: 10,
          include: {
            _count: { select: { presencas: true } },
          },
        },
      },
    });

    if (!grupo) {
      throw new NotFoundException('Grupo não encontrado.');
    }

    return grupo;
  }

  async update(tenantId: string, id: string, dto: UpdateGrupoDto) {
    const existing = await this.prisma.grupo.findFirst({
      where: { id, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Grupo não encontrado.');
    }

    return this.prisma.grupo.update({
      where: { id },
      data: {
        ...(dto.nome !== undefined ? { nome: dto.nome.trim() } : {}),
        ...(dto.descricao !== undefined ? { descricao: dto.descricao?.trim() || null } : {}),
        ...(dto.perfis !== undefined || dto.perfil !== undefined
          ? { perfis: normalizePerfis(dto.perfis, dto.perfil) }
          : {}),
        ...(dto.modalidade !== undefined ? { modalidade: dto.modalidade } : {}),
        ...(dto.frequencia !== undefined ? { frequencia: dto.frequencia } : {}),
        ...(dto.diaSemana !== undefined ? { diaSemana: dto.diaSemana } : {}),
        ...(dto.horario !== undefined ? { horario: dto.horario?.trim() || null } : {}),
        ...(dto.bairro !== undefined ? { bairro: dto.bairro?.trim() || null } : {}),
        ...(dto.cidade !== undefined ? { cidade: dto.cidade?.trim() || null } : {}),
        ...(dto.estado !== undefined ? { estado: dto.estado?.trim() || null } : {}),
        ...(dto.endereco !== undefined ? { endereco: dto.endereco?.trim() || null } : {}),
        ...(dto.complemento !== undefined ? { complemento: dto.complemento?.trim() || null } : {}),
        ...(dto.linkOnline !== undefined ? { linkOnline: dto.linkOnline?.trim() || null } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
  }

  async updateStatus(tenantId: string, id: string, dto: UpdateGrupoStatusDto) {
    const existing = await this.prisma.grupo.findFirst({
      where: { id, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Grupo não encontrado.');
    }

    return this.prisma.grupo.update({
      where: { id },
      data: { status: dto.status },
    });
  }

  async remove(tenantId: string, id: string) {
    const existing = await this.prisma.grupo.findFirst({
      where: { id, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Grupo não encontrado.');
    }

    await this.prisma.grupo.delete({ where: { id } });
    return { message: 'Grupo excluído com sucesso.' };
  }

  async addOrReactivateMembro(
    tenantId: string,
    grupoId: string,
    dto: AddGrupoMembroDto,
    user: JwtPayload,
  ) {
    await this.authorization.assertCanManageGroup(user, grupoId);

    const ids = Array.from(
      new Set([
        ...(dto.membroIds ?? []),
        ...(dto.membroId ? [dto.membroId] : []),
      ]),
    );
    if (ids.length === 0) {
      throw new BadRequestException('Selecione ao menos um membro.');
    }

    const [grupo, membros] = await Promise.all([
      this.prisma.grupo.findFirst({ where: { id: grupoId, tenantId }, select: { id: true } }),
      this.prisma.client.membro.findMany({
        where: { id: { in: ids }, tenantId },
        select: { id: true },
      }),
    ]);

    if (!grupo) throw new NotFoundException('Grupo não encontrado.');
    if (membros.length !== ids.length) {
      throw new NotFoundException('Um ou mais membros não foram encontrados neste tenant.');
    }

    const now = new Date();
    const results = await this.prisma.$transaction(
      ids.map((membroId) =>
        this.prisma.grupoMembro.upsert({
          where: {
            grupoId_membroId: { grupoId, membroId },
          },
          create: {
            tenantId,
            grupoId,
            membroId,
            role: dto.role ?? GrupoMembroRole.MEMBER,
            isHost: dto.isHost ?? false,
            ativo: true,
            entrouEm: now,
          },
          update: {
            ativo: true,
            saiuEm: null,
            entrouEm: now,
            ...(dto.role !== undefined ? { role: dto.role } : {}),
            ...(dto.isHost !== undefined ? { isHost: dto.isHost } : {}),
          },
        }),
      ),
    );

    if (ids.length === 1 && dto.membroId && !dto.membroIds) {
      return results[0];
    }

    return {
      addedCount: results.length,
      items: results,
    };
  }

  async updateMembro(
    tenantId: string,
    grupoId: string,
    membroId: string,
    dto: UpdateGrupoMembroDto,
    user: JwtPayload,
  ) {
    await this.authorization.assertCanManageGroup(user, grupoId);

    const membership = await this.prisma.grupoMembro.findFirst({
      where: { tenantId, grupoId, membroId, ativo: true },
      select: { id: true },
    });
    if (!membership) {
      throw new NotFoundException('Participante ativo não encontrado neste grupo.');
    }

    return this.prisma.grupoMembro.update({
      where: { id: membership.id },
      data: {
        ...(dto.role !== undefined ? { role: dto.role } : {}),
        ...(dto.isHost !== undefined ? { isHost: dto.isHost } : {}),
      },
    });
  }

  async removeMembro(
    tenantId: string,
    grupoId: string,
    membroId: string,
    user: JwtPayload,
  ) {
    await this.authorization.assertCanManageGroup(user, grupoId);

    const membership = await this.prisma.grupoMembro.findFirst({
      where: { tenantId, grupoId, membroId, ativo: true },
      select: { id: true },
    });
    if (!membership) {
      throw new NotFoundException('Participante ativo não encontrado neste grupo.');
    }

    await this.prisma.grupoMembro.update({
      where: { id: membership.id },
      data: { ativo: false, saiuEm: new Date() },
    });

    return { message: 'Participante removido do grupo preservando histórico.' };
  }

  async listMembrosSemGrupo(tenantId: string) {
    return this.prisma.client.membro.findMany({
      where: {
        tenantId,
        status: StatusMembro.ATIVO,
        grupos: {
          none: {
            ativo: true,
            grupo: { status: StatusGrupo.ATIVO },
          },
        },
      },
      select: {
        id: true,
        nome: true,
        nomeExibicao: true,
        email: true,
        whatsapp: true,
        fotoUrl: true,
      },
      orderBy: { nome: 'asc' },
    });
  }

  async listMembrosDisponiveis(
    tenantId: string,
    grupoId: string,
    user: JwtPayload,
  ): Promise<
    Array<{
      id: string;
      nome: string;
      nomeExibicao: string | null;
      status: StatusMembro;
    }>
  > {
    const grupo = await this.prisma.grupo.findFirst({
      where: { id: grupoId, tenantId },
      select: { id: true },
    });
    if (!grupo) {
      throw new NotFoundException('Grupo não encontrado.');
    }

    await this.authorization.assertCanManageGroup(user, grupoId);

    const membros = (await this.prisma.client.membro.findMany({
      where: {
        tenantId,
        status: StatusMembro.ATIVO,
        grupos: {
          none: { grupoId, ativo: true },
        },
      },
      select: {
        id: true,
        nome: true,
        nomeExibicao: true,
        status: true,
      },
      orderBy: { nome: 'asc' },
    })) as Array<{
      id: string;
      nome: string;
      nomeExibicao: string | null;
      status: StatusMembro;
    }>;

    return membros;
  }

  async listEncontros(tenantId: string, grupoId: string, user: JwtPayload) {
    await this.authorization.assertCanManageGroup(user, grupoId);

    const grupo = await this.prisma.grupo.findFirst({
      where: { id: grupoId, tenantId },
      select: { id: true },
    });
    if (!grupo) throw new NotFoundException('Grupo não encontrado.');

    return this.prisma.grupoEncontro.findMany({
      where: { tenantId, grupoId },
      orderBy: { dataEncontro: 'desc' },
      take: 30,
      include: {
        presencas: {
          include: {
            membro: {
              select: {
                id: true,
                nome: true,
                nomeExibicao: true,
                whatsapp: true,
                status: true,
              },
            },
          },
        },
      },
    });
  }

  async saveEncontro(
    tenantId: string,
    grupoId: string,
    dto: SaveGrupoEncontroDto,
    user: JwtPayload,
  ) {
    await this.authorization.assertCanManageGroup(user, grupoId);

    const grupo = await this.prisma.grupo.findFirst({
      where: { id: grupoId, tenantId },
      select: { id: true },
    });
    if (!grupo) throw new NotFoundException('Grupo não encontrado.');

    const dataEncontro = parseCivilDateToUtcDate(dto.dataEncontro);
    const status = dto.status ?? StatusEncontroGrupo.REALIZADO;

    const requestedMemberIds = Array.from(
      new Set([
        ...(dto.presencas ?? []).map((p) => p.membroId),
        ...(dto.visitantes ?? []).map((v) => v.membroId).filter((id): id is string => Boolean(id)),
      ]),
    );

    if (requestedMemberIds.length > 0) {
      const validMembers = await this.prisma.client.membro.findMany({
        where: { id: { in: requestedMemberIds }, tenantId },
        select: { id: true },
      });
      if (validMembers.length !== requestedMemberIds.length) {
        throw new BadRequestException('Um ou mais membros informados não pertencem a este tenant.');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const encontro = await tx.grupoEncontro.upsert({
        where: {
          grupoId_dataEncontro: { grupoId, dataEncontro },
        },
        create: {
          tenantId,
          grupoId,
          dataEncontro,
          status,
          tema: dto.tema?.trim() || null,
          anotacoesPastorais: dto.anotacoesPastorais?.trim() || null,
          registradoPorUserId: user.sub,
        },
        update: {
          status,
          tema: dto.tema?.trim() || null,
          anotacoesPastorais: dto.anotacoesPastorais?.trim() || null,
          registradoPorUserId: user.sub,
        },
      });

      await tx.grupoEncontroPresenca.deleteMany({
        where: { encontroId: encontro.id },
      });

      const seenMemberIds = new Set<string>();
      const rowsToCreate: Prisma.GrupoEncontroPresencaCreateManyInput[] = [];

      for (const p of dto.presencas ?? []) {
        if (seenMemberIds.has(p.membroId)) continue;
        seenMemberIds.add(p.membroId);
        rowsToCreate.push({
          tenantId,
          encontroId: encontro.id,
          membroId: p.membroId,
          status: p.status,
          isVisitor: false,
          observacao: p.observacao?.trim() || null,
        });
      }

      for (const v of dto.visitantes ?? []) {
        let resolvedMembroId: string | null = v.membroId ?? null;
        const normalizedPhone = normalizePhone(v.whatsapp).phone ?? null;

        if (!resolvedMembroId && v.cadastrarComoVisitante) {
          if (normalizedPhone) {
            const existing = await tx.membro.findFirst({
              where: { tenantId, whatsapp: normalizedPhone, deletedAt: null },
              select: { id: true },
            });
            if (existing) {
              resolvedMembroId = existing.id;
            }
          }

          if (!resolvedMembroId) {
            const createdVisitor = await tx.membro.create({
              data: {
                tenantId,
                nome: v.nome.trim(),
                whatsapp: normalizedPhone,
                status: StatusMembro.VISITANTE,
              },
              select: { id: true },
            });
            resolvedMembroId = createdVisitor.id;
          }
        }

        if (resolvedMembroId) {
          if (seenMemberIds.has(resolvedMembroId)) continue;
          seenMemberIds.add(resolvedMembroId);
        }

        rowsToCreate.push({
          tenantId,
          encontroId: encontro.id,
          membroId: resolvedMembroId,
          status: StatusPresencaGrupo.PRESENTE,
          isVisitor: true,
          visitanteNome: v.nome.trim(),
          visitanteWhatsapp: normalizedPhone ?? (v.whatsapp?.trim() || null),
          observacao: v.observacao?.trim() || null,
        });
      }

      if (rowsToCreate.length > 0) {
        await tx.grupoEncontroPresenca.createMany({
          data: rowsToCreate,
        });
      }

      return tx.grupoEncontro.findUnique({
        where: { id: encontro.id },
        include: {
          presencas: {
            include: {
              membro: {
                select: {
                  id: true,
                  nome: true,
                  nomeExibicao: true,
                  whatsapp: true,
                  status: true,
                },
              },
            },
          },
        },
      });
    });
  }

  async updateEncontro(
    tenantId: string,
    grupoId: string,
    encontroId: string,
    dto: SaveGrupoEncontroDto,
    user: JwtPayload,
  ) {
    const existing = await this.prisma.grupoEncontro.findFirst({
      where: { id: encontroId, grupoId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Encontro não encontrado.');
    }
    return this.saveEncontro(tenantId, grupoId, dto, user);
  }

  async getHealthSummary(tenantId: string, user: JwtPayload) {
    const { weekStart, weekEnd } = getOperationalWeekBounds();
    const { startDate: rollingStart, endDate: rollingEnd } = getRollingDaysBounds(30);
    const meetingsQueryStart = rollingStart < weekStart ? rollingStart : weekStart;
    const meetingsQueryEnd = rollingEnd > weekEnd ? rollingEnd : weekEnd;

    const isBasic = user.role === Role.BASIC;
    const managedIds = isBasic ? await this.authorization.getManagedGroupIds(user) : null;

    if (isBasic && (!managedIds || managedIds.length === 0)) {
      return {
        gruposAtivos: 0,
        mediaPresencaSemana: null,
        visitantesSemana: 0,
        relatoriosPendentes: 0,
        membrosSemGrupo: 0,
        alertasAusencia: [],
      };
    }

    const groupWhere: Prisma.GrupoWhereInput = {
      tenantId,
      status: StatusGrupo.ATIVO,
      ...(managedIds ? { id: { in: managedIds } } : {}),
    };

    const [activeGroups, recentMeetings, membrosSemGrupo, alertasAusencia] = await Promise.all([
      this.prisma.grupo.findMany({
        where: groupWhere,
        select: {
          id: true,
          status: true,
          frequencia: true,
          diaSemana: true,
          horario: true,
          encontros: {
            orderBy: { dataEncontro: 'desc' },
            select: { dataEncontro: true },
            take: 1,
          },
        },
      }),
      this.prisma.grupoEncontro.findMany({
        where: {
          tenantId,
          ...(managedIds ? { grupoId: { in: managedIds } } : {}),
          dataEncontro: { gte: meetingsQueryStart, lte: meetingsQueryEnd },
        },
        select: {
          grupoId: true,
          dataEncontro: true,
          status: true,
          presencas: {
            select: { status: true, isVisitor: true },
          },
        },
      }),
      isBasic
        ? Promise.resolve(0)
        : this.prisma.client.membro.count({
            where: {
              tenantId,
              status: StatusMembro.ATIVO,
              grupos: {
                none: {
                  ativo: true,
                  grupo: { status: StatusGrupo.ATIVO },
                },
              },
            },
          }),
      this.getConsecutiveAbsenceAlerts(tenantId, managedIds),
    ]);

    const reportedGroupIds = new Set(
      recentMeetings
        .filter((m) => m.dataEncontro >= weekStart && m.dataEncontro <= weekEnd)
        .map((m) => m.grupoId),
    );
    let relatoriosPendentes = 0;
    for (const g of activeGroups) {
      const lastMeetingDate = g.encontros[0]?.dataEncontro ?? null;
      const st = classifyWeeklyReportStatus({
        status: g.status,
        frequencia: g.frequencia,
        diaSemana: g.diaSemana,
        horario: g.horario,
        hasReportThisWeek: reportedGroupIds.has(g.id),
        lastMeetingDate,
      });
      if (st === 'PENDENTE') relatoriosPendentes += 1;
    }

    let totalMemberMarks = 0;
    let totalPresentMarks = 0;
    let visitantesSemana = 0;

    for (const m of recentMeetings) {
      if (
        m.status !== StatusEncontroGrupo.REALIZADO ||
        m.dataEncontro < rollingStart ||
        m.dataEncontro > rollingEnd
      ) {
        continue;
      }
      for (const p of m.presencas) {
        if (p.isVisitor) {
          visitantesSemana += 1;
        } else {
          totalMemberMarks += 1;
          if (p.status === StatusPresencaGrupo.PRESENTE) {
            totalPresentMarks += 1;
          }
        }
      }
    }

    const mediaPresencaSemana =
      totalMemberMarks > 0
        ? Math.round((totalPresentMarks / totalMemberMarks) * 100)
        : null;

    return {
      gruposAtivos: activeGroups.length,
      mediaPresencaSemana,
      visitantesSemana,
      relatoriosPendentes,
      membrosSemGrupo,
      alertasAusencia,
    };
  }

  async getConsecutiveAbsenceAlerts(
    tenantId: string,
    allowedGroupIds?: string[] | null,
  ) {
    const rawAlerts = await this.prisma.$queryRaw<
      Array<{
        grupoId: string;
        grupoNome: string;
        membroId: string;
        membroNome: string;
        membroWhatsapp: string | null;
        faltasSeguidas: number;
        ultimoEncontro: string | null;
      }>
    >`
      WITH ranked_attendance AS (
        SELECT
          gm.group_id,
          g.name AS group_name,
          gm.member_id,
          m.name AS member_name,
          m.mobile_phone AS member_whatsapp,
          ga.status AS attendance_status,
          m2.meeting_date,
          ROW_NUMBER() OVER (
            PARTITION BY gm.group_id, gm.member_id
            ORDER BY m2.meeting_date DESC
          ) AS rn
        FROM tb_group_member gm
        INNER JOIN tb_group g ON g.id = gm.group_id
        INNER JOIN tb_member m ON m.id = gm.member_id
        INNER JOIN tb_group_meeting m2 ON m2.group_id = gm.group_id
        INNER JOIN tb_group_meeting_attendance ga
          ON ga.meeting_id = m2.id AND ga.member_id = gm.member_id
        WHERE gm.tenant_id = ${tenantId}
          AND gm.is_active = true
          AND g.status = 'ACTIVE'::"StatusGrupo"
          AND m.deleted_at IS NULL
          AND m2.status = 'HELD'::"StatusEncontroGrupo"
          AND m2.meeting_date >= DATE(gm.joined_at)
      ),
      first_non_absent AS (
        SELECT
          group_id,
          member_id,
          COALESCE(
            MIN(CASE WHEN attendance_status <> 'ABSENT'::"StatusPresencaGrupo" THEN rn END),
            999999
          ) AS stop_rn
        FROM ranked_attendance
        GROUP BY group_id, member_id
      )
      SELECT
        ra.group_id AS "grupoId",
        ra.group_name AS "grupoNome",
        ra.member_id AS "membroId",
        ra.member_name AS "membroNome",
        ra.member_whatsapp AS "membroWhatsapp",
        COUNT(*)::int AS "faltasSeguidas",
        MAX(ra.meeting_date)::text AS "ultimoEncontro"
      FROM ranked_attendance ra
      INNER JOIN first_non_absent fna
        ON fna.group_id = ra.group_id AND fna.member_id = ra.member_id
      WHERE ra.rn < fna.stop_rn
        AND ra.attendance_status = 'ABSENT'::"StatusPresencaGrupo"
      GROUP BY ra.group_id, ra.group_name, ra.member_id, ra.member_name, ra.member_whatsapp
      HAVING COUNT(*) >= 3
      ORDER BY COUNT(*) DESC, MAX(ra.meeting_date) DESC
    `;

    if (allowedGroupIds) {
      if (allowedGroupIds.length === 0) return [];
      const allowed = new Set(allowedGroupIds);
      return rawAlerts.filter((a) => allowed.has(a.grupoId));
    }

    return rawAlerts;
  }

  async findMyGroups(tenantId: string, user: JwtPayload) {
    if (!user.memberId) return [];

    // LGPD estrito: retorna apenas dados do grupo e participantes ativos, sem anotacoesPastorais nem faltas
    const memberships = await this.prisma.grupoMembro.findMany({
      where: {
        tenantId,
        membroId: user.memberId,
        ativo: true,
        grupo: { status: { not: StatusGrupo.ENCERRADO } },
      },
      orderBy: { grupo: { nome: 'asc' } },
      select: {
        role: true,
        isHost: true,
        grupo: {
          select: {
            id: true,
            nome: true,
            descricao: true,
            perfis: true,
            modalidade: true,
            diaSemana: true,
            horario: true,
            bairro: true,
            cidade: true,
            estado: true,
            endereco: true,
            complemento: true,
            linkOnline: true,
            status: true,
            membros: {
              where: { ativo: true, membro: { deletedAt: null } },
              orderBy: [{ role: 'asc' }, { membro: { nome: 'asc' } }],
              select: {
                role: true,
                isHost: true,
                membro: {
                  select: {
                    id: true,
                    nome: true,
                    nomeExibicao: true,
                    fotoUrl: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    return memberships.map((m) => ({
      role: m.role,
      isHost: m.isHost,
      grupo: m.grupo,
    }));
  }

  async preparePdfExportData(
    tenantId: string,
    user: JwtPayload,
    query: ExportGruposDto,
  ): Promise<GruposDocumentInput> {
    const isAdminOrStaff = this.authorization.canManageTenant(user);
    if (!isAdminOrStaff) {
      const managedIds = await this.authorization.getManagedGroupIds(user);
      if (managedIds.length === 0) {
        throw new ForbiddenException(
          'Acesso negado: apenas administradores, equipe ou líderes/co-líderes de grupo podem compartilhar o relatório em PDF.',
        );
      }
    }

    const [tenant, healthSummary, rawGroups] = await Promise.all([
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          nome: true,
          logoUrl: true,
          groupTerminology: true,
          groupTerminologyCustom: true,
        },
      }),
      this.getHealthSummary(tenantId, user),
      this.findAll(
        tenantId,
        {
          search: query.search,
          perfil: query.perfil,
        },
        user,
      ),
    ]);

    const visibleGroups = rawGroups.filter((g) => {
      if (g.status === StatusGrupo.ENCERRADO) return false;
      if (query.onlyMyGroups && user.memberId) {
        return g.membros.some((m) => m.membroId === user.memberId);
      }
      return true;
    });

    return {
      tenantId,
      organizationName: tenant?.nome ?? 'One Elo',
      logoUrl: tenant?.logoUrl ?? null,
      groupTerminology: tenant?.groupTerminology ?? GroupTerminology.GRUPOS_CRESCIMENTO,
      groupTerminologyCustom: tenant?.groupTerminologyCustom ?? null,
      isAdminOrStaff,
      issuedAt: new Date(),
      filters: {
        search: query.search?.trim() || undefined,
        perfil: query.perfil,
        onlyMyGroups: Boolean(query.onlyMyGroups),
      },
      summary: {
        gruposAtivos: healthSummary.gruposAtivos,
        mediaPresencaSemana: healthSummary.mediaPresencaSemana,
        visitantesSemana: healthSummary.visitantesSemana,
        relatoriosPendentes: healthSummary.relatoriosPendentes,
        membrosSemGrupo: healthSummary.membrosSemGrupo,
      },
      groups: visibleGroups.map((g) => ({
        id: g.id,
        nome: g.nome,
        status: g.status,
        perfis: g.perfis,
        frequencia: g.frequencia,
        diaSemana: g.diaSemana,
        horario: g.horario,
        bairro: g.bairro,
        cidade: g.cidade,
        activeMembersCount: g.activeMembersCount,
        weeklyReportStatus: g.weeklyReportStatus,
        leaders: g.membros
          .filter(
            (m) =>
              m.role === GrupoMembroRole.LEADER ||
              m.role === GrupoMembroRole.CO_LEADER,
          )
          .map((m) => ({
            nome: m.membro.nomeExibicao || m.membro.nome,
            role: m.role,
          })),
      })),
      alertasAusencia: healthSummary.alertasAusencia.map((a) => ({
        grupoNome: a.grupoNome,
        membroNome: a.membroNome,
        faltasSeguidas: a.faltasSeguidas,
      })),
    };
  }
}
