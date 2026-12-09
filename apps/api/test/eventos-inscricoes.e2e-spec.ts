import { Plano } from '@prisma/client';
import request from 'supertest';
import { E2eTenantContext, E2eTestHarness } from './helpers/e2e-test-context';

describe('Eventos - Inscrições, Check-in & Site Público (e2e)', () => {
  const harness = new E2eTestHarness();
  let proCtx: E2eTenantContext;
  let basicCtx: E2eTenantContext;
  let freeCtx: E2eTenantContext;
  let otherProCtx: E2eTenantContext;

  const futureDate = new Date(Date.now() + 5 * 86_400_000).toISOString();

  beforeAll(async () => {
    await harness.init();
    proCtx = await harness.createTenantWithSessions({
      suitePrefix: 'evinsc-pro',
      plano: Plano.PROFISSIONAL,
    });
    basicCtx = await harness.createTenantWithSessions({
      suitePrefix: 'evinsc-bas',
      plano: Plano.BASICO,
    });
    freeCtx = await harness.createTenantWithSessions({
      suitePrefix: 'evinsc-free',
      plano: Plano.GRATUITO,
    });
    otherProCtx = await harness.createTenantWithSessions({
      suitePrefix: 'evinsc-other',
      plano: Plano.PROFISSIONAL,
    });
  });

  afterAll(async () => {
    await harness.close();
  });

  it('aplica governança de planos (GRATUITO bloqueado, BASICO interno, PROFISSIONAL público apenas GERAL)', async () => {
    const freeRes = await request(harness.server)
      .post('/api/eventos')
      .set('Cookie', freeCtx.admin.cookie)
      .send({
        titulo: 'Evento Gratuito Bloqueado',
        dataInicio: futureDate,
        tipo: 'GERAL',
        aceitaInscricao: true,
      })
      .expect(403);
    expect(freeRes.body.code).toBe('PLAN_FEATURE_RESTRICTED');

    const basicPublicRes = await request(harness.server)
      .post('/api/eventos')
      .set('Cookie', basicCtx.admin.cookie)
      .send({
        titulo: 'Evento Basico Publico Bloqueado',
        dataInicio: futureDate,
        tipo: 'GERAL',
        aceitaInscricao: true,
        permitirInscricaoPublica: true,
      })
      .expect(403);
    expect(basicPublicRes.body.code).toBe('PLAN_FEATURE_RESTRICTED');

    const basicInternalRes = await request(harness.server)
      .post('/api/eventos')
      .set('Cookie', basicCtx.admin.cookie)
      .send({
        titulo: 'Culto Basico Interno',
        dataInicio: futureDate,
        tipo: 'GERAL',
        aceitaInscricao: true,
      })
      .expect(201);

    await request(harness.server)
      .post(`/api/eventos/${basicInternalRes.body.id}/inscricoes`)
      .set('Cookie', basicCtx.basic.cookie)
      .expect(201);

    await request(harness.server)
      .post('/api/eventos')
      .set('Cookie', proCtx.admin.cookie)
      .send({
        titulo: 'Ministerio Publico Invalido',
        dataInicio: futureDate,
        tipo: 'MINISTERIO',
        aceitaInscricao: true,
        permitirInscricaoPublica: true,
      })
      .expect(400);
  });

  it('garante trava de concorrência (limiteVagas: 1), reabertura no cancelamento e fluxo familiar', async () => {
    const evRes = await request(harness.server)
      .post('/api/eventos')
      .set('Cookie', proCtx.admin.cookie)
      .send({
        titulo: 'Conferência Concorrida E2E',
        dataInicio: futureDate,
        tipo: 'GERAL',
        aceitaInscricao: true,
        permitirInscricaoPublica: true,
        limiteVagas: 1,
        exigirCheckin: true,
      })
      .expect(201);

    const eventoId = evRes.body.id;

    // 1. Concorrência: 2 inscrições simultâneas para 1 vaga
    const [r1, r2] = await Promise.all([
      request(harness.server)
        .post(`/api/public/site/${proCtx.slug}/eventos/${eventoId}/inscricoes`)
        .send({
          nome: 'Primeiro Participante',
          whatsapp: '(11) 99999-1001',
        }),
      request(harness.server)
        .post(`/api/public/site/${proCtx.slug}/eventos/${eventoId}/inscricoes`)
        .send({
          nome: 'Segundo Participante',
          whatsapp: '(11) 99999-1002',
        }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
    const winner = r1.status === 201 ? r1 : r2;
    const loser = r1.status === 409 ? r1 : r2;
    expect(loser.body.code).toBe('EVENT_CAPACITY_FULL');

    const winnerToken = winner.body.ticket.ticketToken;

    // 2. Autocancelamento com WhatsApp errado -> 403
    const wrongPhone =
      winner.body.ticket.nome === 'Primeiro Participante'
        ? '(11) 99999-1002'
        : '(11) 99999-1001';
    const rightPhone =
      winner.body.ticket.nome === 'Primeiro Participante'
        ? '(11) 99999-1001'
        : '(11) 99999-1002';

    await request(harness.server)
      .delete(
        `/api/public/site/${proCtx.slug}/eventos/${eventoId}/ingresso/${winnerToken}`,
      )
      .send({ whatsapp: wrongPhone })
      .expect(403);

    // 3. Autocancelamento com WhatsApp correto reabre a vaga
    await request(harness.server)
      .delete(
        `/api/public/site/${proCtx.slug}/eventos/${eventoId}/ingresso/${winnerToken}`,
      )
      .send({ whatsapp: rightPhone })
      .expect(200);

    // 4. Novo participante ocupa a vaga reaberta e aumenta vagas para fluxo familiar
    await request(harness.server)
      .patch(`/api/eventos/${eventoId}`)
      .set('Cookie', proCtx.admin.cookie)
      .send({ limiteVagas: 5 })
      .expect(200);

    await request(harness.server)
      .post(`/api/public/site/${proCtx.slug}/eventos/${eventoId}/inscricoes`)
      .send({
        nome: 'Pai Familia',
        whatsapp: '(11) 98888-2222',
        email: 'familia@example.com',
        desejaContatoPastoral: true,
      })
      .expect(201);

    // Familiar no mesmo WhatsApp com nome distinto -> 201
    await request(harness.server)
      .post(`/api/public/site/${proCtx.slug}/eventos/${eventoId}/inscricoes`)
      .send({
        nome: 'Filho Familia',
        whatsapp: '(11) 98888-2222',
      })
      .expect(201);

    // Mesma pessoa + mesmo WhatsApp -> 409 com existingTicket
    const dupRes = await request(harness.server)
      .post(`/api/public/site/${proCtx.slug}/eventos/${eventoId}/inscricoes`)
      .send({
        nome: 'Pai Familia',
        whatsapp: '11988882222',
      })
      .expect(409);
    expect(dupRes.body.code).toBe('DUPLICATE_EVENT_REGISTRATION');
    expect(dupRes.body.existingTicket?.ticketToken).toBeTruthy();

    // Resgate encontra ingresso
    const lookupRes = await request(harness.server)
      .post(`/api/public/site/${proCtx.slug}/eventos/${eventoId}/ingressos/consultar`)
      .send({
        whatsapp: '11988882222',
        identificador: 'Pai',
      })
      .expect(201);
    expect(lookupRes.body.tickets).toHaveLength(1);
  });

  it('aplica RBAC com mascaramento LGPD para líder de Recepção, check-in anti-reuso e conversão em visitante', async () => {
    // Cria ministério de Recepção e vincula o membro BASIC como LEADER
    const minRes = await request(harness.server)
      .post('/api/ministerios')
      .set('Cookie', proCtx.admin.cookie)
      .send({ nome: 'Recepção E2E', usaEscalas: true, funcoes: ['Boas-vindas'] })
      .expect(201);

    expect(proCtx.basic.memberId).toBeTruthy();

    await harness.prisma.ministerioMembro.create({
      data: {
        ministerioId: minRes.body.id,
        membroId: proCtx.basic.memberId!,
        role: 'LEADER',
      },
    });

    const evRes = await request(harness.server)
      .post('/api/eventos')
      .set('Cookie', proCtx.admin.cookie)
      .send({
        titulo: 'Encontro Geral com Recepção',
        dataInicio: futureDate,
        tipo: 'GERAL',
        ministerioIds: [minRes.body.id],
        aceitaInscricao: true,
        permitirInscricaoPublica: true,
        exigirCheckin: true,
      })
      .expect(201);

    const eventoId = evRes.body.id;

    const regRes = await request(harness.server)
      .post(`/api/public/site/${proCtx.slug}/eventos/${eventoId}/inscricoes`)
      .send({
        nome: 'Visitante Joana',
        whatsapp: '(11) 97777-3333',
        email: 'joana.visitante@example.com',
        desejaContatoPastoral: true,
      })
      .expect(201);

    const codigo = regRes.body.ticket.codigoConfirmacao;
    const inscricaoId = regRes.body.ticket.id;

    // BASIC líder da Recepção vê lista mascarada (LGPD) e realiza check-in
    const leaderList = await request(harness.server)
      .get(`/api/eventos/${eventoId}/inscricoes`)
      .set('Cookie', proCtx.basic.cookie)
      .expect(200);
    expect(leaderList.body.contactsMasked).toBe(true);
    expect(leaderList.body.inscricoes[0].whatsapp).toContain('3333');
    expect(leaderList.body.inscricoes[0].whatsapp).not.toBe('+5511977773333');
    expect(leaderList.body.inscricoes[0].email).toContain('•••');

    const checkin1 = await request(harness.server)
      .post(`/api/eventos/${eventoId}/checkin`)
      .set('Cookie', proCtx.basic.cookie)
      .send({ codigoConfirmacao: codigo })
      .expect(201);
    expect(checkin1.body.alreadyCheckedIn).toBe(false);

    // Check-in duplicado alerta anti-reuso
    const checkin2 = await request(harness.server)
      .post(`/api/eventos/${eventoId}/checkin`)
      .set('Cookie', proCtx.basic.cookie)
      .send({ codigoConfirmacao: codigo })
      .expect(201);
    expect(checkin2.body.alreadyCheckedIn).toBe(true);

    // BASIC não pode converter em visitante
    await request(harness.server)
      .post(`/api/eventos/${eventoId}/inscricoes/${inscricaoId}/converter-visitante`)
      .set('Cookie', proCtx.basic.cookie)
      .expect(403);

    // ADMIN vê dados completos e converte em visitante
    const adminList = await request(harness.server)
      .get(`/api/eventos/${eventoId}/inscricoes`)
      .set('Cookie', proCtx.admin.cookie)
      .expect(200);
    expect(adminList.body.contactsMasked).toBe(false);
    expect(adminList.body.inscricoes[0].whatsapp).toBe('+5511977773333');

    const convRes = await request(harness.server)
      .post(`/api/eventos/${eventoId}/inscricoes/${inscricaoId}/converter-visitante`)
      .set('Cookie', proCtx.admin.cookie)
      .expect(201);
    expect(convRes.body.membroId).toBeTruthy();

    // Tenant B isolado
    await request(harness.server)
      .get(`/api/eventos/${eventoId}/inscricoes`)
      .set('Cookie', otherProCtx.admin.cookie)
      .expect(404);
  });

  it('permite inscrição assistida de membro sem login e aplica RBAC estrito entre ADMIN, BASIC líder e BASIC comum (IMP-020)', async () => {
    const memberNoLogin = await harness.prisma.membro.create({
      data: {
        tenantId: basicCtx.tenantId,
        nome: 'Criança Sem App E2E',
        whatsapp: '+5511966665555',
        status: 'ATIVO',
      },
    });

    const minRes = await request(harness.server)
      .post('/api/ministerios')
      .set('Cookie', basicCtx.admin.cookie)
      .send({ nome: 'Infantil E2E', usaEscalas: false })
      .expect(201);

    await harness.prisma.ministerioMembro.create({
      data: {
        ministerioId: minRes.body.id,
        membroId: basicCtx.basic.memberId!,
        role: 'LEADER',
      },
    });

    const evGeral = await request(harness.server)
      .post('/api/eventos')
      .set('Cookie', basicCtx.admin.cookie)
      .send({
        titulo: 'Culto Geral Assistido E2E',
        dataInicio: futureDate,
        tipo: 'GERAL',
        ministerioIds: [minRes.body.id],
        aceitaInscricao: true,
        notificarMembros: true,
      })
      .expect(201);

    const evMin = await request(harness.server)
      .post('/api/eventos')
      .set('Cookie', basicCtx.admin.cookie)
      .send({
        titulo: 'Encontro Infantil E2E',
        dataInicio: futureDate,
        tipo: 'MINISTERIO',
        ministerioIds: [minRes.body.id],
        aceitaInscricao: true,
      })
      .expect(201);

    // BASIC líder vinculado em evento GERAL não pode buscar membros nem fazer inscrição assistida
    await request(harness.server)
      .get(`/api/eventos/${evGeral.body.id}/membros-disponiveis`)
      .set('Cookie', basicCtx.basic.cookie)
      .expect(403);

    await request(harness.server)
      .post(`/api/eventos/${evGeral.body.id}/inscricoes/assistida`)
      .set('Cookie', basicCtx.basic.cookie)
      .send({ membroId: memberNoLogin.id })
      .expect(403);

    // ADMIN pode buscar e inscrever em evento GERAL
    const adminAvail = await request(harness.server)
      .get(`/api/eventos/${evGeral.body.id}/membros-disponiveis?search=Crianca`)
      .set('Cookie', basicCtx.admin.cookie)
      .expect(200);
    expect(adminAvail.body.some((m: any) => m.id === memberNoLogin.id)).toBe(true);

    const assistGeral = await request(harness.server)
      .post(`/api/eventos/${evGeral.body.id}/inscricoes/assistida`)
      .set('Cookie', basicCtx.admin.cookie)
      .send({ membroId: memberNoLogin.id })
      .expect(201);
    expect(assistGeral.body.inscricao.codigoConfirmacao).toMatch(/^EVT-/);

    // BASIC líder de ministério vinculado em evento MINISTERIO busca sem PII e inscreve
    const leaderAvail = await request(harness.server)
      .get(`/api/eventos/${evMin.body.id}/membros-disponiveis?search=Crianca`)
      .set('Cookie', basicCtx.basic.cookie)
      .expect(200);
    const foundLeader = leaderAvail.body.find((m: any) => m.id === memberNoLogin.id);
    expect(foundLeader).toBeTruthy();
    expect(foundLeader.whatsapp).toBeUndefined();

    const assistMin = await request(harness.server)
      .post(`/api/eventos/${evMin.body.id}/inscricoes/assistida`)
      .set('Cookie', basicCtx.basic.cookie)
      .send({ membroId: memberNoLogin.id })
      .expect(201);

    // Check-in do código gerado funciona normalmente
    const checkin = await request(harness.server)
      .post(`/api/eventos/${evMin.body.id}/checkin`)
      .set('Cookie', basicCtx.basic.cookie)
      .send({ codigoConfirmacao: assistMin.body.inscricao.codigoConfirmacao })
      .expect(201);
    expect(checkin.body.alreadyCheckedIn).toBe(false);
  });
});
