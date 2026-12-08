import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  GrupoMembroRole,
  Role,
  StatusEncontroGrupo,
  StatusGrupo,
  StatusMembro,
  StatusPresencaGrupo,
} from '@prisma/client';
import { AuthorizationService } from '../../common/authorization/authorization.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { JwtPayload } from '../../common/types/jwt-payload.interface';
import { getRollingDaysBounds } from './grupos-health.helper';
import { GruposService } from './grupos.service';

describe('GruposService', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const grupoId = '22222222-2222-4222-8222-222222222222';
  const membroId = '33333333-3333-4333-8333-333333333333';
  const admin: JwtPayload = {
    sub: 'admin-1',
    email: 'admin@igreja.com',
    role: Role.ADMIN,
    tenantId,
  };
  const basicMember: JwtPayload = {
    sub: 'basic-1',
    email: 'membro@igreja.com',
    role: Role.BASIC,
    tenantId,
    memberId: membroId,
  };

  it('bloqueia BASIC sem lideranca em findOne e filtra findAll para apenas grupos liderados', async () => {
    const prisma = {
      grupo: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const authorization = {
      assertCanManageGroup: jest.fn().mockRejectedValue(new ForbiddenException()),
      getManagedGroupIds: jest.fn().mockResolvedValue([]),
      canManageTenant: jest.fn().mockReturnValue(false),
    };
    const service = new GruposService(
      prisma as unknown as PrismaService,
      authorization as unknown as AuthorizationService,
    );

    await expect(service.findOne(tenantId, grupoId, basicMember)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    const list = await service.findAll(tenantId, {}, basicMember);
    expect(list).toEqual([]);
    expect(prisma.grupo.findMany).not.toHaveBeenCalled();
  });

  it('saveEncontro cria visitante sem sobrescrever membro ATIVO existente e faz deleteMany+createMany idempotente', async () => {
    const tx = {
      grupoEncontro: {
        upsert: jest.fn().mockResolvedValue({ id: 'enc-1' }),
        findUnique: jest.fn().mockResolvedValue({ id: 'enc-1', presencas: [] }),
      },
      grupoEncontroPresenca: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      membro: {
        findFirst: jest.fn().mockResolvedValue({ id: 'membro-existente-1' }),
        create: jest.fn(),
      },
    };
    const prisma = {
      grupo: { findFirst: jest.fn().mockResolvedValue({ id: grupoId }) },
      client: {
        membro: { findMany: jest.fn().mockResolvedValue([{ id: membroId }]) },
      },
      $transaction: jest.fn((cb: (t: typeof tx) => unknown) => cb(tx)),
    };
    const authorization = {
      assertCanManageGroup: jest.fn().mockResolvedValue(undefined),
    };
    const service = new GruposService(
      prisma as unknown as PrismaService,
      authorization as unknown as AuthorizationService,
    );

    await service.saveEncontro(
      tenantId,
      grupoId,
      {
        dataEncontro: '2026-12-02',
        status: StatusEncontroGrupo.REALIZADO,
        presencas: [{ membroId, status: StatusPresencaGrupo.PRESENTE }],
        visitantes: [
          {
            nome: 'Visitante Com Telefone Já Existente',
            whatsapp: '(11) 99999-8888',
            cadastrarComoVisitante: true,
          },
        ],
      },
      admin,
    );

    expect(tx.membro.create).not.toHaveBeenCalled();
    expect(tx.grupoEncontroPresenca.deleteMany).toHaveBeenCalledWith({
      where: { encontroId: 'enc-1' },
    });
    expect(tx.grupoEncontroPresenca.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({ membroId, isVisitor: false, status: StatusPresencaGrupo.PRESENTE }),
        expect.objectContaining({
          membroId: 'membro-existente-1',
          isVisitor: true,
          visitanteNome: 'Visitante Com Telefone Já Existente',
        }),
      ]),
    });
  });

  it('saveEncontro rejeita membroId de outro tenant antes da transacao', async () => {
    const prisma = {
      grupo: { findFirst: jest.fn().mockResolvedValue({ id: grupoId }) },
      client: {
        membro: { findMany: jest.fn().mockResolvedValue([]) },
      },
      $transaction: jest.fn(),
    };
    const authorization = {
      assertCanManageGroup: jest.fn().mockResolvedValue(undefined),
    };
    const service = new GruposService(
      prisma as unknown as PrismaService,
      authorization as unknown as AuthorizationService,
    );

    await expect(
      service.saveEncontro(
        tenantId,
        grupoId,
        {
          dataEncontro: '2026-12-02',
          presencas: [{ membroId: 'membro-outro-tenant', status: StatusPresencaGrupo.PRESENTE }],
        },
        admin,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('findMyGroups oculta anotacoesPastorais e presencas para BASIC participante (LGPD)', async () => {
    const prisma = {
      grupoMembro: {
        findMany: jest.fn().mockResolvedValue([
          {
            role: GrupoMembroRole.MEMBER,
            isHost: false,
            grupo: {
              id: grupoId,
              nome: 'Célula Esperança',
              status: StatusGrupo.ATIVO,
              membros: [],
            },
          },
        ]),
      },
    };
    const service = new GruposService(
      prisma as unknown as PrismaService,
      {} as AuthorizationService,
    );

    const res = await service.findMyGroups(tenantId, basicMember);
    expect(res).toHaveLength(1);
    const selectArg = prisma.grupoMembro.findMany.mock.calls[0][0].select.grupo.select;
    expect(selectArg.encontros).toBeUndefined();
    expect(selectArg.anotacoesPastorais).toBeUndefined();
  });

  it('findAllVisualizacao mascara endereco completo para nao participantes (LGPD)', async () => {
    const prisma = {
      grupoMembro: {
        findMany: jest.fn().mockResolvedValue([{ grupoId: 'grupo-meu' }]),
      },
      grupo: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'grupo-meu',
            nome: 'Meu Grupo',
            endereco: 'Rua A, 123',
            complemento: 'Apto 1',
            linkOnline: 'https://meet.test/1',
            membros: [],
          },
          {
            id: 'grupo-outro',
            nome: 'Outro Grupo',
            endereco: 'Rua B, 456',
            complemento: 'Casa',
            linkOnline: 'https://meet.test/2',
            membros: [],
          },
        ]),
      },
    };
    const authorization = {
      canManageTenant: jest.fn().mockReturnValue(false),
    };
    const service = new GruposService(
      prisma as unknown as PrismaService,
      authorization as unknown as AuthorizationService,
    );

    const result = await service.findAllVisualizacao(tenantId, basicMember);
    expect(result[0].endereco).toBe('Rua A, 123');
    expect(result[1].endereco).toBeNull();
    expect(result[1].complemento).toBeNull();
    expect(result[1].linkOnline).toBeNull();
  });

  it('listMembrosDisponiveis autoriza BASIC CO_LEADER do grupo e bloqueia BASIC comum sem vazar membros', async () => {
    const availableMembers = [
      { id: 'm-disponivel-1', nome: 'Carlos Souza', nomeExibicao: 'Carlos', status: StatusMembro.ATIVO },
    ];
    const prisma = {
      grupo: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce({ id: grupoId })
          .mockResolvedValueOnce({ id: grupoId })
          .mockResolvedValueOnce(null),
      },
      client: {
        membro: {
          findMany: jest.fn().mockResolvedValue(availableMembers),
        },
      },
    };
    const authorization = {
      assertCanManageGroup: jest
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new ForbiddenException('Acesso negado: você não lidera este grupo.')),
    };
    const service = new GruposService(
      prisma as unknown as PrismaService,
      authorization as unknown as AuthorizationService,
    );

    const coLeaderResult = await service.listMembrosDisponiveis(tenantId, grupoId, basicMember);
    expect(coLeaderResult).toEqual(availableMembers);
    expect(prisma.client.membro.findMany).toHaveBeenCalledWith({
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
    });

    await expect(
      service.listMembrosDisponiveis(tenantId, grupoId, basicMember),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.client.membro.findMany).toHaveBeenCalledTimes(1);

    await expect(
      service.listMembrosDisponiveis(tenantId, 'grupo-inexistente', basicMember),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(authorization.assertCanManageGroup).toHaveBeenCalledTimes(2);
  });

  it('getConsecutiveAbsenceAlerts retorna lista vazia quando allowedGroupIds for []', async () => {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([
        {
          grupoId,
          grupoNome: 'Célula Vida',
          membroId,
          membroNome: 'João',
          membroWhatsapp: null,
          faltasSeguidas: 3,
          ultimoEncontro: '2026-12-01',
        },
      ]),
    };
    const service = new GruposService(
      prisma as unknown as PrismaService,
      {} as AuthorizationService,
    );

    await expect(service.getConsecutiveAbsenceAlerts(tenantId, [])).resolves.toEqual([]);
  });

  it('getHealthSummary retorna KPIs completos para ADMIN e filtra por managedIds zerando membrosSemGrupo para BASIC líder', async () => {
    const { endDate: todayCivilUtc } = getRollingDaysBounds(30);
    const adminPrisma = {
      grupo: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'g-1',
            status: StatusGrupo.ATIVO,
            frequencia: 'SEMANAL',
            diaSemana: 3,
            horario: '20:00',
            encontros: [{ dataEncontro: todayCivilUtc }],
          },
          {
            id: 'g-2',
            status: StatusGrupo.ATIVO,
            frequencia: 'SOB_DEMANDA',
            diaSemana: null,
            horario: null,
            encontros: [],
          },
        ]),
      },
      grupoEncontro: {
        findMany: jest.fn().mockResolvedValue([
          {
            grupoId: 'g-1',
            dataEncontro: todayCivilUtc,
            status: StatusEncontroGrupo.REALIZADO,
            presencas: [
              { status: StatusPresencaGrupo.PRESENTE, isVisitor: false },
              { status: StatusPresencaGrupo.PRESENTE, isVisitor: false },
              { status: StatusPresencaGrupo.AUSENTE, isVisitor: false },
              { status: StatusPresencaGrupo.PRESENTE, isVisitor: true },
            ],
          },
        ]),
      },
      client: {
        membro: { count: jest.fn().mockResolvedValue(9) },
      },
      $queryRaw: jest.fn().mockResolvedValue([]),
    };
    const adminService = new GruposService(
      adminPrisma as unknown as PrismaService,
      {} as AuthorizationService,
    );

    const adminSummary = await adminService.getHealthSummary(tenantId, admin);
    expect(adminSummary).toEqual({
      gruposAtivos: 2,
      mediaPresencaSemana: 67,
      visitantesSemana: 1,
      relatoriosPendentes: 0,
      membrosSemGrupo: 9,
      alertasAusencia: [],
    });

    const basicPrisma = {
      grupo: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'g-led',
            status: StatusGrupo.ATIVO,
            frequencia: 'SEMANAL',
            diaSemana: 3,
            horario: '20:00',
            encontros: [],
          },
        ]),
      },
      grupoEncontro: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      client: {
        membro: { count: jest.fn() },
      },
      $queryRaw: jest.fn().mockResolvedValue([]),
    };
    const basicAuth = {
      getManagedGroupIds: jest.fn().mockResolvedValue(['g-led']),
    };
    const basicService = new GruposService(
      basicPrisma as unknown as PrismaService,
      basicAuth as unknown as AuthorizationService,
    );

    const basicSummary = await basicService.getHealthSummary(tenantId, basicMember);
    expect(basicPrisma.grupo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { in: ['g-led'] } }),
      }),
    );
    expect(basicPrisma.client.membro.count).not.toHaveBeenCalled();
    expect(basicSummary.gruposAtivos).toBe(1);
    expect(basicSummary.mediaPresencaSemana).toBeNull();
    expect(basicSummary.membrosSemGrupo).toBe(0);
  });

  it('preparePdfExportData bloqueia BASIC comum sem lideranca e gera resumo sem anotacoesPastorais nem endereco para lider', async () => {
    const authBlocked = {
      canManageTenant: jest.fn().mockReturnValue(false),
      getManagedGroupIds: jest.fn().mockResolvedValue([]),
    };
    const serviceBlocked = new GruposService(
      {} as PrismaService,
      authBlocked as unknown as AuthorizationService,
    );

    await expect(
      serviceBlocked.preparePdfExportData(tenantId, basicMember, {}),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const authLeader = {
      canManageTenant: jest.fn().mockReturnValue(false),
      getManagedGroupIds: jest.fn().mockResolvedValue([grupoId]),
    };
    const prismaLeader = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue({
          nome: 'Igreja Teste',
          logoUrl: null,
          groupTerminology: 'CELULAS',
        }),
      },
      grupo: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: grupoId,
            nome: 'Célula Jovem',
            status: StatusGrupo.ATIVO,
            perfis: ['JOVENS'],
            frequencia: 'SEMANAL',
            diaSemana: 3,
            horario: '20:00',
            bairro: 'Centro',
            cidade: 'São Paulo',
            endereco: 'Rua Secreta, 123',
            membros: [
              {
                membroId,
                role: GrupoMembroRole.LEADER,
                membro: { id: membroId, nome: 'Messias', nomeExibicao: null },
              },
            ],
            encontros: [],
          },
        ]),
      },
      grupoEncontro: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      client: { membro: { count: jest.fn() } },
      $queryRaw: jest.fn().mockResolvedValue([]),
    };

    const serviceLeader = new GruposService(
      prismaLeader as unknown as PrismaService,
      authLeader as unknown as AuthorizationService,
    );
    const doc = await serviceLeader.preparePdfExportData(tenantId, basicMember, {});

    expect(doc.isAdminOrStaff).toBe(false);
    expect(doc.groupTerminology).toBe('CELULAS');
    expect(doc.summary.membrosSemGrupo).toBe(0);
    expect(doc.groups).toHaveLength(1);
    expect(JSON.stringify(doc)).not.toContain('Rua Secreta');
  });
});
