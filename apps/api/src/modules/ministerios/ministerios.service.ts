import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PlanEnforcementService } from '../../common/plan/plan-enforcement.service';
import { CreateMinisterioDto } from './dto/create-ministerio.dto';
import { UpdateMinisterioDto } from './dto/update-ministerio.dto';
import { Role, MinistryRole, StatusEvento, StatusMembro, AcaoAuditoria } from '@prisma/client';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { JwtPayload } from '../../common/types/jwt-payload.interface';
import { AuthorizationService } from '../../common/authorization/authorization.service';

@Injectable()
export class MinisteriosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorization: AuthorizationService,
    @Optional()
    private readonly planEnforcement?: PlanEnforcementService,
    @Optional()
    private readonly auditLog?: AuditLogService,
  ) {}

  private async enforceActiveMinistryLimit(
    tenantId: string,
    excludeMinistryId?: string,
  ) {
    if (this.planEnforcement) {
      await this.planEnforcement.assertCanAddActiveMinistry(tenantId, {
        excludeMinistryId,
      });
      return;
    }
    if (
      typeof this.prisma.tenant?.findUnique === 'function' &&
      typeof this.prisma.ministerio?.count === 'function'
    ) {
      await new PlanEnforcementService(this.prisma).assertCanAddActiveMinistry(
        tenantId,
        { excludeMinistryId },
      );
    }
  }

  private getStartOfTodayInSaoPaulo(now = new Date()) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      })
        .formatToParts(now)
        .filter((part) => part.type !== 'literal')
        .map((part) => [part.type, part.value]),
    );

    return new Date(`${parts.year}-${parts.month}-${parts.day}T00:00:00-03:00`);
  }

  private buildVisibleWhere(
    tenantId: string,
    user: JwtPayload,
    personalScope = false,
  ) {
    const where: any = { tenantId, ativo: true };

    // BASIC (ou consulta com escopo pessoal explícito) vê apenas os ministérios em que participa como LEADER ou ASSISTANT_LEADER
    if (user.role === Role.BASIC || personalScope) {
      if (!user.memberId) return null;
      where.membros = {
        some: {
          membroId: user.memberId,
          role: { in: [MinistryRole.LEADER, MinistryRole.ASSISTANT_LEADER] },
        },
      };
    }

    return where;
  }

  async create(tenantId: string, dto: CreateMinisterioDto) {
    await this.enforceActiveMinistryLimit(tenantId);

    const { funcoes, ...ministerioData } = dto;
    const ministerio = await this.prisma.ministerio.create({
      data: {
        ...ministerioData,
        tenantId,
      },
    });

    if (funcoes && funcoes.length > 0) {
      await this.prisma.ministerioFuncao.createMany({
        data: funcoes.map((f, i) => ({
          ministerioId: ministerio.id,
          nome: f,
          ordem: i
        }))
      });
    }

    void this.auditLog?.record({
      tenantId,
      entidade: 'ministerio',
      entidadeId: ministerio.id,
      acao: AcaoAuditoria.CRIAR,
      category: 'MINISTRIES',
      description: `Ministério criado: ${ministerio.nome}`,
      metadata: {
        ministerioId: ministerio.id,
        funcoesCount: funcoes?.length ?? 0,
      },
    });

    return ministerio;
  }

  async findAll(tenantId: string, user: JwtPayload) {
    const where = this.buildVisibleWhere(tenantId, user);
    if (!where) return [];

    const ministerios = await this.prisma.ministerio.findMany({
      where,
      include: {
        membros: {
          where: {
            role: { in: [MinistryRole.LEADER, MinistryRole.ASSISTANT_LEADER] },
            membro: { deletedAt: null, status: StatusMembro.ATIVO },
          },
          orderBy: {
            membro: { nome: 'asc' },
          },
          include: {
            membro: { select: { id: true, nome: true, nomeExibicao: true, email: true } },
          },
        },
        _count: {
          select: {
            membros: {
              where: {
                membro: { deletedAt: null, status: StatusMembro.ATIVO },
              },
            },
            escalas: true,
          },
        },
        funcoes: {
          orderBy: { ordem: 'asc' }
        }
      },
      orderBy: { nome: 'asc' },
    });

    const roleOrder: Record<MinistryRole, number> = {
      LEADER: 0,
      ASSISTANT_LEADER: 1,
      MEMBER: 2,
    };

    return ministerios.map((ministerio) => ({
      ...ministerio,
      membros: ministerio.membros.slice().sort((a, b) => {
        const roleDiff = roleOrder[a.role] - roleOrder[b.role];
        if (roleDiff !== 0) return roleDiff;
        return (a.membro?.nome ?? '').localeCompare(b.membro?.nome ?? '', 'pt-BR');
      }),
    }));
  }

  async findResumo(
    tenantId: string,
    user: JwtPayload,
    personalScope = false,
  ) {
    const where = this.buildVisibleWhere(tenantId, user, personalScope);
    if (!where) {
      return { ministerios: 0, membros: 0, aniversariantes: 0 };
    }

    const currentMonth = new Date().getMonth() + 1;

    const [ministeriosCount, membros, aniversariantes] = await Promise.all([
      this.prisma.ministerio.count({ where }),
      this.prisma.client.ministerioMembro.findMany({
        where: {
          ministerio: where,
          membro: { deletedAt: null, status: StatusMembro.ATIVO },
        },
        select: {
          membroId: true,
        },
        distinct: ['membroId'],
      }),
      this.prisma.client.ministerioMembro.findMany({
        where: {
          ministerio: where,
          membro: {
            deletedAt: null,
            status: StatusMembro.ATIVO,
            dataNascimento: { not: null },
          },
        },
        distinct: ['membroId'],
        select: {
          membroId: true,
          membro: {
            select: {
              dataNascimento: true,
            },
          },
        },
      }),
    ]);

    return {
      ministerios: ministeriosCount,
      membros: membros.length,
      aniversariantes: aniversariantes.filter((item) => {
        if (!item.membro?.dataNascimento) return false;
        return new Date(item.membro.dataNascimento).getMonth() + 1 === currentMonth;
      }).length,
    };
  }

  async findOne(tenantId: string, id: string, user: JwtPayload) {
    const ministerio = await this.prisma.ministerio.findFirst({
      where: {
        id,
        tenantId,
      },
      include: {
        membros: {
          where: {
            membro: { deletedAt: null, status: StatusMembro.ATIVO },
          },
          orderBy: {
            membro: { nome: 'asc' },
          },
          include: {
            membro: {
              select: {
                id: true,
                nome: true,
                nomeExibicao: true,
                whatsapp: true,
                email: true,
                status: true,
              },
            },
            funcoesDisponiveis: {
              include: { funcao: { select: { id: true, nome: true } } },
            },
          },
        },
        _count: {
          select: {
            membros: {
              where: {
                membro: { deletedAt: null, status: StatusMembro.ATIVO },
              },
            },
            escalas: true,
          },
        },
        funcoes: {
          orderBy: { ordem: 'asc' }
        }
      },
    });

    if (!ministerio) {
      throw new NotFoundException('Ministério não encontrado.');
    }

    // BASIC só pode ver ministérios em que participa como LEADER/ASSISTANT_LEADER
    if (user.role === Role.BASIC) {
      const isLeader = ministerio.membros.some(
        (m) => m.membroId === user.memberId &&
          (m.role === MinistryRole.LEADER || m.role === MinistryRole.ASSISTANT_LEADER),
      );
      if (!isLeader) {
        throw new ForbiddenException('Acesso negado a este ministério.');
      }
    }

    return ministerio;
  }

  async findMembrosDisponiveis(tenantId: string, ministerioId: string, user: JwtPayload) {
    const ministerio = await this.prisma.ministerio.findFirst({
      where: { id: ministerioId, tenantId },
    });
    if (!ministerio) {
      throw new NotFoundException('Ministério não encontrado.');
    }

    await this.authorization.assertCanManageMinistry(user, ministerioId);

    return this.prisma.client.membro.findMany({
      where: {
        tenantId,
        status: StatusMembro.ATIVO,
        ministerios: {
          none: { ministerioId },
        },
      },
      select: {
        id: true,
        tenantId: true,
        nome: true,
        nomeExibicao: true,
        email: true,
        whatsapp: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { nome: 'asc' },
    });
  }

  private async checkCanManageMinistry(
    user: JwtPayload,
    ministerioId: string,
  ): Promise<boolean> {
    if (typeof this.authorization.canManageMinistry === 'function') {
      return this.authorization.canManageMinistry(user, ministerioId);
    }
    try {
      await this.authorization.assertCanManageMinistry(user, ministerioId);
      return true;
    } catch (err) {
      if (err instanceof ForbiddenException) {
        return false;
      }
      throw err;
    }
  }

  async update(tenantId: string, id: string, dto: UpdateMinisterioDto, user: JwtPayload) {
    const ministerioAtual = await this.prisma.ministerio.findFirst({
      where: { id, tenantId },
      select: {
        id: true,
        ativo: true,
        usaEscalas: true,
        funcoes: { select: { id: true, nome: true, ordem: true } },
        ...(user.role === Role.BASIC
          ? {
              membros: {
                where: {
                  membroId: user.memberId ?? '__none__',
                  role: { in: [MinistryRole.LEADER, MinistryRole.ASSISTANT_LEADER] },
                },
                select: { membroId: true, role: true },
              },
            }
          : {}),
      },
    });

    if (!ministerioAtual) {
      throw new NotFoundException('Ministério não encontrado.');
    }

    if (user.role === Role.BASIC) {
      const isLeader =
        Array.isArray((ministerioAtual as any).membros) &&
        (ministerioAtual as any).membros.length > 0;
      if (!isLeader) {
        throw new ForbiddenException('Acesso negado a este ministério.');
      }
    }

    if (dto.ativo === true && ministerioAtual.ativo === false) {
      await this.enforceActiveMinistryLimit(tenantId, id);
    }

    if (dto.usaEscalas === false && ministerioAtual.usaEscalas) {
      const eventosFuturos = await this.prisma.evento.count({
        where: {
          tenantId,
          status: StatusEvento.AGENDADO,
          dataInicio: { gte: this.getStartOfTodayInSaoPaulo() },
          ministerios: { some: { ministerioId: id, requerEscala: true } },
        },
      });

      if (eventosFuturos > 0) {
        throw new ConflictException(
          `Este ministério possui ${eventosFuturos} evento(s) agendado(s), de hoje em diante, que ainda precisam de escala. Desmarque essa necessidade nos eventos antes de desativar as escalas do ministério.`,
        );
      }
    }

    const { funcoes, funcoesDetalhadas, ...ministerioData } = dto;

    if (Object.keys(ministerioData).length > 0) {
      await this.prisma.ministerio.update({
        where: { id },
        data: ministerioData,
      });
    }

    if (funcoesDetalhadas) {
      await this.syncMinisterioFuncoes(
        id,
        ministerioAtual.funcoes ?? [],
        funcoesDetalhadas.map((item) => ({
          id: item.id,
          nome: item.nome.trim(),
        })),
      );
    } else if (funcoes) {
      const uniqueFuncoes = Array.from(new Set(funcoes));
      const existingFuncoes = ministerioAtual.funcoes ?? [];
      const existingByName = new Map(existingFuncoes.map((f) => [f.nome, f]));
      const removedNames = existingFuncoes
        .filter((f) => !uniqueFuncoes.includes(f.nome))
        .map((f) => f.nome);

      if (removedNames.length > 0) {
        try {
          await this.prisma.ministerioFuncao.deleteMany({
            where: {
              ministerioId: id,
              nome: { in: removedNames },
            },
          });
        } catch {
          // Ignora possíveis erros de foreign key para funções já vinculadas a escalas
        }
      }

      const toCreate: Array<{ ministerioId: string; nome: string; ordem: number }> = [];
      const toUpdateOrder: Array<{ id: string; ordem: number }> = [];

      for (let i = 0; i < uniqueFuncoes.length; i++) {
        const fNome = uniqueFuncoes[i];
        const existing = existingByName.get(fNome);
        if (!existing) {
          toCreate.push({ ministerioId: id, nome: fNome, ordem: i });
        } else if (existing.ordem !== i) {
          toUpdateOrder.push({ id: existing.id, ordem: i });
        }
      }

      if (toCreate.length > 0) {
        await this.prisma.ministerioFuncao.createMany({
          data: toCreate,
          skipDuplicates: true,
        });
      }

      if (toUpdateOrder.length > 0) {
        await this.prisma.$transaction(
          toUpdateOrder.map((item) =>
            this.prisma.ministerioFuncao.update({
              where: { id: item.id },
              data: { ordem: item.ordem },
            }),
          ),
        );
      }
    }

    return this.findOne(tenantId, id, user);
  }

  private async syncMinisterioFuncoes(
    ministerioId: string,
    existingFuncoes: Array<{ id: string; nome: string; ordem: number }>,
    desiredItems: Array<{ id?: string; nome: string }>,
  ) {
    const normalizedItems: Array<{ id?: string; nome: string }> = [];
    const seenNames = new Set<string>();

    for (const item of desiredItems) {
      const trimmedName = item.nome.trim();
      if (!trimmedName) {
        throw new BadRequestException('Nome da função não pode ser vazio.');
      }
      if (seenNames.has(trimmedName)) {
        throw new BadRequestException(`Já existe uma função com o nome "${trimmedName}" neste ministério.`);
      }
      seenNames.add(trimmedName);
      normalizedItems.push({ id: item.id, nome: trimmedName });
    }

    const existingById = new Map(existingFuncoes.map((f) => [f.id, f]));
    const existingByName = new Map(existingFuncoes.map((f) => [f.nome, f]));
    const matchedIds = new Set<string>();

    const resolved = normalizedItems.map((item) => {
      if (item.id) {
        const existing = existingById.get(item.id);
        if (!existing) {
          throw new BadRequestException('Função não encontrada neste ministério.');
        }
        matchedIds.add(existing.id);
        return { existing, nome: item.nome };
      }

      const byName = existingByName.get(item.nome);
      if (byName && !matchedIds.has(byName.id)) {
        matchedIds.add(byName.id);
        return { existing: byName, nome: item.nome };
      }

      return { existing: undefined, nome: item.nome };
    });

    const removedIds = existingFuncoes
      .filter((f) => !matchedIds.has(f.id))
      .map((f) => f.id);

    if (removedIds.length > 0) {
      try {
        await this.prisma.ministerioFuncao.deleteMany({
          where: {
            ministerioId,
            id: { in: removedIds },
          },
        });
      } catch {
        // Ignora possíveis erros de foreign key para funções já vinculadas a escalas
      }
    }

    const toCreate: Array<{ ministerioId: string; nome: string; ordem: number }> = [];
    const toUpdate: Array<{ id: string; data: { nome?: string; ordem?: number } }> = [];

    for (let i = 0; i < resolved.length; i++) {
      const { existing, nome } = resolved[i];
      if (!existing) {
        toCreate.push({ ministerioId, nome, ordem: i });
      } else {
        const data: { nome?: string; ordem?: number } = {};
        if (existing.nome !== nome) data.nome = nome;
        if (existing.ordem !== i) data.ordem = i;
        if (Object.keys(data).length > 0) {
          toUpdate.push({ id: existing.id, data });
        }
      }
    }

    if (toCreate.length > 0) {
      await this.prisma.ministerioFuncao.createMany({
        data: toCreate,
        skipDuplicates: true,
      });
    }

    if (toUpdate.length > 0) {
      await this.prisma.$transaction(
        toUpdate.map((item) =>
          this.prisma.ministerioFuncao.update({
            where: { id: item.id },
            data: item.data,
          }),
        ),
      );
    }
  }

  async remove(tenantId: string, id: string, user: JwtPayload) {
    const ministerio = await this.prisma.ministerio.findFirst({
      where: { id, tenantId },
      select: {
        id: true,
        ...(user.role === Role.BASIC
          ? {
              membros: {
                where: {
                  membroId: user.memberId ?? '__none__',
                  role: { in: [MinistryRole.LEADER, MinistryRole.ASSISTANT_LEADER] },
                },
                select: { membroId: true },
              },
            }
          : {}),
      },
    });

    if (!ministerio) {
      throw new NotFoundException('Ministério não encontrado.');
    }

    if (user.role === Role.BASIC) {
      const isLeader =
        Array.isArray((ministerio as any).membros) &&
        (ministerio as any).membros.length > 0;
      if (!isLeader) {
        throw new ForbiddenException('Acesso negado a este ministério.');
      }
    }

    return this.prisma.ministerio.update({
      where: { id },
      data: { ativo: false },
    });
  }

  async addMembro(
    tenantId: string,
    ministerioId: string,
    membroId: string,
    role: MinistryRole = MinistryRole.MEMBER,
    funcaoIds: string[] | undefined,
    podeSerEscalado: boolean | undefined,
    user: JwtPayload,
  ) {
    const [ministerio, canManage, membro] = await Promise.all([
      this.prisma.ministerio.findFirst({
        where: { id: ministerioId, tenantId },
        select: { id: true },
      }),
      this.checkCanManageMinistry(user, ministerioId),
      this.prisma.client.membro.findFirst({
        where: { id: membroId, tenantId, status: StatusMembro.ATIVO },
        select: { id: true },
      }),
      funcaoIds !== undefined
        ? this.validateFuncoesDisponiveis(ministerioId, funcaoIds)
        : Promise.resolve(),
    ]);

    if (!ministerio) throw new NotFoundException('Ministério não encontrado.');
    if (!canManage) {
      throw new ForbiddenException('Acesso negado: você não lidera este ministério.');
    }

    if (role === MinistryRole.LEADER && !this.authorization.canManageTenant(user)) {
      throw new ForbiddenException('Apenas administradores podem definir líderes.');
    }

    if (!membro) throw new NotFoundException('Membro não encontrado.');

    await this.prisma.ministerioMembro.upsert({
      where: {
        ministerioId_membroId: { ministerioId, membroId },
      },
      create: { ministerioId, membroId, role, podeSerEscalado: podeSerEscalado ?? true },
      update: { role, podeSerEscalado },
    });

    if (funcaoIds !== undefined) {
      await this.syncFuncoesDisponiveis(ministerioId, membroId, funcaoIds, true);
    }

    return { message: 'Membro adicionado ao ministério com sucesso.' };
  }

  private async syncFuncoesDisponiveis(
    ministerioId: string,
    membroId: string,
    funcaoIds: string[],
    skipValidation = false,
  ) {
    const uniqueFuncaoIds = [...new Set(funcaoIds)];
    if (!skipValidation) {
      await this.validateFuncoesDisponiveis(ministerioId, uniqueFuncaoIds);
    }
    await this.prisma.ministerioMembroFuncao.deleteMany({
      where: { ministerioId, membroId, funcaoId: { notIn: uniqueFuncaoIds } },
    });
    if (uniqueFuncaoIds.length > 0) {
      await this.prisma.ministerioMembroFuncao.createMany({
        data: uniqueFuncaoIds.map((funcaoId) => ({ ministerioId, membroId, funcaoId })),
        skipDuplicates: true,
      });
    }
  }

  private async validateFuncoesDisponiveis(ministerioId: string, funcaoIds: string[]) {
    const uniqueFuncaoIds = [...new Set(funcaoIds)];
    if (uniqueFuncaoIds.length === 0) return;

    const funcoesDoMinisterio = await this.prisma.ministerioFuncao.count({
      where: { ministerioId, id: { in: uniqueFuncaoIds } },
    });
    if (funcoesDoMinisterio !== uniqueFuncaoIds.length) {
      throw new BadRequestException('Uma ou mais funções não pertencem a este ministério.');
    }
  }

  async removeMembro(tenantId: string, ministerioId: string, membroId: string, user: JwtPayload) {
    const canManageTenant = this.authorization.canManageTenant(user);
    const [ministerio, canManage, targetMember] = await Promise.all([
      this.prisma.ministerio.findFirst({
        where: { id: ministerioId, tenantId },
        select: { id: true },
      }),
      this.checkCanManageMinistry(user, ministerioId),
      !canManageTenant
        ? this.prisma.ministerioMembro.findUnique({
            where: { ministerioId_membroId: { ministerioId, membroId } },
            select: { role: true },
          })
        : Promise.resolve(null),
    ]);

    if (!ministerio) throw new NotFoundException('Ministério não encontrado.');
    if (!canManage) {
      throw new ForbiddenException('Acesso negado: você não lidera este ministério.');
    }

    // LEADER não pode remover outro LEADER
    if (!canManageTenant && targetMember?.role === MinistryRole.LEADER) {
      throw new ForbiddenException('Líderes não podem remover outros líderes.');
    }

    await this.prisma.ministerioMembro.deleteMany({
      where: { ministerioId, membroId },
    });

    return { message: 'Membro removido do ministério com sucesso.' };
  }

  async updateMembroRole(
    tenantId: string,
    ministerioId: string,
    membroId: string,
    role: MinistryRole | undefined,
    funcaoIds: string[] | undefined,
    podeSerEscalado: boolean | undefined,
    user: JwtPayload,
  ) {
    const [ministerio, canManage, membership] = await Promise.all([
      this.prisma.ministerio.findFirst({
        where: { id: ministerioId, tenantId },
        select: { id: true },
      }),
      this.checkCanManageMinistry(user, ministerioId),
      this.prisma.ministerioMembro.findUnique({
        where: { ministerioId_membroId: { ministerioId, membroId } },
        select: { role: true },
      }),
      funcaoIds !== undefined
        ? this.validateFuncoesDisponiveis(ministerioId, funcaoIds)
        : Promise.resolve(),
    ]);

    if (!ministerio) throw new NotFoundException('Ministério não encontrado.');
    if (!canManage) {
      throw new ForbiddenException('Acesso negado: você não lidera este ministério.');
    }
    if (!membership) throw new NotFoundException('Membro não participa deste ministério.');

    if (role !== undefined) {
      if (
        !this.authorization.canManageTenant(user) &&
        (role === MinistryRole.LEADER ||
          membership.role === MinistryRole.LEADER ||
          user.memberId === membroId)
      ) {
        throw new ForbiddenException('Apenas administradores podem alterar papéis no ministério.');
      }
      // Apenas ADMIN/STAFF podem promover a LEADER
      if (role === MinistryRole.LEADER && user.role === Role.BASIC) {
        throw new ForbiddenException('Apenas administradores podem definir líderes.');
      }
      // LEADER não pode se auto-promover
      if (user.memberId === membroId && role === MinistryRole.LEADER) {
        throw new ForbiddenException('Você não pode se auto-promover a líder.');
      }
    }

    const updateData: { role?: MinistryRole; podeSerEscalado?: boolean } = {};
    if (role !== undefined) updateData.role = role;
    if (podeSerEscalado !== undefined) updateData.podeSerEscalado = podeSerEscalado;

    if (Object.keys(updateData).length > 0) {
      await this.prisma.ministerioMembro.update({
        where: { ministerioId_membroId: { ministerioId, membroId } },
        data: updateData,
      });
    }

    if (funcaoIds !== undefined) {
      await this.syncFuncoesDisponiveis(ministerioId, membroId, funcaoIds, true);
    }

    return { message: 'Membro atualizado com sucesso.' };
  }
}
