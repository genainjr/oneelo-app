import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { MinistryRole, Plano, Role, StatusMembro } from '@prisma/client';
import { AuthorizationService } from '../../common/authorization/authorization.service';
import { PlanEnforcementService } from '../../common/plan/plan-enforcement.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { JwtPayload } from '../../common/types/jwt-payload.interface';
import { MinisteriosService } from './ministerios.service';

describe('MinisteriosService - elegibilidade para escalas', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const ministerioId = '22222222-2222-4222-8222-222222222222';
  const membroId = '33333333-3333-4333-8333-333333333333';
  const admin: JwtPayload = { sub: '44444444-4444-4444-8444-444444444444', email: 'admin@igreja.com', role: Role.ADMIN, tenantId };

  const createContext = () => {
    const membro = { findFirst: jest.fn().mockResolvedValue({ id: membroId }) };
    const prisma = {
      ministerio: {
        findFirst: jest.fn().mockResolvedValue({
          id: ministerioId, tenantId, nome: 'Infantil', ativo: true, usaEscalas: true,
          membros: [], funcoes: [], _count: { escalas: 0 },
        }),
        update: jest.fn().mockResolvedValue({ id: ministerioId }),
      },
      evento: { count: jest.fn().mockResolvedValue(0) },
      client: { membro },
      ministerioMembro: {
        findUnique: jest.fn().mockResolvedValue({ ministerioId, membroId, role: MinistryRole.MEMBER }),
        upsert: jest.fn().mockResolvedValue({ ministerioId, membroId }),
        update: jest.fn().mockResolvedValue({ ministerioId, membroId }),
      },
    };
    const authorization = { assertCanManageMinistry: jest.fn().mockResolvedValue(undefined), canManageTenant: jest.fn().mockReturnValue(true) };
    const service = new MinisteriosService(prisma as unknown as PrismaService, authorization as unknown as AuthorizationService);
    return { service, prisma };
  };

  it('bloqueia desativacao quando existem eventos futuros que precisam de escala', async () => {
    const { service, prisma } = createContext();
    prisma.evento.count.mockResolvedValue(2);
    await expect(service.update(tenantId, ministerioId, { usaEscalas: false }, admin)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.evento.count).toHaveBeenCalledWith({ where: expect.objectContaining({ tenantId, status: 'AGENDADO', ministerios: { some: { ministerioId, requerEscala: true } } }) });
    const conflictWhere = prisma.evento.count.mock.calls[0][0].where;
    expect(conflictWhere.dataInicio.gte).toBeInstanceOf(Date);
    expect(conflictWhere.dataInicio.gte.getTime()).toBeLessThanOrEqual(Date.now());
    expect(prisma.ministerio.update).not.toHaveBeenCalled();
  });

  it('mantem novos vinculos elegiveis por padrao', async () => {
    const { service, prisma } = createContext();
    await service.addMembro(tenantId, ministerioId, membroId, MinistryRole.MEMBER, undefined, undefined, admin);
    expect(prisma.ministerioMembro.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ podeSerEscalado: true }) }));
  });

  it('permite retirar a elegibilidade sem remover o membro do ministerio', async () => {
    const { service, prisma } = createContext();
    await service.updateMembroRole(tenantId, ministerioId, membroId, undefined, undefined, false, admin);
    expect(prisma.ministerioMembro.update).toHaveBeenCalledWith({
      where: { ministerioId_membroId: { ministerioId, membroId } }, data: { podeSerEscalado: false },
    });
  });

  it('filtra findResumo pelos ministerios liderados quando personalScope=true mesmo para ADMIN', async () => {
    const { service, prisma } = createContext();
    (prisma.ministerio as any).count = jest.fn().mockResolvedValue(1);
    (prisma.client as any).ministerioMembro = {
      findMany: jest.fn()
        .mockResolvedValueOnce([{ membroId }])
        .mockResolvedValueOnce([{ membroId, membro: { dataNascimento: new Date() } }]),
    };

    const adminComMembro: JwtPayload = { ...admin, memberId: membroId };
    const resumo = await service.findResumo(tenantId, adminComMembro, true);

    expect(resumo).toEqual({ ministerios: 1, membros: 1, aniversariantes: 1 });
    expect((prisma.ministerio as any).count).toHaveBeenCalledWith({
      where: {
        tenantId,
        ativo: true,
        membros: {
          some: {
            membroId,
            role: { in: [MinistryRole.LEADER, MinistryRole.ASSISTANT_LEADER] },
          },
        },
      },
    });
  });

  it('retorna zeros em findResumo com personalScope=true quando ADMIN nao possui memberId', async () => {
    const { service, prisma } = createContext();
    (prisma.ministerio as any).count = jest.fn();

    const resumo = await service.findResumo(tenantId, admin, true);

    expect(resumo).toEqual({ ministerios: 0, membros: 0, aniversariantes: 0 });
    expect((prisma.ministerio as any).count).not.toHaveBeenCalled();
  });

  it('mantem escopo global do tenant em findResumo para ADMIN quando personalScope=false', async () => {
    const { service, prisma } = createContext();
    (prisma.ministerio as any).count = jest.fn().mockResolvedValue(4);
    (prisma.client as any).ministerioMembro = {
      findMany: jest.fn()
        .mockResolvedValueOnce([{ membroId }])
        .mockResolvedValueOnce([]),
    };

    const resumo = await service.findResumo(tenantId, { ...admin, memberId: membroId }, false);

    expect(resumo).toEqual({ ministerios: 4, membros: 1, aniversariantes: 0 });
    expect((prisma.ministerio as any).count).toHaveBeenCalledWith({
      where: { tenantId, ativo: true },
    });
  });

  it('bloqueia criacao e reativacao de ministerio ao atingir o limite do plano GRATUITO (3 ativos)', async () => {
    const prisma = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue({ id: tenantId, plano: Plano.GRATUITO }),
      },
      ministerio: {
        count: jest.fn().mockResolvedValue(3),
        findFirst: jest.fn().mockResolvedValue({
          id: ministerioId,
          tenantId,
          nome: 'Infantil',
          ativo: false,
          usaEscalas: false,
          membros: [],
          funcoes: [],
          _count: { escalas: 0 },
        }),
        create: jest.fn(),
        update: jest.fn(),
      },
      evento: { count: jest.fn().mockResolvedValue(0) },
      client: {
        ministerio: { create: jest.fn() },
      },
    };
    const authorization = {
      assertCanManageMinistry: jest.fn().mockResolvedValue(undefined),
      canManageTenant: jest.fn().mockReturnValue(true),
    };
    const planEnforcement = new PlanEnforcementService(prisma as unknown as PrismaService);
    const service = new MinisteriosService(
      prisma as unknown as PrismaService,
      authorization as unknown as AuthorizationService,
      planEnforcement,
    );

    await expect(
      service.create(tenantId, { nome: 'Quarto Ministerio' } as any),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.client.ministerio.create).not.toHaveBeenCalled();

    await expect(
      service.update(tenantId, ministerioId, { ativo: true }, admin),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.ministerio.update).not.toHaveBeenCalled();
  });

  it('atualiza funcoes com diff em memoria preservando FK, createMany e pulando update escalar vazio', async () => {
    const prisma = {
      ministerio: {
        findFirst: jest.fn().mockResolvedValue({
          id: ministerioId,
          tenantId,
          nome: 'Louvor',
          ativo: true,
          usaEscalas: true,
          membros: [],
          funcoes: [
            { id: 'f-1', nome: 'Vocal', ordem: 0 },
            { id: 'f-2', nome: 'Guitarra', ordem: 1 },
            { id: 'f-3', nome: 'Antiga', ordem: 2 },
          ],
          _count: { escalas: 0 },
        }),
        update: jest.fn(),
      },
      ministerioFuncao: {
        deleteMany: jest.fn().mockRejectedValue(new Error('FK constraint')),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn((args) => args),
      },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    const authorization = {
      canManageMinistry: jest.fn().mockResolvedValue(true),
      assertCanManageMinistry: jest.fn().mockResolvedValue(undefined),
      canManageTenant: jest.fn().mockReturnValue(true),
    };
    const service = new MinisteriosService(
      prisma as unknown as PrismaService,
      authorization as unknown as AuthorizationService,
    );

    await service.update(tenantId, ministerioId, { funcoes: ['Guitarra', 'Vocal', 'Teclado'] }, admin);

    expect(prisma.ministerio.update).not.toHaveBeenCalled();
    expect(prisma.ministerioFuncao.deleteMany).toHaveBeenCalledWith({
      where: { ministerioId, nome: { in: ['Antiga'] } },
    });
    expect(prisma.ministerioFuncao.createMany).toHaveBeenCalledWith({
      data: [{ ministerioId, nome: 'Teclado', ordem: 2 }],
      skipDuplicates: true,
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.ministerioFuncao.update).toHaveBeenCalledWith({ where: { id: 'f-2' }, data: { ordem: 0 } });
    expect(prisma.ministerioFuncao.update).toHaveBeenCalledWith({ where: { id: 'f-1' }, data: { ordem: 1 } });
  });

  it('funde role + podeSerEscalado em 1 update e valida funcoesDisponiveis apenas uma vez', async () => {
    const prisma = {
      ministerio: {
        findFirst: jest.fn().mockResolvedValue({ id: ministerioId }),
      },
      ministerioMembro: {
        findUnique: jest.fn().mockResolvedValue({ role: MinistryRole.MEMBER }),
        update: jest.fn().mockResolvedValue({ ministerioId, membroId }),
      },
      ministerioFuncao: {
        count: jest.fn().mockResolvedValue(2),
      },
      ministerioMembroFuncao: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
    };
    const authorization = {
      canManageMinistry: jest.fn().mockResolvedValue(true),
      assertCanManageMinistry: jest.fn().mockResolvedValue(undefined),
      canManageTenant: jest.fn().mockReturnValue(true),
    };
    const service = new MinisteriosService(
      prisma as unknown as PrismaService,
      authorization as unknown as AuthorizationService,
    );

    await service.updateMembroRole(
      tenantId,
      ministerioId,
      membroId,
      MinistryRole.ASSISTANT_LEADER,
      ['f-1', 'f-2'],
      false,
      admin,
    );

    expect(prisma.ministerioMembro.update).toHaveBeenCalledTimes(1);
    expect(prisma.ministerioMembro.update).toHaveBeenCalledWith({
      where: { ministerioId_membroId: { ministerioId, membroId } },
      data: { role: MinistryRole.ASSISTANT_LEADER, podeSerEscalado: false },
    });
    expect(prisma.ministerioFuncao.count).toHaveBeenCalledTimes(1);
    expect(prisma.ministerioMembroFuncao.createMany).toHaveBeenCalledWith({
      data: [
        { ministerioId, membroId, funcaoId: 'f-1' },
        { ministerioId, membroId, funcaoId: 'f-2' },
      ],
      skipDuplicates: true,
    });
  });

  it('preserva 404 antes de 403 e bloqueia lider removendo outro lider em removeMembro', async () => {
    const basicLeader: JwtPayload = { sub: 'u-1', email: 'lider@igreja.com', role: Role.BASIC, tenantId, memberId: 'm-lider' };
    const prisma = {
      ministerio: {
        findFirst: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: ministerioId }),
      },
      ministerioMembro: {
        findUnique: jest.fn().mockResolvedValue({ role: MinistryRole.LEADER }),
        deleteMany: jest.fn(),
      },
    };
    const authorization = {
      canManageMinistry: jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      assertCanManageMinistry: jest.fn(),
      canManageTenant: jest.fn().mockReturnValue(false),
    };
    const service = new MinisteriosService(
      prisma as unknown as PrismaService,
      authorization as unknown as AuthorizationService,
    );

    await expect(service.removeMembro(tenantId, 'missing-min', membroId, basicLeader)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.removeMembro(tenantId, ministerioId, membroId, basicLeader)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.ministerioMembro.deleteMany).not.toHaveBeenCalled();
  });

  it('findMembrosDisponiveis inclui nomeExibicao no select para busca completa no modal', async () => {
    const prisma = {
      ministerio: {
        findFirst: jest.fn().mockResolvedValue({ id: ministerioId }),
      },
      client: {
        membro: {
          findMany: jest.fn().mockResolvedValue([]),
        },
      },
    };
    const authorization = {
      assertCanManageMinistry: jest.fn().mockResolvedValue(undefined),
    };
    const service = new MinisteriosService(
      prisma as unknown as PrismaService,
      authorization as unknown as AuthorizationService,
    );

    await service.findMembrosDisponiveis(tenantId, ministerioId, admin);

    expect(prisma.client.membro.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          nome: true,
          nomeExibicao: true,
        }),
      }),
    );
  });

  it('update com funcoesDetalhadas edita funcao existente por id preservando vinculos', async () => {
    const prisma = {
      ministerio: {
        findFirst: jest.fn().mockResolvedValue({
          id: ministerioId,
          ativo: true,
          usaEscalas: true,
          funcoes: [
            { id: 'f-1', nome: 'Vocal', ordem: 0 },
            { id: 'f-2', nome: 'Antiga', ordem: 1 },
          ],
          _count: { escalas: 0 },
        }),
        update: jest.fn(),
      },
      ministerioFuncao: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn((args) => args),
      },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    const authorization = {
      canManageMinistry: jest.fn().mockResolvedValue(true),
      assertCanManageMinistry: jest.fn().mockResolvedValue(undefined),
      canManageTenant: jest.fn().mockReturnValue(true),
    };
    const service = new MinisteriosService(
      prisma as unknown as PrismaService,
      authorization as unknown as AuthorizationService,
    );

    await service.update(
      tenantId,
      ministerioId,
      {
        funcoesDetalhadas: [
          { id: 'f-1', nome: 'Vocal Principal' },
          { nome: 'Teclado' },
        ],
      },
      admin,
    );

    expect(prisma.ministerioFuncao.deleteMany).toHaveBeenCalledWith({
      where: { ministerioId, id: { in: ['f-2'] } },
    });
    expect(prisma.ministerioFuncao.createMany).toHaveBeenCalledWith({
      data: [{ ministerioId, nome: 'Teclado', ordem: 1 }],
      skipDuplicates: true,
    });
    expect(prisma.ministerioFuncao.update).toHaveBeenCalledWith({
      where: { id: 'f-1' },
      data: { nome: 'Vocal Principal' },
    });
  });

  it('findOne inclui _count.membros ativos para nao zerar contagem no card apos sync', async () => {
    const prisma = {
      ministerio: {
        findFirst: jest.fn().mockResolvedValue({
          id: ministerioId,
          membros: [],
          funcoes: [],
          _count: { membros: 5, escalas: 0 },
        }),
      },
    };
    const authorization = {
      canManageMinistry: jest.fn().mockResolvedValue(true),
      assertCanManageMinistry: jest.fn().mockResolvedValue(undefined),
      canManageTenant: jest.fn().mockReturnValue(true),
    };
    const service = new MinisteriosService(
      prisma as unknown as PrismaService,
      authorization as unknown as AuthorizationService,
    );

    const result = await service.findOne(tenantId, ministerioId, admin);

    expect(prisma.ministerio.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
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
        }),
      }),
    );
    expect(result._count.membros).toBe(5);
  });
});
