import { MinistryRole, Plano, Role } from '@prisma/client';
import request from 'supertest';
import { E2eTenantContext, E2eTestHarness, E2eUserSession } from './helpers/e2e-test-context';

describe('Escalas, Liderança Contextual e Conflitos (e2e)', () => {
  const harness = new E2eTestHarness();
  let ctx: E2eTenantContext;
  let leaderSession: E2eUserSession;
  let ministerioAId: string;
  let ministerioBId: string;
  let funcaoA1Id: string;
  let funcaoA2Id: string;

  beforeAll(async () => {
    await harness.init();
    ctx = await harness.createTenantWithSessions({
      suitePrefix: 'escalas',
      plano: Plano.PROFISSIONAL,
    });

    const minARes = await request(harness.server)
      .post('/api/ministerios')
      .set('Cookie', ctx.admin.cookie)
      .send({ nome: 'Louvor E2E', usaEscalas: true, funcoes: ['Vocal', 'Teclado'] })
      .expect(201);

    ministerioAId = minARes.body.id;
    const minADetail = await request(harness.server)
      .get(`/api/ministerios/${ministerioAId}`)
      .set('Cookie', ctx.admin.cookie)
      .expect(200);
    funcaoA1Id = minADetail.body.funcoes[0].id;
    funcaoA2Id = minADetail.body.funcoes[1].id;

    const minBRes = await request(harness.server)
      .post('/api/ministerios')
      .set('Cookie', ctx.admin.cookie)
      .send({ nome: 'Mídia E2E', usaEscalas: true, funcoes: ['Projeção'] })
      .expect(201);
    ministerioBId = minBRes.body.id;

    leaderSession = await harness.createMemberUserSession(ctx.tenantId, ctx.slug, 'lider', {
      role: Role.BASIC,
      ministryLeader: { ministerioId: ministerioAId, ministryRole: MinistryRole.LEADER },
    });

    await request(harness.server)
      .post(`/api/ministerios/${ministerioAId}/membros`)
      .set('Cookie', ctx.admin.cookie)
      .send({ membroId: ctx.basic.memberId, role: 'MEMBER', podeSerEscalado: true })
      .expect(201);
  });

  afterAll(async () => {
    await harness.close();
  });

  it('BASIC lider gerencia escala do proprio ministerio, e bloqueado em outro ministerio (403) e membro confirma presenca', async () => {
    const escalaRes = await request(harness.server)
      .post('/api/escalas')
      .set('Cookie', leaderSession.cookie)
      .send({
        mes: 12,
        ano: 2026,
        ministerioId: ministerioAId,
        modoCriacao: 'DIAS_SEMANA',
        diasSemana: [0],
      })
      .expect(201);

    const escalaId = escalaRes.body.id;
    const detailRes = await request(harness.server)
      .get(`/api/escalas/${escalaId}`)
      .set('Cookie', leaderSession.cookie)
      .expect(200);
    const diaId = detailRes.body.dias[0].id;

    // Bloqueio cruzado entre ministérios
    await request(harness.server)
      .post('/api/escalas')
      .set('Cookie', leaderSession.cookie)
      .send({
        mes: 12,
        ano: 2026,
        ministerioId: ministerioBId,
        modoCriacao: 'DIAS_SEMANA',
        diasSemana: [0],
      })
      .expect(403);

    // Aloca membro na funcao 1
    const itemRes = await request(harness.server)
      .post(`/api/escalas/dias/${diaId}/itens`)
      .set('Cookie', leaderSession.cookie)
      .send({
        escalaDiaId: diaId,
        membroId: ctx.basic.memberId,
        ministerioFuncaoId: funcaoA1Id,
      })
      .expect(201);

    const itemId = itemRes.body.id;

    // Conflito no mesmo dia em outra funcao sem confirmarAvisos -> 409
    await request(harness.server)
      .post(`/api/escalas/dias/${diaId}/itens`)
      .set('Cookie', leaderSession.cookie)
      .send({
        escalaDiaId: diaId,
        membroId: ctx.basic.memberId,
        ministerioFuncaoId: funcaoA2Id,
      })
      .expect(409);

    // Publica escala para o membro confirmar presença
    await request(harness.server)
      .patch(`/api/escalas/${escalaId}`)
      .set('Cookie', leaderSession.cookie)
      .send({ status: 'PUBLICADA' })
      .expect(200);

    await request(harness.server)
      .patch(`/api/escalas/itens/${itemId}/confirmar`)
      .set('Cookie', ctx.basic.cookie)
      .send({ statusConfirmacao: 'CONFIRMADO' })
      .expect(200);
  });
});
