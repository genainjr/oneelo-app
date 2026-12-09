import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  EventoTipo,
  OrigemInscricaoEvento,
  Plano,
  Role,
  StatusEvento,
  StatusInscricaoEvento,
} from '@prisma/client';
import { AuthorizationService } from '../../common/authorization/authorization.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { JwtPayload } from '../../common/types/jwt-payload.interface';
import { EventoInscricoesService } from './evento-inscricoes.service';

describe('EventoInscricoesService', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const eventoId = '22222222-2222-4222-8222-222222222222';
  const ministerioId = '33333333-3333-4333-8333-333333333333';

  const adminUser: JwtPayload = {
    sub: 'user-admin',
    email: 'admin@igreja.com',
    role: Role.ADMIN,
    tenantId,
  };

  const basicLeaderUser: JwtPayload = {
    sub: 'user-leader',
    email: 'leader@igreja.com',
    role: Role.BASIC,
    tenantId,
    memberId: 'mem-leader',
  };

  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const buildMocks = (overrides?: {
    plano?: Plano;
    evento?: any;
  }) => {
    const evento = overrides?.evento ?? {
      id: eventoId,
      tenantId,
      titulo: 'Conferência de Jovens',
      tipo: EventoTipo.GERAL,
      status: StatusEvento.AGENDADO,
      dataInicio: futureDate,
      dataFim: null,
      local: 'Templo Principal',
      aceitaInscricao: true,
      permitirInscricaoPublica: true,
      limiteVagas: 100,
      inscricoesEncerramEm: null,
      exigirCheckin: true,
      ministerios: [{ ministerioId }],
    };

    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: evento.id, limite_vagas: evento.limiteVagas }]),
      eventoInscricao: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: 'insc-1', ...data }),
        ),
        update: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: 'insc-1', ...data }),
        ),
      },
      membro: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: 'vis-1', ...data }),
        ),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
      },
    };

    const prisma = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue({
          id: tenantId,
          plano: overrides?.plano ?? Plano.PROFISSIONAL,
          limiteMembros: 500,
        }),
      },
      evento: {
        findFirst: jest.fn().mockResolvedValue(evento),
      },
      eventoMinisterio: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: adminUser.sub,
          nome: 'Admin Teste',
          email: 'admin@igreja.com',
          telefoneLogin: '+5511999990000',
        }),
      },
      membro: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      client: {
        membro: {
          findMany: jest.fn().mockResolvedValue([]),
          findFirst: jest.fn().mockResolvedValue(null),
        },
      },
      eventoInscricao: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        update: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: 'insc-1', ...data }),
        ),
      },
      $transaction: jest.fn((fn: any) => fn(tx)),
    };

    const authorization = {
      canManageTenant: jest.fn(
        (u: JwtPayload) => u.role === Role.ADMIN || u.role === Role.STAFF,
      ),
      getLeaderMinisterioIds: jest.fn().mockResolvedValue([]),
      canManageMinisterio: jest.fn().mockResolvedValue(false),
    };

    const service = new EventoInscricoesService(
      prisma as unknown as PrismaService,
      authorization as unknown as AuthorizationService,
    );

    return { service, prisma, tx, authorization, evento };
  };

  it('bloqueia confirmação interna quando tenant está no plano GRATUITO', async () => {
    const { service } = buildMocks({ plano: Plano.GRATUITO });
    await expect(
      service.confirmarPresencaInterna(tenantId, eventoId, adminUser),
    ).rejects.toThrow(ForbiddenException);
  });

  it('confirma presença interna usando fallback de User quando não há Membro vinculado', async () => {
    const { service, tx } = buildMocks({ plano: Plano.BASICO });
    const result = await service.confirmarPresencaInterna(
      tenantId,
      eventoId,
      adminUser,
    );

    expect(result.alreadyRegistered).toBe(false);
    expect(result.inscricao.id).toBe('insc-1');
    expect(tx.eventoInscricao.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId,
          eventoId,
          userId: adminUser.sub,
          membroId: null,
          nome: 'Admin Teste',
          origem: OrigemInscricaoEvento.MEMBRO,
          status: StatusInscricaoEvento.CONFIRMADA,
        }),
      }),
    );
  });

  it('retorna ConflictException quando vagas estiverem esgotadas', async () => {
    const { service, tx } = buildMocks({
      plano: Plano.BASICO,
      evento: {
        id: eventoId,
        tenantId,
        titulo: 'Evento Lotado',
        tipo: EventoTipo.GERAL,
        status: StatusEvento.AGENDADO,
        dataInicio: futureDate,
        aceitaInscricao: true,
        permitirInscricaoPublica: false,
        limiteVagas: 2,
        inscricoesEncerramEm: null,
        exigirCheckin: false,
        ministerios: [],
      },
    });
    tx.eventoInscricao.count.mockResolvedValue(2);

    await expect(
      service.confirmarPresencaInterna(tenantId, eventoId, adminUser),
    ).rejects.toThrow(ConflictException);
  });

  it('bloqueia confirmação quando evento está CANCELADO', async () => {
    const { service } = buildMocks({
      plano: Plano.BASICO,
      evento: {
        id: eventoId,
        tenantId,
        titulo: 'Evento Cancelado',
        tipo: EventoTipo.GERAL,
        status: StatusEvento.CANCELADO,
        dataInicio: futureDate,
        aceitaInscricao: true,
        permitirInscricaoPublica: false,
        limiteVagas: null,
        inscricoesEncerramEm: null,
        exigirCheckin: false,
        ministerios: [],
      },
    });

    await expect(
      service.confirmarPresencaInterna(tenantId, eventoId, adminUser),
    ).rejects.toThrow(BadRequestException);
  });

  it('mascara contatos na listagem de inscritos para BASIC líder de ministério vinculado (LGPD)', async () => {
    const { service, prisma } = buildMocks();
    prisma.eventoMinisterio.findFirst.mockResolvedValue({ eventoId });
    prisma.eventoInscricao.findMany.mockResolvedValue([
      {
        id: 'insc-pub-1',
        nome: 'Visitante Maria',
        email: 'maria.silva@example.com',
        whatsapp: '+5511999991234',
        origem: OrigemInscricaoEvento.PUBLICO,
        status: StatusInscricaoEvento.CONFIRMADA,
        codigoConfirmacao: 'EVT-ABCD',
        ticketToken: 'tok-123',
        checkedInAt: null,
        visitanteMembroId: null,
        membroId: null,
        desejaContatoPastoral: true,
        observacao: null,
        createdAt: new Date(),
      },
    ]);

    const res = await service.listarInscritosEvento(
      tenantId,
      eventoId,
      {},
      basicLeaderUser,
    );

    expect(res.contactsMasked).toBe(true);
    expect(res.inscricoes[0].email).not.toBe('maria.silva@example.com');
    expect(res.inscricoes[0].email).toContain('•••');
    expect(res.inscricoes[0].whatsapp).not.toBe('+5511999991234');
    expect(res.inscricoes[0].whatsapp).toContain('1234');
  });

  it('bloqueia BASIC que não lidera ministério do evento ao listar inscritos', async () => {
    const { service } = buildMocks();
    await expect(
      service.listarInscritosEvento(tenantId, eventoId, {}, basicLeaderUser),
    ).rejects.toThrow(ForbiddenException);
  });

  it('realiza check-in via qrPayload e sinaliza alreadyCheckedIn em tentativa duplicada', async () => {
    const { service, prisma } = buildMocks();
    const firstRecord = {
      id: 'insc-1',
      eventoId,
      tenantId,
      nome: 'João Pedro',
      codigoConfirmacao: 'EVT-1234',
      ticketToken: 'tok-xyz',
      origem: OrigemInscricaoEvento.PUBLICO,
      status: StatusInscricaoEvento.CONFIRMADA,
      checkedInAt: null,
      checkedInByUserId: null,
    };

    prisma.eventoInscricao.findFirst.mockResolvedValueOnce(firstRecord);
    prisma.eventoInscricao.update.mockResolvedValueOnce({
      ...firstRecord,
      status: StatusInscricaoEvento.PRESENTE,
      checkedInAt: new Date(),
      checkedInByUserId: adminUser.sub,
    });

    const firstCheckin = await service.realizarCheckin(
      tenantId,
      eventoId,
      { qrPayload: `https://oneelo.com/ig/eventos/${eventoId}/ingresso/tok-xyz` },
      adminUser,
    );
    expect(firstCheckin.alreadyCheckedIn).toBe(false);

    prisma.eventoInscricao.findFirst.mockResolvedValueOnce({
      ...firstRecord,
      status: StatusInscricaoEvento.PRESENTE,
      checkedInAt: new Date('2026-12-08T18:00:00Z'),
    });

    const secondCheckin = await service.realizarCheckin(
      tenantId,
      eventoId,
      { codigoConfirmacao: 'EVT-1234' },
      adminUser,
    );
    expect(secondCheckin.alreadyCheckedIn).toBe(true);
  });

  it('converte inscrição pública em Visitante com deduplicação E.164 sem sobrescrever', async () => {
    const { service, prisma, tx } = buildMocks();
    prisma.eventoInscricao.findFirst.mockResolvedValue({
      id: 'insc-pub-1',
      eventoId,
      tenantId,
      nome: 'Ana Paula',
      email: 'ana@example.com',
      whatsapp: '+5511988887777',
      origem: OrigemInscricaoEvento.PUBLICO,
      status: StatusInscricaoEvento.CONFIRMADA,
      visitanteMembroId: null,
      membroId: null,
    });

    // Existing visitante with same E.164 phone
    tx.membro.findMany.mockResolvedValue([
      {
        id: 'vis-existing',
        whatsapp: '11988887777',
      },
    ]);

    const res = await service.converterEmVisitante(
      tenantId,
      eventoId,
      'insc-pub-1',
      adminUser,
      '127.0.0.1',
    );

    expect('createdNewVisitor' in res ? res.createdNewVisitor : undefined).toBe(false);
    expect(res.membroId).toBe('vis-existing');
    expect(tx.membro.create).not.toHaveBeenCalled();
    expect(tx.eventoInscricao.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'insc-pub-1' },
        data: expect.objectContaining({ visitanteMembroId: 'vis-existing' }),
      }),
    );
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('lança NotFoundException quando inscrição não existe no check-in', async () => {
    const { service, prisma } = buildMocks();
    prisma.eventoInscricao.findFirst.mockResolvedValue(null);

    await expect(
      service.realizarCheckin(
        tenantId,
        eventoId,
        { codigoConfirmacao: 'EVT-NOPE' },
        adminUser,
      ),
    ).rejects.toThrow(NotFoundException);
  });

  describe('Inscrição Assistida de Membros sem Login (IMP-020)', () => {
    it('lista membros ativos disponíveis excluindo inscritos e oculta contatos para BASIC líder em MINISTERIO', async () => {
      const { service, prisma } = buildMocks({
        plano: Plano.BASICO,
        evento: {
          id: eventoId,
          tenantId,
          tipo: EventoTipo.MINISTERIO,
          status: StatusEvento.AGENDADO,
          aceitaInscricao: true,
        },
      });
      prisma.eventoMinisterio.findFirst.mockResolvedValue({ eventoId });
      prisma.eventoInscricao.findMany.mockResolvedValue([
        { membroId: 'mem-ja-inscrito' },
      ]);
      prisma.client.membro.findMany.mockResolvedValue([
        {
          id: 'mem-crianca',
          nome: 'Lucas Silva',
          nomeExibicao: 'Luquinhas',
          whatsapp: '+5511999990001',
          email: 'pai@igreja.com',
          user: null,
        },
        {
          id: 'mem-outro',
          nome: 'Ana Souza',
          nomeExibicao: null,
          user: { id: 'u-ana' },
        },
      ]);

      const resBasic = await service.listarMembrosDisponiveis(
        tenantId,
        eventoId,
        { search: 'luq' },
        basicLeaderUser,
      );

      expect(resBasic).toEqual([
        {
          id: 'mem-crianca',
          nome: 'Lucas Silva',
          nomeExibicao: 'Luquinhas',
          temUsuario: false,
        },
      ]);
      expect((resBasic[0] as any).whatsapp).toBeUndefined();
      expect((resBasic[0] as any).email).toBeUndefined();
    });

    it('bloqueia busca e inscrição assistida (403) para BASIC comum e para BASIC líder em evento GERAL', async () => {
      const { service, prisma } = buildMocks({
        plano: Plano.BASICO,
        evento: {
          id: eventoId,
          tenantId,
          tipo: EventoTipo.GERAL,
          status: StatusEvento.AGENDADO,
          aceitaInscricao: true,
        },
      });
      // Mesmo se o líder de recepção estiver vinculado a evento GERAL, resolveAssistedRegistrationAccess retorna false
      prisma.eventoMinisterio.findFirst.mockResolvedValue(null);

      await expect(
        service.listarMembrosDisponiveis(tenantId, eventoId, {}, basicLeaderUser),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.inscreverMembroAssistido(
          tenantId,
          eventoId,
          { membroId: 'mem-1' },
          basicLeaderUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('inscreve membro ativo sem User gerando código EVT-XXXX e respeitando limiteVagas/duplicidade', async () => {
      const { service, prisma, tx } = buildMocks({
        plano: Plano.BASICO,
        evento: {
          id: eventoId,
          tenantId,
          tipo: EventoTipo.GERAL,
          status: StatusEvento.AGENDADO,
          aceitaInscricao: true,
          limiteVagas: 10,
        },
      });
      prisma.client.membro.findFirst.mockResolvedValue({
        id: 'mem-idoso',
        nome: 'Dona Maria',
        email: null,
        whatsapp: null,
        user: null,
      });

      const res = await service.inscreverMembroAssistido(
        tenantId,
        eventoId,
        { membroId: 'mem-idoso' },
        adminUser,
      );

      expect(res.inscricao.codigoConfirmacao).toMatch(/^EVT-/);
      expect(tx.eventoInscricao.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId,
            eventoId,
            membroId: 'mem-idoso',
            userId: null,
            origem: OrigemInscricaoEvento.MEMBRO,
            status: StatusInscricaoEvento.CONFIRMADA,
          }),
        }),
      );

      // Duplicidade
      tx.eventoInscricao.findFirst.mockResolvedValueOnce({ id: 'insc-existente' });
      await expect(
        service.inscreverMembroAssistido(
          tenantId,
          eventoId,
          { membroId: 'mem-idoso' },
          adminUser,
        ),
      ).rejects.toThrow(ConflictException);

      // Lotação
      tx.eventoInscricao.count.mockResolvedValueOnce(10);
      await expect(
        service.inscreverMembroAssistido(
          tenantId,
          eventoId,
          { membroId: 'mem-idoso' },
          adminUser,
        ),
      ).rejects.toThrow(ConflictException);
    });
  });
});
