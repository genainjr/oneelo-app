import { BadRequestException, ForbiddenException, ValidationPipe } from '@nestjs/common';
import { EventoTipo, Prisma, Role } from '@prisma/client';
import { AuthorizationService } from '../../common/authorization/authorization.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { JwtPayload } from '../../common/types/jwt-payload.interface';
import { CreateEventosEmLoteDto } from './dto/create-eventos-em-lote.dto';
import { EventosService } from './eventos.service';

describe('EventosService', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const ministerioId = '22222222-2222-4222-8222-222222222222';
  const user: JwtPayload = {
    sub: '33333333-3333-4333-8333-333333333333',
    email: 'admin@igreja.com',
    role: Role.ADMIN,
    tenantId,
  };

  const createService = () => {
    let createArgs: Prisma.EventoCreateArgs | undefined;
    let createManyArgs: Prisma.EventoMinisterioCreateManyArgs | undefined;
    const createEvento = jest.fn((args: Prisma.EventoCreateArgs) => {
      createArgs = args;
      return Promise.resolve({ id: 'evento-1' });
    });
    let batchCreatedRows: Array<Record<string, any>> = [];
    const transactionClient = {
      evento: {
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({
          id: `evento-lote-${String(data.dataInicio)}`,
          ...data,
        })),
        createManyAndReturn: jest.fn().mockImplementation(({ data }) => {
          batchCreatedRows = (data as Array<Record<string, any>>).map((row, idx) => ({
            id: `evento-lote-${idx + 1}`,
            ...row,
          }));
          return Promise.resolve(batchCreatedRows);
        }),
        findMany: jest.fn().mockImplementation(() => {
          const ministeriosList = Array.isArray(createManyArgs?.data)
            ? createManyArgs.data
            : createManyArgs?.data
              ? [createManyArgs.data]
              : [];
          return Promise.resolve(
            batchCreatedRows.map((row) => ({
              ...row,
              ministerios: ministeriosList
                .filter((m) => m.eventoId === row.id)
                .map((m) => ({
                  ministerioId: m.ministerioId,
                  requerEscala: m.requerEscala,
                  ministerio: { id: m.ministerioId, nome: 'Ministério' },
                })),
            })),
          );
        }),
        update: jest.fn().mockResolvedValue({ id: 'evento-1' }),
        findFirst: jest.fn().mockResolvedValue({ id: 'evento-1' }),
      },
      eventoMinisterio: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn((args: Prisma.EventoMinisterioCreateManyArgs) => {
          createManyArgs = args;
          return Promise.resolve({
            count: Array.isArray(args.data) ? args.data.length : 1,
          });
        }),
      },
      escalaDia: {
        findMany: jest.fn().mockResolvedValue([] as any[]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const prisma = {
      ministerio: {
        findMany: jest.fn().mockResolvedValue([{ id: ministerioId, usaEscalas: true }]),
      },
      ministerioMembro: {
        findMany: jest.fn().mockResolvedValue([{ ministerioId }]),
      },
      evento: {
        create: createEvento,
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        delete: jest.fn().mockResolvedValue({ id: 'evento-1' }),
      },
      escalaDia: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      notification: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      eventoInscricao: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn(
        (operation: (tx: typeof transactionClient) => Promise<unknown>) =>
          operation(transactionClient),
      ),
    };
    const authorization = {
      canManageTenant: jest
        .fn()
        .mockImplementation(
          (candidate: JwtPayload) =>
            candidate.role === Role.ADMIN || candidate.role === Role.STAFF,
        ),
    };
    const notificationDispatch = {
      createNotification: jest.fn().mockResolvedValue({ id: 'notif-1' }),
      rescheduleNotification: jest.fn().mockResolvedValue({ id: 'notif-1' }),
      cancelNotification: jest.fn().mockResolvedValue({ id: 'notif-1' }),
    };
    const automationRulesService = {
      getRuleByType: jest.fn().mockResolvedValue({
        ativo: true,
        horario: null,
        antecedenciaHoras: 2,
        titulo: 'Evento em {antecedencia}',
        mensagem: '{evento} começa às {horario}. Esperamos você!',
      }),
    };

    return {
      service: new EventosService(
        prisma as unknown as PrismaService,
        authorization as unknown as AuthorizationService,
        undefined,
        notificationDispatch as any,
        automationRulesService as any,
      ),
      prisma,
      transactionClient,
      notificationDispatch,
      automationRulesService,
      getCreateArgs: () => createArgs,
      getCreateManyArgs: () => createManyArgs,
    };
  };

  it('normaliza o contrato legado com requerEscala false', async () => {
    const { service, getCreateArgs } = createService();

    await service.create(
      tenantId,
      {
        titulo: 'Culto de domingo',
        dataInicio: '2026-07-26T12:00:00.000Z',
        tipo: EventoTipo.MINISTERIO,
        ministerioIds: [ministerioId],
      },
      user,
    );

    expect(getCreateArgs()?.data).toMatchObject({
      ministerios: {
        create: [{ ministerioId, requerEscala: false }],
      },
    });
  });

  it('cria lote atomico em ordem cronologica e copia ministerios', async () => {
    const { service, prisma, transactionClient } = createService();

    const result = await service.createBatch(tenantId, {
      titulo: 'Culto semanal',
      tipo: EventoTipo.MINISTERIO,
      ministerios: [{ ministerioId, requerEscala: true }],
      ocorrencias: [
        { dataInicio: '2026-08-09T22:00:00.000Z', dataFim: '2026-08-10T00:00:00.000Z' },
        { dataInicio: '2026-08-02T22:00:00.000Z', dataFim: '2026-08-03T00:00:00.000Z' },
      ],
    }, user);

    expect(result.total).toBe(2);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(transactionClient.evento.createManyAndReturn).toHaveBeenCalledTimes(1);
    expect(transactionClient.evento.createManyAndReturn.mock.calls[0][0].data).toHaveLength(2);
    expect(transactionClient.evento.createManyAndReturn.mock.calls[0][0].data[0]).toMatchObject({
      titulo: 'Culto semanal',
      dataInicio: new Date('2026-08-02T22:00:00.000Z'),
    });
    expect(transactionClient.eventoMinisterio.createMany).toHaveBeenCalledTimes(1);
    expect(transactionClient.eventoMinisterio.createMany.mock.calls[0][0].data).toEqual([
      { eventoId: 'evento-lote-1', ministerioId, requerEscala: true },
      { eventoId: 'evento-lote-2', ministerioId, requerEscala: true },
    ]);
    expect(transactionClient.evento.findMany).toHaveBeenCalledTimes(1);
  });

  it('rejeita data inicial repetida dentro do lote', async () => {
    const { service } = createService();
    await expect(service.createBatch(tenantId, {
      titulo: 'Culto semanal',
      ocorrencias: [
        { dataInicio: '2026-08-02T22:00:00.000Z' },
        { dataInicio: '2026-08-02T22:00:00.000Z' },
      ],
    }, user)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('lista conflito existente com titulo normalizado', async () => {
    const { service, prisma } = createService();
    prisma.evento.findMany.mockResolvedValue([{
      titulo: 'Culto Ágape',
      dataInicio: new Date('2026-08-02T22:00:00.000Z'),
    }]);

    await expect(service.createBatch(tenantId, {
      titulo: '  culto agape ',
      ocorrencias: [{ dataInicio: '2026-08-02T22:00:00.000Z' }],
    }, user)).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'EVENT_BATCH_CONFLICT',
        conflictingDates: ['2026-08-02T22:00:00.000Z'],
      }),
    });
  });

  it('preserva bloqueio de evento geral para BASIC', async () => {
    const { service } = createService();
    await expect(service.createBatch(tenantId, {
      titulo: 'Evento geral',
      tipo: EventoTipo.GERAL,
      ocorrencias: [{ dataInicio: '2026-08-02T22:00:00.000Z' }],
    }, { ...user, role: Role.BASIC, memberId: '44444444-4444-4444-8444-444444444444' }))
      .rejects.toBeInstanceOf(ForbiddenException);
  });

  it('permite lote ministerial ao BASIC lider somente no proprio ministerio', async () => {
    const { service } = createService();
    const result = await service.createBatch(tenantId, {
      titulo: 'Encontro do ministerio',
      tipo: EventoTipo.MINISTERIO,
      ministerios: [{ ministerioId, requerEscala: false }],
      ocorrencias: [{ dataInicio: '2026-08-02T22:00:00.000Z' }],
    }, { ...user, role: Role.BASIC, memberId: '44444444-4444-4444-8444-444444444444' });
    expect(result.total).toBe(1);
  });

  it('rejeita ocorrencia que atravessa a meia-noite operacional', async () => {
    const { service } = createService();
    await expect(service.createBatch(tenantId, {
      titulo: 'Vigilia',
      ocorrencias: [{
        dataInicio: '2026-08-02T02:30:00.000Z',
        dataFim: '2026-08-02T04:00:00.000Z',
      }],
    }, user)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejeita lote com mais de 200 ocorrencias mesmo fora do ValidationPipe', async () => {
    const { service } = createService();
    const ocorrencias = Array.from({ length: 201 }, (_, index) => ({
      dataInicio: new Date(Date.UTC(2026, 0, 1, 12, index)).toISOString(),
    }));
    await expect(service.createBatch(tenantId, {
      titulo: 'Lote excessivo',
      ocorrencias,
    }, user)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejeita janela superior a 366 dias', async () => {
    const { service } = createService();
    await expect(service.createBatch(tenantId, {
      titulo: 'Lote longo',
      ocorrencias: [
        { dataInicio: '2026-01-01T12:00:00.000Z' },
        { dataInicio: '2027-01-03T12:00:00.000Z' },
      ],
    }, user)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('executa todas as escritas pelo cliente transacional e propaga falha', async () => {
    const { service, prisma, transactionClient } = createService();
    transactionClient.evento.createManyAndReturn.mockRejectedValueOnce(
      new Error('falha simulada'),
    );

    await expect(service.createBatch(tenantId, {
      titulo: 'Lote atomico',
      ocorrencias: [
        { dataInicio: '2026-08-02T22:00:00.000Z' },
        { dataInicio: '2026-08-09T22:00:00.000Z' },
      ],
    }, user)).rejects.toThrow('falha simulada');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(transactionClient.evento.createManyAndReturn).toHaveBeenCalledTimes(1);
  });

  it('permite evento geral em lote para STAFF', async () => {
    const { service } = createService();
    const result = await service.createBatch(tenantId, {
      titulo: 'Evento geral da equipe',
      tipo: EventoTipo.GERAL,
      ocorrencias: [{ dataInicio: '2026-08-02T22:00:00.000Z' }],
    }, { ...user, role: Role.STAFF });
    expect(result.total).toBe(1);
  });

  it('bloqueia BASIC comum sem membro vinculado', async () => {
    const { service } = createService();
    await expect(service.createBatch(tenantId, {
      titulo: 'Evento ministerial',
      tipo: EventoTipo.MINISTERIO,
      ministerios: [{ ministerioId, requerEscala: false }],
      ocorrencias: [{ dataInicio: '2026-08-02T22:00:00.000Z' }],
    }, { ...user, role: Role.BASIC, memberId: undefined }))
      .rejects.toBeInstanceOf(ForbiddenException);
  });

  it('aceita campos de inscricao no CreateEventosEmLoteDto com ValidationPipe forbidNonWhitelisted', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    const parsedWithValues = await pipe.transform(
      {
        titulo: 'Conferencia Semanal',
        tipo: EventoTipo.GERAL,
        aceitaInscricao: true,
        permitirInscricaoPublica: true,
        limiteVagas: 100,
        inscricoesEncerramEm: '2026-08-01T23:59:59.000Z',
        exigirCheckin: true,
        ocorrencias: [{ dataInicio: '2026-08-02T22:00:00.000Z' }],
      },
      { type: 'body', metatype: CreateEventosEmLoteDto },
    );

    expect(parsedWithValues).toMatchObject({
      aceitaInscricao: true,
      permitirInscricaoPublica: true,
      limiteVagas: 100,
      inscricoesEncerramEm: '2026-08-01T23:59:59.000Z',
      exigirCheckin: true,
    });

    const parsedWithNulls = await pipe.transform(
      {
        titulo: 'Culto Semanal',
        tipo: EventoTipo.GERAL,
        aceitaInscricao: false,
        permitirInscricaoPublica: false,
        limiteVagas: null,
        inscricoesEncerramEm: null,
        exigirCheckin: true,
        ocorrencias: [{ dataInicio: '2026-08-02T22:00:00.000Z' }],
      },
      { type: 'body', metatype: CreateEventosEmLoteDto },
    );

    expect(parsedWithNulls).toMatchObject({
      aceitaInscricao: false,
      permitirInscricaoPublica: false,
      limiteVagas: null,
      inscricoesEncerramEm: null,
      exigirCheckin: true,
    });
  });

  it('persiste campos de inscricao e valida configuracao em createBatch', async () => {
    const { service, transactionClient } = createService();

    await expect(
      service.createBatch(
        tenantId,
        {
          titulo: 'Culto Publico Invalido',
          tipo: EventoTipo.GERAL,
          aceitaInscricao: false,
          permitirInscricaoPublica: true,
          ocorrencias: [{ dataInicio: '2026-08-02T22:00:00.000Z' }],
        },
        user,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    await service.createBatch(
      tenantId,
      {
        titulo: 'Culto com Inscricao',
        tipo: EventoTipo.GERAL,
        aceitaInscricao: true,
        permitirInscricaoPublica: true,
        limiteVagas: 50,
        inscricoesEncerramEm: '2026-08-01T23:59:59.000Z',
        exigirCheckin: true,
        ocorrencias: [{ dataInicio: '2026-08-02T22:00:00.000Z' }],
      },
      user,
    );

    expect(transactionClient.evento.createManyAndReturn.mock.calls[0][0].data[0]).toMatchObject({
      aceitaInscricao: true,
      permitirInscricaoPublica: true,
      limiteVagas: 50,
      inscricoesEncerramEm: new Date('2026-08-01T23:59:59.000Z'),
      exigirCheckin: true,
    });
  });

  it('agenda lembretes em lote consultando regra e membros do ministerio apenas uma vez', async () => {
    const { service, prisma, notificationDispatch, automationRulesService } = createService();
    prisma.ministerioMembro.findMany.mockResolvedValue([
      { membro: { user: { id: 'user-1' } } },
      { membro: { user: { id: 'user-2' } } },
    ] as any);

    const d1 = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const d2 = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const d3 = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toISOString();

    const result = await service.createBatch(
      tenantId,
      {
        titulo: 'Ensaio Semanal',
        tipo: EventoTipo.MINISTERIO,
        status: 'AGENDADO' as any,
        ministerios: [{ ministerioId, requerEscala: true }],
        ocorrencias: [
          { dataInicio: d1 },
          { dataInicio: d2 },
          { dataInicio: d3 },
        ],
      },
      user,
    );

    expect(result.total).toBe(3);

    // Aguarda microtasks/promises do disparo assincrono em background
    await new Promise((resolve) => setImmediate(resolve));

    expect(automationRulesService.getRuleByType).toHaveBeenCalledTimes(1);
    expect(prisma.ministerioMembro.findMany).toHaveBeenCalledTimes(1);
    expect(notificationDispatch.createNotification).toHaveBeenCalledTimes(3);
    expect(notificationDispatch.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: `tenant:${tenantId}:evento:evento-lote-1:reminder-2h`,
        userIds: ['user-1', 'user-2'],
      }),
    );
  });

  it('usa o contrato novo como fonte de verdade e persiste requerEscala', async () => {
    const { service, getCreateArgs } = createService();

    await service.create(
      tenantId,
      {
        titulo: 'Culto de domingo',
        dataInicio: '2026-07-26T12:00:00.000Z',
        tipo: EventoTipo.MINISTERIO,
        ministerioIds: [],
        ministerios: [{ ministerioId, requerEscala: true }],
      },
      user,
    );

    expect(getCreateArgs()?.data).toMatchObject({
      ministerios: {
        create: [{ ministerioId, requerEscala: true }],
      },
    });
  });

  it('rejeita ministério duplicado no contrato novo', async () => {
    const { service } = createService();

    await expect(
      service.create(
        tenantId,
        {
          titulo: 'Culto de domingo',
          dataInicio: '2026-07-26T12:00:00.000Z',
          tipo: EventoTipo.MINISTERIO,
          ministerios: [
            { ministerioId, requerEscala: true },
            { ministerioId, requerEscala: false },
          ],
        },
        user,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejeita pedido de escala para ministerio que nao utiliza escalas', async () => {
    const { service, prisma } = createService();
    prisma.ministerio.findMany.mockResolvedValue([{ id: ministerioId, usaEscalas: false }]);

    await expect(service.create(tenantId, {
      titulo: 'Encontro infantil', dataInicio: '2026-07-26T12:00:00.000Z', tipo: EventoTipo.MINISTERIO,
      ministerios: [{ ministerioId, requerEscala: true }],
    }, user)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('permite relacionar sem escala um ministerio que nao utiliza escalas', async () => {
    const { service, prisma, getCreateArgs } = createService();
    prisma.ministerio.findMany.mockResolvedValue([{ id: ministerioId, usaEscalas: false }]);

    await service.create(tenantId, {
      titulo: 'Encontro infantil', dataInicio: '2026-07-26T12:00:00.000Z', tipo: EventoTipo.MINISTERIO,
      ministerios: [{ ministerioId, requerEscala: false }],
    }, user);
    expect(getCreateArgs()?.data).toMatchObject({ ministerios: { create: [{ ministerioId, requerEscala: false }] } });
  });

  it('permite configurar ministérios em evento geral sem criar escala', async () => {
    const { service, getCreateArgs, prisma } = createService();

    await service.create(
      tenantId,
      {
        titulo: 'Conferência geral',
        dataInicio: '2026-07-26T12:00:00.000Z',
        tipo: EventoTipo.GERAL,
        ministerios: [{ ministerioId, requerEscala: true }],
      },
      user,
    );

    expect(getCreateArgs()?.data).toMatchObject({
      tipo: EventoTipo.GERAL,
      ministerios: {
        create: [{ ministerioId, requerEscala: true }],
      },
    });
    expect(prisma).not.toHaveProperty('escala');
  });

  it('mantém BASIC sem permissão para gerenciar evento geral', async () => {
    const { service } = createService();
    const basicUser: JwtPayload = {
      ...user,
      role: Role.BASIC,
      memberId: '44444444-4444-4444-8444-444444444444',
    };

    await expect(
      service.update(
        tenantId,
        '55555555-5555-4555-8555-555555555555',
        { ministerios: [{ ministerioId, requerEscala: true }] },
        basicUser,
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('persiste a configuração ministerial ao atualizar evento geral', async () => {
    const { service, prisma, getCreateManyArgs } = createService();
    prisma.evento.findFirst.mockResolvedValue({
      id: '55555555-5555-4555-8555-555555555555',
      tenantId,
      tipo: EventoTipo.GERAL,
      ministerios: [],
    });

    await service.update(
      tenantId,
      '55555555-5555-4555-8555-555555555555',
      { ministerios: [{ ministerioId, requerEscala: true }] },
      user,
    );

    expect(getCreateManyArgs()?.data).toEqual([
      {
        eventoId: '55555555-5555-4555-8555-555555555555',
        ministerioId,
        requerEscala: true,
      },
    ]);
  });

  it('sincroniza titulo e data dos dias vinculados no mesmo mes', async () => {
    const { service, prisma, transactionClient } = createService();
    prisma.evento.findFirst.mockResolvedValue({
      id: '55555555-5555-4555-8555-555555555555',
      tenantId,
      tipo: EventoTipo.GERAL,
      titulo: 'Culto antigo',
      dataInicio: new Date('2026-07-12T12:00:00.000Z'),
      ministerios: [],
    });
    transactionClient.escalaDia.findMany.mockResolvedValue([
      { id: 'dia-1', escala: { mes: 7, ano: 2026 } },
    ]);

    await service.update(
      tenantId,
      '55555555-5555-4555-8555-555555555555',
      {
        titulo: 'Culto atualizado',
        dataInicio: '2026-07-19T15:00:00.000Z',
      },
      user,
    );

    expect(transactionClient.escalaDia.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['dia-1'] } },
      data: {
        titulo: 'Culto atualizado',
        data: new Date('2026-07-19T15:00:00.000Z'),
      },
    });
  });

  it('bloqueia mudanca de mes quando o evento esta vinculado', async () => {
    const { service, prisma, transactionClient } = createService();
    prisma.evento.findFirst.mockResolvedValue({
      id: '55555555-5555-4555-8555-555555555555',
      tenantId,
      tipo: EventoTipo.GERAL,
      titulo: 'Culto',
      dataInicio: new Date('2026-07-12T12:00:00.000Z'),
      ministerios: [],
    });
    transactionClient.escalaDia.findMany.mockResolvedValue([
      { id: 'dia-1', escala: { mes: 7, ano: 2026 } },
    ]);

    await expect(
      service.update(
        tenantId,
        '55555555-5555-4555-8555-555555555555',
        { dataInicio: '2026-08-02T12:00:00.000Z' },
        user,
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(transactionClient.evento.update).not.toHaveBeenCalled();
  });

  describe('Lembretes de Eventos 2h via NotificationDispatchService', () => {
    it('deve agendar notificação com scheduledAt 2h antes ao criar evento futuro', async () => {
      const { service, notificationDispatch, prisma } = createService();
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

      prisma.evento.create.mockResolvedValue({
        id: 'evento-futuro-1',
        tenantId,
        titulo: 'Vigília de Oração',
        tipo: EventoTipo.GERAL,
        dataInicio: futureDate,
        status: 'AGENDADO',
      } as any);

      await service.create(
        tenantId,
        {
          titulo: 'Vigília de Oração',
          dataInicio: futureDate.toISOString(),
          tipo: EventoTipo.GERAL,
        },
        user,
      );

      expect(notificationDispatch.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId,
          titulo: 'Evento em 2 horas',
          urlDestino: '/agenda/visualizacao?addCalendarEvento=evento-futuro-1',
          idempotencyKey: `tenant:${tenantId}:evento:evento-futuro-1:reminder-2h`,
          origem: 'SYSTEM_AUTOMATION',
          tipoPublico: 'ALL_MEMBERS',
        }),
      );
    });

    it('não deve agendar notificação se o evento já estiver no passado', async () => {
      const { service, notificationDispatch, prisma } = createService();
      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000);

      prisma.evento.create.mockResolvedValue({
        id: 'evento-passado-1',
        tenantId,
        titulo: 'Culto Passado',
        tipo: EventoTipo.GERAL,
        dataInicio: pastDate,
        status: 'AGENDADO',
      } as any);

      await service.create(
        tenantId,
        {
          titulo: 'Culto Passado',
          dataInicio: pastDate.toISOString(),
          tipo: EventoTipo.GERAL,
        },
        user,
      );

      expect(notificationDispatch.createNotification).not.toHaveBeenCalled();
    });

    it('deve cancelar notificação se o evento for cancelado no update', async () => {
      const { service, notificationDispatch, prisma, transactionClient } = createService();
      const eventId = 'evento-cancelar-1';

      prisma.evento.findFirst.mockResolvedValue({
        id: eventId,
        tenantId,
        titulo: 'Conferência',
        tipo: EventoTipo.GERAL,
        dataInicio: new Date(Date.now() + 48 * 60 * 60 * 1000),
        status: 'AGENDADO',
        ministerios: [],
      });

      transactionClient.evento.findFirst.mockResolvedValue({
        id: eventId,
        tenantId,
        titulo: 'Conferência',
        tipo: EventoTipo.GERAL,
        dataInicio: new Date(Date.now() + 48 * 60 * 60 * 1000),
        status: 'CANCELADO',
        ministerios: [],
      });

      (prisma as any).notification = {
        findUnique: jest.fn().mockResolvedValue({ id: 'notif-canc-1' }),
      };

      await service.update(
        tenantId,
        eventId,
        { status: 'CANCELADO' as any },
        user,
      );

      expect(notificationDispatch.cancelNotification).toHaveBeenCalledWith(
        'notif-canc-1',
        tenantId,
      );
    });

    it('deve cancelar notificação se o evento for removido', async () => {
      const { service, notificationDispatch, prisma } = createService();
      const eventId = 'evento-remover-1';

      prisma.evento.findFirst.mockResolvedValue({
        id: eventId,
        tenantId,
        titulo: 'Evento Removido',
        tipo: EventoTipo.GERAL,
        dataInicio: new Date(Date.now() + 48 * 60 * 60 * 1000),
        status: 'AGENDADO',
        ministerios: [],
      });

      (prisma as any).evento.delete = jest.fn().mockResolvedValue({ id: eventId });
      (prisma as any).notification = {
        findUnique: jest.fn().mockResolvedValue({ id: 'notif-rem-1' }),
      };

      await service.remove(tenantId, eventId, user);

      expect(notificationDispatch.cancelNotification).toHaveBeenCalledWith(
        'notif-rem-1',
        tenantId,
      );
      expect((prisma as any).evento.delete).toHaveBeenCalledWith({ where: { id: eventId } });
    });
  });

  describe('notificarAgendaEvento', () => {
    it('dispara notificação para todos os membros em evento GERAL agendado com urlDestino addCalendarEvento', async () => {
      const { service, notificationDispatch, prisma } = createService();
      const eventId = 'evento-geral-agenda-1';

      prisma.evento.findFirst.mockResolvedValue({
        id: eventId,
        tenantId,
        titulo: 'Conferência de Jovens',
        tipo: EventoTipo.GERAL,
        dataInicio: new Date('2026-11-15T22:00:00.000Z'),
        local: 'Auditório Principal',
        status: 'AGENDADO',
        ministerios: [],
      });

      const result = await service.notificarAgendaEvento(tenantId, eventId, user);

      expect(result).toEqual({
        message: 'Convite para adicionar o evento à agenda enviado com sucesso.',
        notificationId: 'notif-1',
      });
      expect(notificationDispatch.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId,
          titulo: '📅 Adicione à agenda: Conferência de Jovens',
          urlDestino: `/agenda/visualizacao?addCalendarEvento=${eventId}`,
          origem: 'COMMUNICATION_GENERAL',
          tipoPublico: 'ALL_MEMBERS',
          criadoPorId: user.sub,
        }),
      );
    });

    it('rejeita divulgação de evento não agendado (ex: CANCELADO)', async () => {
      const { service, prisma } = createService();
      const eventId = 'evento-canc-agenda';

      prisma.evento.findFirst.mockResolvedValue({
        id: eventId,
        tenantId,
        titulo: 'Evento Cancelado',
        tipo: EventoTipo.GERAL,
        dataInicio: new Date('2026-11-15T22:00:00.000Z'),
        status: 'CANCELADO',
        ministerios: [],
      });

      await expect(
        service.notificarAgendaEvento(tenantId, eventId, user),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejeita divulgação quando usuário BASIC não gerencia o evento', async () => {
      const { service, prisma } = createService();
      const eventId = 'evento-sem-permissao';
      prisma.evento.findFirst.mockResolvedValue(null);

      await expect(
        service.notificarAgendaEvento(tenantId, eventId, {
          ...user,
          role: Role.BASIC,
          memberId: 'membro-qualquer',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('dispara notificação imediata no create quando notificarMembros=true e status=AGENDADO', async () => {
      const { service, notificationDispatch, prisma } = createService();
      const futureDate = new Date(Date.now() + 48 * 60 * 60 * 1000);

      prisma.evento.create.mockResolvedValue({
        id: 'evento-create-notify',
        tenantId,
        titulo: 'Culto de Oração',
        tipo: EventoTipo.GERAL,
        dataInicio: futureDate,
        local: 'Templo',
        status: 'AGENDADO',
        aceitaInscricao: false,
        ministerios: [],
      } as any);

      await service.create(
        tenantId,
        {
          titulo: 'Culto de Oração',
          dataInicio: futureDate.toISOString(),
          tipo: EventoTipo.GERAL,
          status: 'AGENDADO' as any,
          notificarMembros: true,
        },
        user,
      );

      expect(notificationDispatch.createNotification).toHaveBeenCalledTimes(2);
      expect(notificationDispatch.createNotification).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          titulo: '📅 Adicione à agenda: Culto de Oração',
          urlDestino: '/agenda/visualizacao?addCalendarEvento=evento-create-notify',
          origem: 'COMMUNICATION_GENERAL',
          tipoPublico: 'ALL_MEMBERS',
        }),
      );
    });

    it('não dispara notificação imediata no create quando status !== AGENDADO', async () => {
      const { service, notificationDispatch, prisma } = createService();
      const futureDate = new Date(Date.now() + 48 * 60 * 60 * 1000);

      prisma.evento.create.mockResolvedValue({
        id: 'evento-realizado-notify',
        tenantId,
        titulo: 'Evento Realizado',
        tipo: EventoTipo.GERAL,
        dataInicio: futureDate,
        status: 'REALIZADO',
        aceitaInscricao: false,
        ministerios: [],
      } as any);

      await service.create(
        tenantId,
        {
          titulo: 'Evento Realizado',
          dataInicio: futureDate.toISOString(),
          tipo: EventoTipo.GERAL,
          status: 'REALIZADO' as any,
          notificarMembros: true,
        },
        user,
      );

      expect(notificationDispatch.createNotification).not.toHaveBeenCalled();
    });

    it('notifica ADMIN/STAFF ativos em REUNIAO_INTERNA sem ministérios vinculados', async () => {
      const { service, notificationDispatch, prisma } = createService();
      prisma.evento.findFirst.mockResolvedValue({
        id: 'ev-reuniao-sem-min',
        tenantId,
        titulo: 'Reunião Geral Liderança',
        tipo: EventoTipo.REUNIAO_INTERNA,
        dataInicio: new Date('2026-11-15T22:00:00.000Z'),
        status: 'AGENDADO',
        aceitaInscricao: false,
        ministerios: [],
      });
      prisma.user.findMany.mockResolvedValue([
        { id: 'admin-1', memberId: null },
        { id: 'staff-1', memberId: 'mem-staff-1' },
      ]);

      const result = await service.notificarAgendaEvento(
        tenantId,
        'ev-reuniao-sem-min',
        user,
      );

      expect(result.recipientsCount).toBe(2);
      expect(notificationDispatch.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          tipoPublico: 'SPECIFIC_USERS',
          ministerioId: null,
          userIds: ['admin-1', 'staff-1'],
        }),
      );
    });

    it('segmenta público NOT_REGISTERED e REGISTERED respeitando inscrições ativas e chaves distintas', async () => {
      const { service, notificationDispatch, prisma } = createService();
      const eventId = 'ev-seg-1';
      prisma.evento.findFirst.mockResolvedValue({
        id: eventId,
        tenantId,
        titulo: 'Retiro 2026',
        tipo: EventoTipo.GERAL,
        dataInicio: new Date('2026-11-20T18:00:00.000Z'),
        local: 'Sítio',
        status: 'AGENDADO',
        aceitaInscricao: true,
        ministerios: [],
      });
      prisma.user.findMany.mockResolvedValue([
        { id: 'u-1', memberId: 'm-1' },
        { id: 'u-2', memberId: 'm-2' },
        { id: 'u-3', memberId: null },
      ]);
      (prisma as any).eventoInscricao.findMany.mockResolvedValue([
        {
          userId: null,
          membroId: 'm-1',
          membro: { user: { id: 'u-1', ativo: true, status: 'ACTIVE' } },
        },
      ]);

      const resNotReg = await service.notificarAgendaEvento(
        tenantId,
        eventId,
        user,
        { publicoAlvo: 'NOT_REGISTERED' as any },
      );

      expect(resNotReg.recipientsCount).toBe(2);
      expect(notificationDispatch.createNotification).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          titulo: '🎟️ Garanta sua vaga: Retiro 2026',
          urlDestino: `/agenda/visualizacao?eventoId=${eventId}`,
          tipoPublico: 'SPECIFIC_USERS',
          userIds: ['u-2', 'u-3'],
          idempotencyKey: expect.stringContaining(':notificar-agenda:NOT_REGISTERED:'),
        }),
      );

      const resReg = await service.notificarAgendaEvento(
        tenantId,
        eventId,
        user,
        { publicoAlvo: 'REGISTERED' as any },
      );

      expect(resReg.recipientsCount).toBe(1);
      expect(notificationDispatch.createNotification).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          titulo: '🔔 Lembrete do evento: Retiro 2026',
          urlDestino: `/agenda/visualizacao?eventoId=${eventId}`,
          tipoPublico: 'SPECIFIC_USERS',
          userIds: ['u-1'],
          idempotencyKey: expect.stringContaining(':notificar-agenda:REGISTERED:'),
        }),
      );
    });
  });

  describe('Notificação automática de cancelamento e exclusão de eventos (IMP-011)', () => {
    it('notifica voluntários escalados (ignorePreferences=true) e demais membros do ministério sem duplicidade e excluindo o autor no update para CANCELADO', async () => {
      const { service, notificationDispatch, prisma, transactionClient } = createService();
      const eventId = 'ev-canc-min-1';
      const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000);

      prisma.evento.findFirst.mockResolvedValue({
        id: eventId,
        tenantId,
        titulo: 'Ensaio Louvor',
        tipo: EventoTipo.MINISTERIO,
        dataInicio: futureStart,
        local: 'Templo',
        status: 'AGENDADO',
        ministerios: [{ ministerioId }],
      });
      transactionClient.evento.findFirst.mockResolvedValue({
        id: eventId,
        tenantId,
        titulo: 'Ensaio Louvor',
        tipo: EventoTipo.MINISTERIO,
        dataInicio: futureStart,
        local: 'Templo',
        status: 'CANCELADO',
        ministerios: [{ ministerioId }],
      });
      prisma.escalaDia.findMany.mockResolvedValue([
        {
          itens: [
            { membro: { user: { id: 'user-escalado-1' } } },
            { membro: { user: { id: user.sub } } }, // autor escalado não deve receber
          ],
        },
      ]);
      prisma.ministerioMembro.findMany.mockResolvedValue([
        { membro: { user: { id: 'user-escalado-1' } } }, // já está escalado -> não duplicar
        { membro: { user: { id: 'user-membro-2' } } },
        { membro: { user: { id: user.sub } } }, // autor -> não receber
      ]);

      await service.update(
        tenantId,
        eventId,
        { status: 'CANCELADO' as any },
        user,
      );

      expect(prisma.escalaDia.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            eventoId: eventId,
            escala: { tenantId, status: 'PUBLICADA' },
          },
          select: expect.objectContaining({
            itens: expect.objectContaining({
              where: expect.objectContaining({
                statusConfirmacao: { not: 'RECUSADO' },
              }),
            }),
          }),
        }),
      );
      expect(notificationDispatch.createNotification).toHaveBeenCalledTimes(2);
      expect(notificationDispatch.createNotification).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          tenantId,
          titulo: 'Evento cancelado (sua escala): Ensaio Louvor',
          urlDestino: '/minhas-escalas',
          tipoPublico: 'SPECIFIC_USERS',
          ministerioId: null,
          userIds: ['user-escalado-1'],
          ignorePreferences: true,
          criadoPorId: user.sub,
        }),
      );
      expect(notificationDispatch.createNotification).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          tenantId,
          titulo: 'Evento cancelado: Ensaio Louvor',
          urlDestino: '/agenda/visualizacao',
          tipoPublico: 'MINISTRY',
          ministerioId,
          userIds: ['user-membro-2'],
          criadoPorId: user.sub,
        }),
      );
    });

    it('não notifica no update quando notificarMembros=false, evento já estava CANCELADO ou já encerrou', async () => {
      const { service, notificationDispatch, prisma, transactionClient } = createService();
      const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const pastStart = new Date(Date.now() - 2 * 60 * 60 * 1000);

      // Caso 1: notificarMembros = false
      prisma.evento.findFirst.mockResolvedValueOnce({
        id: 'ev-optout',
        tenantId,
        titulo: 'Evento Teste',
        tipo: EventoTipo.GERAL,
        dataInicio: futureStart,
        status: 'AGENDADO',
        ministerios: [],
      });
      transactionClient.evento.findFirst.mockResolvedValueOnce({
        id: 'ev-optout',
        tenantId,
        titulo: 'Evento Teste',
        tipo: EventoTipo.GERAL,
        dataInicio: futureStart,
        status: 'CANCELADO',
        ministerios: [],
      });
      await service.update(
        tenantId,
        'ev-optout',
        { status: 'CANCELADO' as any, notificarMembros: false },
        user,
      );

      // Caso 2: já estava CANCELADO
      prisma.evento.findFirst.mockResolvedValueOnce({
        id: 'ev-ja-canc',
        tenantId,
        titulo: 'Evento Já Cancelado',
        tipo: EventoTipo.GERAL,
        dataInicio: futureStart,
        status: 'CANCELADO',
        ministerios: [],
      });
      transactionClient.evento.findFirst.mockResolvedValueOnce({
        id: 'ev-ja-canc',
        tenantId,
        titulo: 'Evento Já Cancelado',
        tipo: EventoTipo.GERAL,
        dataInicio: futureStart,
        status: 'CANCELADO',
        ministerios: [],
      });
      await service.update(
        tenantId,
        'ev-ja-canc',
        { status: 'CANCELADO' as any },
        user,
      );

      // Caso 3: evento já encerrado
      prisma.evento.findFirst.mockResolvedValueOnce({
        id: 'ev-passado',
        tenantId,
        titulo: 'Culto Manhã',
        tipo: EventoTipo.GERAL,
        dataInicio: pastStart,
        dataFim: new Date(Date.now() - 60 * 60 * 1000),
        status: 'AGENDADO',
        ministerios: [],
      });
      transactionClient.evento.findFirst.mockResolvedValueOnce({
        id: 'ev-passado',
        tenantId,
        titulo: 'Culto Manhã',
        tipo: EventoTipo.GERAL,
        dataInicio: pastStart,
        dataFim: new Date(Date.now() - 60 * 60 * 1000),
        status: 'CANCELADO',
        ministerios: [],
      });
      await service.update(
        tenantId,
        'ev-passado',
        { status: 'CANCELADO' as any },
        user,
      );

      expect(notificationDispatch.createNotification).not.toHaveBeenCalled();
    });

    it('preserva ministérios anteriores de eventoAtual em edição simultânea com status CANCELADO e usa SPECIFIC_USERS em multi-ministério', async () => {
      const { service, notificationDispatch, prisma, transactionClient } = createService();
      const minA = ministerioId;
      const minB = '22222222-2222-4222-8222-222222222299';
      const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000);

      prisma.ministerio.findMany.mockResolvedValue([{ id: minB, usaEscalas: true }]);
      prisma.evento.findFirst.mockResolvedValue({
        id: 'ev-multi',
        tenantId,
        titulo: 'Vigília',
        tipo: EventoTipo.MINISTERIO,
        dataInicio: futureStart,
        status: 'AGENDADO',
        ministerios: [{ ministerioId: minA }],
      });
      transactionClient.evento.findFirst.mockResolvedValue({
        id: 'ev-multi',
        tenantId,
        titulo: 'Vigília',
        tipo: EventoTipo.MINISTERIO,
        dataInicio: futureStart,
        status: 'CANCELADO',
        ministerios: [{ ministerioId: minB }],
      });
      prisma.ministerioMembro.findMany.mockResolvedValue([
        { membro: { user: { id: 'u-min-a' } } },
        { membro: { user: { id: 'u-min-b' } } },
      ]);

      await service.update(
        tenantId,
        'ev-multi',
        { status: 'CANCELADO' as any, ministerioIds: [minB] },
        user,
      );

      expect(prisma.ministerioMembro.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            ministerioId: { in: expect.arrayContaining([minA, minB]) },
          }),
        }),
      );
      expect(notificationDispatch.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          tipoPublico: 'SPECIFIC_USERS',
          ministerioId: null,
          userIds: ['u-min-a', 'u-min-b'],
        }),
      );
    });

    it('no remove coleta destinatários ANTES do delete para evento AGENDADO futuro e dispara notificação após excluir', async () => {
      const { service, notificationDispatch, prisma } = createService();
      const eventId = 'ev-del-1';
      const futureStart = new Date(Date.now() + 48 * 60 * 60 * 1000);
      const callOrder: string[] = [];

      prisma.evento.findFirst.mockResolvedValue({
        id: eventId,
        tenantId,
        titulo: 'Culto Especial',
        tipo: EventoTipo.GERAL,
        dataInicio: futureStart,
        status: 'AGENDADO',
        ministerios: [],
      });
      prisma.escalaDia.findMany.mockImplementation(async () => {
        callOrder.push('resolve-escala');
        return [];
      });
      prisma.user.findMany.mockImplementation(async () => {
        callOrder.push('resolve-users');
        return [{ id: 'u-igreja-1' }, { id: user.sub }];
      });
      prisma.evento.delete.mockImplementation(async () => {
        callOrder.push('delete-evento');
        return { id: eventId };
      });
      notificationDispatch.createNotification.mockImplementation(async () => {
        callOrder.push('notify');
        return { id: 'notif-del-1' };
      });

      await service.remove(tenantId, eventId, user, true);

      expect(callOrder).toEqual([
        'resolve-escala',
        'resolve-users',
        'delete-evento',
        'notify',
      ]);
      expect(notificationDispatch.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          tipoPublico: 'ALL_MEMBERS',
          ministerioId: null,
          urlDestino: '/agenda/visualizacao',
          userIds: ['u-igreja-1'],
        }),
      );
    });

    it('no remove respeita notificarMembros=false e não notifica evento já CANCELADO ou passado', async () => {
      const { service, notificationDispatch, prisma } = createService();
      const futureStart = new Date(Date.now() + 48 * 60 * 60 * 1000);

      prisma.evento.findFirst.mockResolvedValueOnce({
        id: 'ev-del-optout',
        tenantId,
        titulo: 'Teste Errado',
        tipo: EventoTipo.GERAL,
        dataInicio: futureStart,
        status: 'AGENDADO',
        ministerios: [],
      });
      await service.remove(tenantId, 'ev-del-optout', user, false);

      prisma.evento.findFirst.mockResolvedValueOnce({
        id: 'ev-del-ja-canc',
        tenantId,
        titulo: 'Já Cancelado',
        tipo: EventoTipo.GERAL,
        dataInicio: futureStart,
        status: 'CANCELADO',
        ministerios: [],
      });
      await service.remove(tenantId, 'ev-del-ja-canc', user, true);

      expect(notificationDispatch.createNotification).not.toHaveBeenCalled();
    });

    it('notifica ADMIN e STAFF ativos em REUNIAO_INTERNA sem ministérios vinculados e ignora disparo se lista resultar vazia', async () => {
      const { service, notificationDispatch, prisma } = createService();
      const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000);

      prisma.evento.findFirst.mockResolvedValueOnce({
        id: 'ev-reuniao-diretoria',
        tenantId,
        titulo: 'Reunião Diretoria',
        tipo: EventoTipo.REUNIAO_INTERNA,
        dataInicio: futureStart,
        status: 'AGENDADO',
        ministerios: [],
      });
      prisma.user.findMany.mockResolvedValueOnce([
        { id: 'staff-1' },
        { id: user.sub },
      ]);

      await service.remove(tenantId, 'ev-reuniao-diretoria', user, true);

      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: {
          tenantId,
          ativo: true,
          status: 'ACTIVE',
          role: { in: [Role.ADMIN, Role.STAFF] },
        },
        select: { id: true },
      });
      expect(notificationDispatch.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          tipoPublico: 'SPECIFIC_USERS',
          ministerioId: null,
          userIds: ['staff-1'],
        }),
      );

      // Quando só o autor faz parte -> não dispara createNotification (evita fallback ALL_MEMBERS)
      notificationDispatch.createNotification.mockClear();
      prisma.evento.findFirst.mockResolvedValueOnce({
        id: 'ev-so-autor',
        tenantId,
        titulo: 'Reunião Só Autor',
        tipo: EventoTipo.REUNIAO_INTERNA,
        dataInicio: futureStart,
        status: 'AGENDADO',
        ministerios: [],
      });
      prisma.user.findMany.mockResolvedValueOnce([{ id: user.sub }]);

      await service.remove(tenantId, 'ev-so-autor', user, true);

      expect(notificationDispatch.createNotification).not.toHaveBeenCalled();
    });

    it('não reverte nem bloqueia o cancelamento se createNotification lançar erro', async () => {
      const { service, notificationDispatch, prisma } = createService();
      const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000);

      prisma.evento.findFirst.mockResolvedValue({
        id: 'ev-erro-notif',
        tenantId,
        titulo: 'Culto Erro Push',
        tipo: EventoTipo.GERAL,
        dataInicio: futureStart,
        status: 'AGENDADO',
        ministerios: [],
      });
      prisma.user.findMany.mockResolvedValue([{ id: 'u-1' }]);
      notificationDispatch.createNotification.mockRejectedValue(
        new Error('Falha transitória de push'),
      );

      await expect(
        service.remove(tenantId, 'ev-erro-notif', user, true),
      ).resolves.toEqual({ message: 'Evento removido com sucesso.' });
      expect(prisma.evento.delete).toHaveBeenCalledWith({
        where: { id: 'ev-erro-notif' },
      });
    });
  });
});
