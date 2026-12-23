import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  EventoTipo,
  Prisma,
  Role,
  StatusEscala,
  StatusEvento,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { JwtPayload } from '../../common/types/jwt-payload.interface';
import { NotificationsService } from '../notifications/notifications.service';
import { ModoCriacaoEscala } from './dto/create-escala.dto';
import { EscalasService } from './escalas.service';
import { EscalaDocumentRendererService } from './export/escala-document-renderer.service';

describe('EscalasService - criação baseada em eventos', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const ministerioId = '22222222-2222-4222-8222-222222222222';
  const eventIdA = '33333333-3333-4333-8333-333333333333';
  const eventIdB = '44444444-4444-4444-8444-444444444444';
  const admin: JwtPayload = {
    sub: '55555555-5555-4555-8555-555555555555',
    email: 'admin@igreja.com',
    role: Role.ADMIN,
    tenantId,
  };

  const createContext = () => {
    let rootEventFindManyArgs: Prisma.EventoFindManyArgs | undefined;
    let txEventFindManyArgs: Prisma.EventoFindManyArgs | undefined;
    let escalaCreateArgs: Prisma.EscalaCreateArgs | undefined;
    let existingSchedule: { id: string } | null = null;
    let eligibleEvents: Array<{
      id: string;
      titulo: string;
      tipo: EventoTipo;
      dataInicio: Date;
      dataFim: Date | null;
      local: string | null;
      status: StatusEvento;
    }> = [];

    const tx = {
      escala: {
        findUnique: jest.fn(() => Promise.resolve(existingSchedule)),
        create: jest.fn((args: Prisma.EscalaCreateArgs) => {
          escalaCreateArgs = args;
          return Promise.resolve({
            id: '66666666-6666-4666-8666-666666666666',
            tenantId,
            ministerioId,
            mes: 7,
            ano: 2026,
            status: StatusEscala.RASCUNHO,
            observacoes: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }),
      },
      evento: {
        findMany: jest.fn((args: Prisma.EventoFindManyArgs) => {
          txEventFindManyArgs = args;
          return Promise.resolve(eligibleEvents);
        }),
      },
    };

    const prisma = {
      ministerio: {
        findFirst: jest.fn().mockResolvedValue({ id: ministerioId }),
      },
      ministerioMembro: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      evento: {
        findMany: jest.fn((args: Prisma.EventoFindManyArgs) => {
          rootEventFindManyArgs = args;
          return Promise.resolve(eligibleEvents);
        }),
      },
      $transaction: jest.fn(
        (operation: (client: typeof tx) => Promise<unknown>) => operation(tx),
      ),
    };
    const notifications = { sendToUsers: jest.fn() };
    const service = new EscalasService(
      prisma as unknown as PrismaService,
      notifications as unknown as NotificationsService,
      { render: jest.fn() } as unknown as EscalaDocumentRendererService,
    );

    return {
      service,
      prisma,
      tx,
      setExistingSchedule: (value: { id: string } | null) => {
        existingSchedule = value;
      },
      setEligibleEvents: (value: typeof eligibleEvents) => {
        eligibleEvents = value;
      },
      getRootEventFindManyArgs: () => rootEventFindManyArgs,
      getTxEventFindManyArgs: () => txEventFindManyArgs,
      getEscalaCreateArgs: () => escalaCreateArgs,
    };
  };

  const eligibleEvent = (id: string, titulo: string, dataInicio: string) => ({
    id,
    titulo,
    tipo: EventoTipo.GERAL,
    dataInicio: new Date(dataInicio),
    dataFim: null,
    local: 'Templo',
    status: StatusEvento.AGENDADO,
  });

  const createMaintenanceContext = (status = StatusEscala.RASCUNHO) => {
    const escala = {
      id: '66666666-6666-4666-8666-666666666666',
      tenantId,
      ministerioId,
      mes: 7,
      ano: 2026,
      status,
      dias: [],
      ministerio: { id: ministerioId, nome: 'Louvor', funcoes: [] },
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const prisma = {
      escala: { findFirst: jest.fn().mockResolvedValue(escala) },
      escalaDia: {
        findFirst: jest.fn().mockResolvedValue({ ordem: 2 } as any),
        create: jest.fn().mockResolvedValue({ id: 'dia-novo' }),
        update: jest.fn().mockResolvedValue({ id: 'dia-1' }),
      },
      evento: {
        findFirst: jest.fn().mockResolvedValue({
          id: eventIdA,
          titulo: 'Culto especial',
          dataInicio: new Date('2026-07-12T15:00:00.000Z'),
        }),
      },
      ministerioMembro: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const service = new EscalasService(
      prisma as unknown as PrismaService,
      { sendToUsers: jest.fn() } as unknown as NotificationsService,
      { render: jest.fn() } as unknown as EscalaDocumentRendererService,
    );

    return { service, prisma, escala };
  };

  const createAssignmentContext = (podeSerEscalado: boolean, funcaoIds: string[] = []) => {
    const escalaDiaId = '99999999-9999-4999-8999-999999999999';
    const membroId = '77777777-7777-4777-8777-777777777777';
    const funcaoId = '88888888-8888-4888-8888-888888888888';
    const prisma = {
      escalaDia: { findUnique: jest.fn().mockResolvedValue({
        id: escalaDiaId, data: new Date('2026-07-12T12:00:00.000Z'),
        escala: { id: '66666666-6666-4666-8666-666666666666', tenantId, ministerioId, ministerio: { id: ministerioId, nome: 'Louvor' }, status: StatusEscala.RASCUNHO },
      }) },
      ministerioFuncao: { findFirst: jest.fn().mockResolvedValue({ id: funcaoId }) },
      ministerioMembro: { findUnique: jest.fn().mockResolvedValue({
        ministerioId, membroId, podeSerEscalado,
        membro: { tenantId, status: 'ATIVO', deletedAt: null },
        funcoesDisponiveis: funcaoIds.map((id) => ({ funcaoId: id })),
      }) },
      escalaItem: { findMany: jest.fn().mockResolvedValue([]), upsert: jest.fn().mockResolvedValue({ id: 'item-1' }) },
      segmentoCulto: { findMany: jest.fn().mockResolvedValue([]) },
      compatibilidadeFuncao: { findMany: jest.fn().mockResolvedValue([]) },
      auditLog: { create: jest.fn().mockResolvedValue({ id: 'audit-1' }) },
    };
    const service = new EscalasService(
      prisma as unknown as PrismaService,
      { sendToUsers: jest.fn() } as unknown as NotificationsService,
      { render: jest.fn() } as unknown as EscalaDocumentRendererService,
    );
    return { service, prisma, escalaDiaId, membroId, funcaoId };
  };

  it('lista somente candidatos com tenant, período, ministério e requerEscala', async () => {
    const { service, setEligibleEvents, getRootEventFindManyArgs } =
      createContext();
    setEligibleEvents([
      eligibleEvent(eventIdA, 'Culto', '2026-07-12T12:00:00.000Z'),
    ]);

    const result = await service.findEventosElegiveis(
      tenantId,
      { ministerioId, mes: 7, ano: 2026 },
      admin,
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: eventIdA, ministerioId });
    expect(getRootEventFindManyArgs()?.where).toMatchObject({
      tenantId,
      status: StatusEvento.AGENDADO,
      ministerios: {
        some: { ministerioId, requerEscala: true },
      },
      escalasDias: {
        none: { escala: { ministerioId, mes: 7, ano: 2026 } },
      },
    });
  });

  it('impede BASIC sem liderança de consultar candidatos', async () => {
    const { service } = createContext();
    const basic: JwtPayload = {
      ...admin,
      role: Role.BASIC,
      memberId: '77777777-7777-4777-8777-777777777777',
    };

    await expect(
      service.findEventosElegiveis(
        tenantId,
        { ministerioId, mes: 7, ano: 2026 },
        basic,
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('mantém compatibilidade da criação por dias da semana', async () => {
    const { service, getEscalaCreateArgs } = createContext();

    await service.create(
      tenantId,
      { ministerioId, mes: 7, ano: 2026, diasSemana: [0] },
      admin,
    );

    const data = getEscalaCreateArgs()?.data;
    expect(data).toMatchObject({
      tenantId,
      ministerioId,
      mes: 7,
      ano: 2026,
      status: StatusEscala.RASCUNHO,
    });
    const days = data?.dias && 'create' in data.dias ? data.dias.create : [];
    expect(days).toHaveLength(4);
  });

  it('cria escala vazia quando nenhum modo é informado', async () => {
    const { service, getEscalaCreateArgs } = createContext();

    await service.create(tenantId, { ministerioId, mes: 7, ano: 2026 }, admin);

    expect(getEscalaCreateArgs()?.data.dias).toBeUndefined();
  });

  it('nao cria escala para ministerio que nao utiliza escalas', async () => {
    const { service, prisma, tx } = createContext();
    prisma.ministerio.findFirst.mockResolvedValue(null);
    await expect(service.create(tenantId, { ministerioId, mes: 7, ano: 2026 }, admin)).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.escala.create).not.toHaveBeenCalled();
  });

  it('cria dias vinculados com data, título e ordem dos eventos', async () => {
    const {
      service,
      setEligibleEvents,
      getTxEventFindManyArgs,
      getEscalaCreateArgs,
    } = createContext();
    setEligibleEvents([
      eligibleEvent(eventIdA, 'Culto da manhã', '2026-07-12T12:00:00.000Z'),
      eligibleEvent(eventIdB, 'Culto da noite', '2026-07-12T22:00:00.000Z'),
    ]);

    await service.create(
      tenantId,
      {
        ministerioId,
        mes: 7,
        ano: 2026,
        modoCriacao: ModoCriacaoEscala.EVENTOS,
        eventoIds: [eventIdA, eventIdB],
      },
      admin,
    );

    expect(getTxEventFindManyArgs()?.where).toMatchObject({
      tenantId,
      id: { in: [eventIdA, eventIdB] },
      status: StatusEvento.AGENDADO,
      ministerios: { some: { ministerioId, requerEscala: true } },
    });
    expect(getEscalaCreateArgs()?.data.dias).toMatchObject({
      create: [
        {
          evento: { connect: { id: eventIdA } },
          data: new Date('2026-07-12T12:00:00.000Z'),
          titulo: 'Culto da manhã',
          ordem: 0,
        },
        {
          evento: { connect: { id: eventIdB } },
          data: new Date('2026-07-12T22:00:00.000Z'),
          titulo: 'Culto da noite',
          ordem: 1,
        },
      ],
    });
  });

  it('não cria escala quando algum evento não é elegível', async () => {
    const { service, tx, setEligibleEvents } = createContext();
    setEligibleEvents([
      eligibleEvent(eventIdA, 'Culto', '2026-07-12T12:00:00.000Z'),
    ]);

    await expect(
      service.create(
        tenantId,
        {
          ministerioId,
          mes: 7,
          ano: 2026,
          modoCriacao: ModoCriacaoEscala.EVENTOS,
          eventoIds: [eventIdA, eventIdB],
        },
        admin,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.escala.create).not.toHaveBeenCalled();
  });

  it('não cria outra escala para o mesmo ministério, mês e ano', async () => {
    const { service, tx, setExistingSchedule } = createContext();
    setExistingSchedule({ id: '88888888-8888-4888-8888-888888888888' });

    await expect(
      service.create(tenantId, { ministerioId, mes: 7, ano: 2026 }, admin),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.escala.create).not.toHaveBeenCalled();
  });

  it('adiciona dia vinculado usando data e titulo do evento', async () => {
    const { service, prisma } = createMaintenanceContext();

    await service.addDia(
      tenantId,
      '66666666-6666-4666-8666-666666666666',
      { eventoId: eventIdA },
      admin,
    );

    expect(prisma.escalaDia.create).toHaveBeenCalledWith({
      data: {
        escalaId: '66666666-6666-4666-8666-666666666666',
        data: new Date('2026-07-12T15:00:00.000Z'),
        titulo: 'Culto especial',
        eventoId: eventIdA,
        ordem: 3,
      },
    });
  });

  it('retorna os dados operacionais do evento no detalhe da escala', async () => {
    const { service, prisma } = createMaintenanceContext();

    await service.findOne(
      tenantId,
      '66666666-6666-4666-8666-666666666666',
      admin,
    );

    expect(prisma.escala.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          dias: expect.objectContaining({
            include: expect.objectContaining({
              evento: {
                select: {
                  id: true,
                  titulo: true,
                  dataInicio: true,
                  dataFim: true,
                  local: true,
                  status: true,
                  tipo: true,
                },
              },
            }),
          }),
        }),
      }),
    );
  });

  it('remove somente o vinculo e preserva o snapshot do dia', async () => {
    const { service, prisma, escala } = createMaintenanceContext();
    prisma.escalaDia.findFirst.mockResolvedValue({
      id: 'dia-1',
      eventoId: eventIdA,
      titulo: 'Snapshot',
      data: new Date('2026-07-12T15:00:00.000Z'),
      escala,
    });

    await service.updateDiaEvento(tenantId, 'dia-1', { eventoId: null }, admin);

    expect(prisma.escalaDia.update).toHaveBeenCalledWith({
      where: { id: 'dia-1' },
      data: { eventoId: null },
    });
  });

  it('bloqueia vinculo com evento de outra data', async () => {
    const { service, prisma, escala } = createMaintenanceContext();
    prisma.escalaDia.findFirst.mockResolvedValue({
      id: 'dia-1',
      eventoId: null,
      titulo: 'Segunda-feira',
      data: new Date('2026-07-13T03:00:00.000Z'),
      escala,
    });

    await expect(
      service.updateDiaEvento(tenantId, 'dia-1', { eventoId: eventIdA }, admin),
    ).rejects.toThrow(
      'O evento selecionado deve ocorrer na mesma data do dia da escala.',
    );
    expect(prisma.escalaDia.update).not.toHaveBeenCalled();
  });

  it('permite vinculo com evento da mesma data operacional', async () => {
    const { service, prisma, escala } = createMaintenanceContext();
    prisma.escalaDia.findFirst.mockResolvedValue({
      id: 'dia-1',
      eventoId: null,
      titulo: 'Domingo',
      data: new Date('2026-07-12T03:00:00.000Z'),
      escala,
    });

    await service.updateDiaEvento(
      tenantId,
      'dia-1',
      { eventoId: eventIdA },
      admin,
    );

    expect(prisma.escalaDia.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'dia-1' },
        data: expect.objectContaining({ eventoId: eventIdA }),
      }),
    );
  });

  it('bloqueia alteracao do vinculo em escala encerrada', async () => {
    const { service, prisma, escala } = createMaintenanceContext(
      StatusEscala.ENCERRADA as any,
    );
    prisma.escalaDia.findFirst.mockResolvedValue({
      id: 'dia-1',
      escala,
    });

    await expect(
      service.updateDiaEvento(tenantId, 'dia-1', { eventoId: null }, admin),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.escalaDia.update).not.toHaveBeenCalled();
  });

  it('bloqueia membro marcado como nao elegivel para escalas', async () => {
    const { service, prisma, escalaDiaId, membroId, funcaoId } = createAssignmentContext(false);
    await expect(service.addMembro(tenantId, escalaDiaId, { escalaDiaId, membroId, ministerioFuncaoId: funcaoId }, admin)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.escalaItem.upsert).not.toHaveBeenCalled();
  });

  it('nao aceita dia de escala pertencente a outro tenant', async () => {
    const { service, prisma, escalaDiaId, membroId, funcaoId } = createAssignmentContext(true);
    prisma.escalaDia.findUnique.mockResolvedValue({
      id: escalaDiaId, data: new Date('2026-07-12T12:00:00.000Z'),
      escala: { id: '66666666-6666-4666-8666-666666666666', tenantId: 'outro-tenant', ministerioId, status: StatusEscala.RASCUNHO },
    });
    await expect(service.addMembro(tenantId, escalaDiaId, { escalaDiaId, membroId, ministerioFuncaoId: funcaoId }, admin)).rejects.toMatchObject({ status: 404 });
    expect(prisma.escalaItem.upsert).not.toHaveBeenCalled();
  });

  it('mantem lista de funcoes vazia como permissao para todas as funcoes', async () => {
    const { service, prisma, escalaDiaId, membroId, funcaoId } = createAssignmentContext(true);
    await service.addMembro(tenantId, escalaDiaId, { escalaDiaId, membroId, ministerioFuncaoId: funcaoId }, admin);
    expect(prisma.escalaItem.upsert).toHaveBeenCalled();
  });

  it('bloqueia funcao fora da lista configurada para o membro', async () => {
    const { service, prisma, escalaDiaId, membroId, funcaoId } = createAssignmentContext(true, ['outra-funcao']);
    await expect(service.addMembro(tenantId, escalaDiaId, { escalaDiaId, membroId, ministerioFuncaoId: funcaoId }, admin)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.escalaItem.upsert).not.toHaveBeenCalled();
  });

  it('lanca ConflictException 409 com requerConfirmacao: false quando ha bloqueio', async () => {
    const { service, prisma, escalaDiaId, membroId, funcaoId } = createAssignmentContext(true);
    prisma.ministerioFuncao.findFirst.mockResolvedValue({
      id: funcaoId,
      nome: 'Bateria',
      localAtuacao: 'Palco',
      segmentos: [{ segmento: { id: 'seg-1', nome: 'Louvor', ordem: 1 } }],
    });
    prisma.escalaItem.findMany.mockResolvedValue([
      {
        id: 'item-existente-1',
        membroId,
        funcao: {
          id: 'funcao-baixo',
          nome: 'Baixo',
          localAtuacao: 'Palco',
          ministerio: { nome: 'Louvor' },
          segmentos: [{ segmento: { id: 'seg-1', nome: 'Louvor', ordem: 1 } }],
        },
        escalaDia: {
          id: escalaDiaId,
          data: new Date('2026-07-12T12:00:00.000Z'),
          evento: null,
          escala: { ministerio: { nome: 'Louvor' } },
        },
      },
    ]);
    prisma.segmentoCulto.findMany.mockResolvedValue([
      { id: 'seg-1', nome: 'Louvor', ordem: 1 },
    ]);
    prisma.compatibilidadeFuncao.findMany.mockResolvedValue([]);

    await expect(
      service.addMembro(
        tenantId,
        escalaDiaId,
        { escalaDiaId, membroId, ministerioFuncaoId: funcaoId },
        admin,
      ),
    ).rejects.toMatchObject({
      status: 409,
      response: expect.objectContaining({
        requerConfirmacao: false,
        error: 'Conflict',
      }),
    });
    expect(prisma.escalaItem.upsert).not.toHaveBeenCalled();
  });

  it('lanca ConflictException 409 com requerConfirmacao: true quando ha aviso e nao foi confirmado', async () => {
    const { service, prisma, escalaDiaId, membroId, funcaoId } = createAssignmentContext(true);
    prisma.ministerioFuncao.findFirst.mockResolvedValue({
      id: funcaoId,
      nome: 'Vocal Apoio',
      localAtuacao: 'Palco',
      segmentos: [{ segmento: { id: 'seg-1', nome: 'Louvor', ordem: 1 } }],
    });
    prisma.escalaItem.findMany.mockResolvedValue([
      {
        id: 'item-existente-1',
        membroId,
        funcao: {
          id: 'funcao-ministro',
          nome: 'Ministro de Louvor',
          localAtuacao: 'Palco',
          ministerio: { nome: 'Louvor' },
          segmentos: [{ segmento: { id: 'seg-1', nome: 'Louvor', ordem: 1 } }],
        },
        escalaDia: {
          id: escalaDiaId,
          data: new Date('2026-07-12T12:00:00.000Z'),
          evento: null,
          escala: { ministerio: { nome: 'Louvor' } },
        },
      },
    ]);
    prisma.segmentoCulto.findMany.mockResolvedValue([
      { id: 'seg-1', nome: 'Louvor', ordem: 1 },
    ]);
    prisma.compatibilidadeFuncao.findMany.mockResolvedValue([
      {
        funcaoAId: funcaoId,
        funcaoBId: 'funcao-ministro',
        regra: 'AVISAR',
        observacao: 'Cuidado com carga vocal',
      },
    ]);

    await expect(
      service.addMembro(
        tenantId,
        escalaDiaId,
        { escalaDiaId, membroId, ministerioFuncaoId: funcaoId, confirmarAvisos: false },
        admin,
      ),
    ).rejects.toMatchObject({
      status: 409,
      response: expect.objectContaining({
        requerConfirmacao: true,
        error: 'Conflict',
      }),
    });
    expect(prisma.escalaItem.upsert).not.toHaveBeenCalled();
  });

  it('permite e grava auditoria quando ha aviso e confirmarAvisos e true', async () => {
    const { service, prisma, escalaDiaId, membroId, funcaoId } = createAssignmentContext(true);
    prisma.ministerioFuncao.findFirst.mockResolvedValue({
      id: funcaoId,
      nome: 'Vocal Apoio',
      localAtuacao: 'Palco',
      segmentos: [{ segmento: { id: 'seg-1', nome: 'Louvor', ordem: 1 } }],
    });
    prisma.escalaItem.findMany.mockResolvedValue([
      {
        id: 'item-existente-1',
        membroId,
        funcao: {
          id: 'funcao-ministro',
          nome: 'Ministro de Louvor',
          localAtuacao: 'Palco',
          ministerio: { nome: 'Louvor' },
          segmentos: [{ segmento: { id: 'seg-1', nome: 'Louvor', ordem: 1 } }],
        },
        escalaDia: {
          id: escalaDiaId,
          data: new Date('2026-07-12T12:00:00.000Z'),
          evento: null,
          escala: { ministerio: { nome: 'Louvor' } },
        },
      },
    ]);
    prisma.segmentoCulto.findMany.mockResolvedValue([
      { id: 'seg-1', nome: 'Louvor', ordem: 1 },
    ]);
    prisma.compatibilidadeFuncao.findMany.mockResolvedValue([
      {
        funcaoAId: funcaoId,
        funcaoBId: 'funcao-ministro',
        regra: 'AVISAR',
        observacao: 'Cuidado com carga vocal',
      },
    ]);

    const result = await service.addMembro(
      tenantId,
      escalaDiaId,
      { escalaDiaId, membroId, ministerioFuncaoId: funcaoId, confirmarAvisos: true },
      admin,
    );

    expect(result).toBeDefined();
    expect(prisma.escalaItem.upsert).toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId,
          entidade: 'escalas',
          payloadAfter: expect.objectContaining({
            tipo: 'CONFIRMACAO_AVISOS_CONFLITO',
          }),
        }),
      }),
    );
  });

  it('permite sem avisos quando regra na matriz for PERMITIR', async () => {
    const { service, prisma, escalaDiaId, membroId, funcaoId } = createAssignmentContext(true);
    prisma.ministerioFuncao.findFirst.mockResolvedValue({
      id: funcaoId,
      nome: 'Violão',
      localAtuacao: 'Palco',
      segmentos: [{ segmento: { id: 'seg-1', nome: 'Louvor', ordem: 1 } }],
    });
    prisma.escalaItem.findMany.mockResolvedValue([
      {
        id: 'item-existente-1',
        membroId,
        funcao: {
          id: 'funcao-ministro',
          nome: 'Ministro de Louvor',
          localAtuacao: 'Palco',
          ministerio: { nome: 'Louvor' },
          segmentos: [{ segmento: { id: 'seg-1', nome: 'Louvor', ordem: 1 } }],
        },
        escalaDia: {
          id: escalaDiaId,
          data: new Date('2026-07-12T12:00:00.000Z'),
          evento: null,
          escala: { ministerio: { nome: 'Louvor' } },
        },
      },
    ]);
    prisma.segmentoCulto.findMany.mockResolvedValue([
      { id: 'seg-1', nome: 'Louvor', ordem: 1 },
    ]);
    prisma.compatibilidadeFuncao.findMany.mockResolvedValue([
      {
        funcaoAId: funcaoId,
        funcaoBId: 'funcao-ministro',
        regra: 'PERMITIR',
      },
    ]);

    const result = await service.addMembro(
      tenantId,
      escalaDiaId,
      { escalaDiaId, membroId, ministerioFuncaoId: funcaoId },
      admin,
    );

    expect(result).toBeDefined();
    expect(prisma.escalaItem.upsert).toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('bloqueia BASIC sem lideranca com 403 mesmo quando escala estiver ENCERRADA', async () => {
    const { service, prisma, escalaDiaId, membroId, funcaoId } = createAssignmentContext(true);
    prisma.escalaDia.findUnique.mockResolvedValue({
      id: escalaDiaId,
      data: new Date('2026-04-12T03:00:00.000Z'),
      evento: null,
      escala: {
        id: 'escala-1',
        tenantId,
        ministerioId: 'min-1',
        status: StatusEscala.ENCERRADA,
        ministerio: { id: 'min-1', nome: 'Louvor' },
      },
    });
    (prisma.ministerioMembro as any).findFirst = jest.fn().mockResolvedValue(null);

    const basicSemAcesso: JwtPayload = {
      sub: 'user-basic-1',
      email: 'basic@igreja.com',
      role: Role.BASIC,
      tenantId,
      memberId: 'membro-sem-acesso',
    };

    await expect(
      service.addMembro(
        tenantId,
        escalaDiaId,
        { escalaDiaId, membroId, ministerioFuncaoId: funcaoId },
        basicSemAcesso,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('EscalasService - visualizacao scope', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const ministerioId = '22222222-2222-4222-8222-222222222222';
  const basicUser: JwtPayload = {
    sub: '55555555-5555-4555-8555-555555555555',
    email: 'membro@igreja.com',
    role: Role.BASIC,
    tenantId,
    memberId: '77777777-7777-4777-8777-777777777777',
  };

  function createService(liderados: Array<{ ministerioId: string }>) {
    const prisma = {
      ministerioMembro: {
        findMany: jest.fn().mockResolvedValue(liderados),
      },
      escala: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    const service = new EscalasService(
      prisma as unknown as PrismaService,
      { sendToUsers: jest.fn() } as unknown as NotificationsService,
      { render: jest.fn() } as unknown as EscalaDocumentRendererService,
    );
    return { service, prisma };
  }

  it('restringe BASIC aos ministerios em que participa', async () => {
    const { service, prisma } = createService([{ ministerioId }]);

    await service.findVisualizacao(tenantId, {}, basicUser);

    expect(prisma.ministerioMembro.findMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        membroId: basicUser.memberId,
        ministerio: {
          ativo: true,
          escalas: { some: {} },
        },
      }),
      select: { ministerioId: true },
    });
    expect(prisma.escala.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          tenantId,
          ministerioId: { in: [ministerioId] },
        },
      }),
    );
  });

  it('nao consulta escalas quando BASIC nao participa de nenhum ministerio com escalas', async () => {
    const { service, prisma } = createService([]);

    await expect(
      service.findVisualizacao(tenantId, {}, basicUser),
    ).resolves.toEqual([]);
    expect(prisma.escala.findMany).not.toHaveBeenCalled();
  });

  describe('Notificações de Escalas via NotificationDispatchService', () => {
    it('enfileira notificação de escala publicada via NotificationDispatchService com chave determinística', async () => {
      const escalaId = 'escala-pub-1';
      const notificationDispatch = {
        createNotification: jest.fn().mockResolvedValue({ id: 'notif-1' }),
      };

      const prisma = {
        escala: {
          findFirst: jest.fn().mockResolvedValue({
            id: escalaId,
            tenantId,
            ministerioId,
            ministerio: { nome: 'Louvor' },
            dias: [
              {
                itens: [
                  {
                    membro: {
                      user: { id: 'user-alocado-1', ativo: true },
                    },
                    funcao: { nome: 'Vocal' },
                  },
                ],
              },
            ],
          }),
        },
      };

      const service = new EscalasService(
        prisma as any,
        { sendToUsers: jest.fn() } as any,
        { render: jest.fn() } as any,
        notificationDispatch as any,
      );

      // Invocamos notifyEscalaPublished via método privado para validação
      await (service as any).notifyEscalaPublished(tenantId, escalaId);

      expect(notificationDispatch.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId,
          origem: 'SYSTEM_AUTOMATION',
          titulo: 'Você foi escalado',
          idempotencyKey: `tenant:${tenantId}:escala:${escalaId}:published:user-alocado-1`,
          userIds: ['user-alocado-1'],
        }),
      );
    });

    it('enfileira resposta de confirmação para a liderança via NotificationDispatchService', async () => {
      const notificationDispatch = {
        createNotification: jest.fn().mockResolvedValue({ id: 'notif-lead' }),
      };

      const prisma = {
        ministerioMembro: {
          findMany: jest.fn().mockResolvedValue([
            {
              membro: {
                user: { id: 'leader-user-1' },
              },
            },
          ]),
        },
      };

      const service = new EscalasService(
        prisma as any,
        { sendToUsers: jest.fn() } as any,
        { render: jest.fn() } as any,
        notificationDispatch as any,
      );

      const item = {
        id: 'item-conf-1',
        membro: { nome: 'Lucas Teclado' },
        funcao: { nome: 'Tecladista' },
        escalaDia: {
          escala: {
            ministerioId,
            ministerio: { nome: 'Louvor' },
          },
        },
      };

      await (service as any).notifyLeadershipAboutConfirmationResponse(
        tenantId,
        item,
        'CONFIRMADO',
        'membro-actor-id',
      );

      expect(notificationDispatch.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId,
          origem: 'SYSTEM_AUTOMATION',
          titulo: 'Lucas Teclado confirmou presença',
          userIds: ['leader-user-1'],
        }),
      );
    });
  });

  describe('IMP-026: reversao e reconfirmacao de recusa', () => {
    const basicUser = {
      sub: 'user-basic-1',
      tenantId,
      role: 'BASIC' as any,
      memberId: 'membro-1',
    };
    const adminUser = {
      sub: 'user-admin-1',
      tenantId,
      role: 'ADMIN' as any,
      memberId: 'membro-admin-1',
    };

    function setupItemMocks() {
      const ctx = createService();
      ctx.prisma.escalaItem = {
        findUnique: jest.fn(),
        update: jest.fn(),
      };
      ctx.prisma.ministerioMembro = {
        findMany: jest.fn().mockResolvedValue([]),
      };
      ctx.prisma.auditLog = {
        create: jest.fn(),
      };
      return ctx;
    }

    it('permite voluntario reconfirmar (RECUSADO -> CONFIRMADO) quando a data ainda nao passou', async () => {
      const { service, prisma } = setupItemMocks();
      const futureDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
      prisma.escalaItem.findUnique.mockResolvedValue({
        id: 'item-1',
        membroId: 'membro-1',
        statusConfirmacao: 'RECUSADO',
        observacoes: null,
        escalaDia: {
          data: futureDate,
          escala: {
            tenantId,
            status: 'PUBLICADA',
            ministerioId: 'min-1',
            ministerio: { nome: 'Louvor' },
          },
        },
        membro: { id: 'membro-1', nome: 'João', nomeExibicao: null },
        funcao: { nome: 'Vocal' },
      });
      prisma.escalaItem.update.mockResolvedValue({
        id: 'item-1',
        statusConfirmacao: 'CONFIRMADO',
      });

      const result = await service.confirmar(
        tenantId,
        'item-1',
        { statusConfirmacao: 'CONFIRMADO' as any },
        basicUser,
      );

      expect(result.statusConfirmacao).toBe('CONFIRMADO');
      expect(prisma.escalaItem.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'item-1' },
          data: expect.objectContaining({ statusConfirmacao: 'CONFIRMADO' }),
        }),
      );
    });

    it('bloqueia voluntario de reconfirmar quando a data da escala ja passou', async () => {
      const { service, prisma } = setupItemMocks();
      const pastDate = new Date('2020-01-01T00:00:00.000Z');
      prisma.escalaItem.findUnique.mockResolvedValue({
        id: 'item-1',
        membroId: 'membro-1',
        statusConfirmacao: 'RECUSADO',
        observacoes: null,
        escalaDia: {
          data: pastDate,
          escala: {
            tenantId,
            status: 'PUBLICADA',
            ministerioId: 'min-1',
            ministerio: { nome: 'Louvor' },
          },
        },
        membro: { id: 'membro-1', nome: 'João', nomeExibicao: null },
        funcao: { nome: 'Vocal' },
      });

      await expect(
        service.confirmar(
          tenantId,
          'item-1',
          { statusConfirmacao: 'CONFIRMADO' as any },
          basicUser,
        ),
      ).rejects.toThrow('Não é possível reconfirmar uma escala cuja data já passou.');
    });

    it('bloqueia voluntario de definir status PENDENTE via autoatendimento', async () => {
      const { service, prisma } = setupItemMocks();
      prisma.escalaItem.findUnique.mockResolvedValue({
        id: 'item-1',
        membroId: 'membro-1',
        statusConfirmacao: 'RECUSADO',
        observacoes: null,
        escalaDia: {
          data: new Date(Date.now() + 86400000),
          escala: {
            tenantId,
            status: 'PUBLICADA',
            ministerioId: 'min-1',
            ministerio: { nome: 'Louvor' },
          },
        },
        membro: { id: 'membro-1', nome: 'João', nomeExibicao: null },
        funcao: { nome: 'Vocal' },
      });

      await expect(
        service.confirmar(
          tenantId,
          'item-1',
          { statusConfirmacao: 'PENDENTE' as any },
          basicUser,
        ),
      ).rejects.toThrow('Status de confirmação inválido para autoatendimento.');
    });

    it('permite lider/admin reverter recusa para PENDENTE ou CONFIRMADO e grava auditoria', async () => {
      const { service, prisma } = setupItemMocks();
      prisma.escalaItem.findUnique.mockResolvedValue({
        id: 'item-1',
        statusConfirmacao: 'RECUSADO',
        observacoes: 'obs antiga',
        escalaDia: {
          escala: {
            tenantId,
            ministerioId: 'min-1',
          },
        },
      });
      prisma.escalaItem.update.mockResolvedValue({
        id: 'item-1',
        statusConfirmacao: 'PENDENTE',
      });

      const result = await service.updateItemStatus(
        tenantId,
        'item-1',
        { statusConfirmacao: 'PENDENTE' as any },
        adminUser,
      );

      expect(result.statusConfirmacao).toBe('PENDENTE');
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId,
            entidade: 'escalas',
            entidadeId: 'item-1',
            payloadAfter: {
              tipo: 'REVERSAO_STATUS_CONFIRMACAO',
              statusAnterior: 'RECUSADO',
              statusNovo: 'PENDENTE',
            },
          }),
        }),
      );
    });
  });

  describe('IMP-037: notifyLeadersForScheduledExportJob', () => {
    it('cria notificação In-App + Push para líderes e vice-líderes com link /escalas/visualizacao?documentoId=...', async () => {
      prisma.client.ministerio.findFirst.mockResolvedValue({ nome: 'Louvor' });
      prisma.client.ministerioMembro.findMany.mockResolvedValue([
        { membro: { user: { id: 'leader-1' } } },
        { membro: { user: { id: 'co-leader-2' } } },
      ]);
      prisma.client.documentJob = {
        update: jest.fn().mockResolvedValue({}),
      };

      const result = await service.notifyLeadersForScheduledExportJob({
        id: 'job-123',
        tenantId,
        parametros: {
          autoExport: true,
          notificadoEm: null,
          ministerioId: 'min-1',
          mes: 12,
          ano: 2026,
        },
      });

      expect(result).toBe(true);
      expect(notificationDispatch.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId,
          origem: 'SYSTEM_AUTOMATION',
          urlDestino: '/escalas/visualizacao?documentoId=job-123',
          tipoPublico: 'SPECIFIC_USERS',
          userIds: ['leader-1', 'co-leader-2'],
          ministerioId: 'min-1',
        }),
      );
    });
  });
});
