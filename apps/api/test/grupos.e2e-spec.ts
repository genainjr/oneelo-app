import { GrupoMembroRole, Plano, Role } from '@prisma/client';
import request from 'supertest';
import { E2eTenantContext, E2eTestHarness, E2eUserSession } from './helpers/e2e-test-context';

describe('Grupos de Crescimento, Chamada 30s, Window Function & LGPD (e2e)', () => {
  const harness = new E2eTestHarness();
  let ctx: E2eTenantContext;
  let freeCtx: E2eTenantContext;
  let leaderSession: E2eUserSession;
  let grupoId: string;

  beforeAll(async () => {
    await harness.init();
    ctx = await harness.createTenantWithSessions({
      suitePrefix: 'grupos-pro',
      plano: Plano.BASICO,
    });
    freeCtx = await harness.createTenantWithSessions({
      suitePrefix: 'grupos-free',
      plano: Plano.GRATUITO,
    });

    const gRes = await request(harness.server)
      .post('/api/grupos')
      .set('Cookie', ctx.admin.cookie)
      .send({
        nome: 'Célula Central E2E',
        perfis: ['JOVENS', 'ADOLESCENTES'],
        modalidade: 'PRESENCIAL',
        diaSemana: 3,
        horario: '20:00',
        bairro: 'Centro',
        endereco: 'Rua das Flores, 100',
      })
      .expect(201);
    grupoId = gRes.body.id;

    leaderSession = await harness.createMemberUserSession(ctx.tenantId, ctx.slug, 'grp-lider', {
      role: Role.BASIC,
    });

    await request(harness.server)
      .post(`/api/grupos/${grupoId}/membros`)
      .set('Cookie', ctx.admin.cookie)
      .send({
        membroId: leaderSession.memberId,
        role: GrupoMembroRole.LEADER,
        isHost: true,
      })
      .expect(201);

    await request(harness.server)
      .post(`/api/grupos/${grupoId}/membros`)
      .set('Cookie', ctx.admin.cookie)
      .send({
        membroId: ctx.basic.memberId,
        role: GrupoMembroRole.MEMBER,
        isHost: false,
      })
      .expect(201);
  });

  afterAll(async () => {
    await harness.close();
  });

  it('Plano GRATUITO bloqueia /api/grupos/* e /api/auth/tenant/group-terminology com 403 PLAN_FEATURE_RESTRICTED', async () => {
    const res = await request(harness.server)
      .get('/api/grupos')
      .set('Cookie', freeCtx.admin.cookie)
      .expect(403);
    expect(res.body.code).toBe('PLAN_FEATURE_RESTRICTED');

    const termRes = await request(harness.server)
      .patch('/api/auth/tenant/group-terminology')
      .set('Cookie', freeCtx.admin.cookie)
      .send({ groupTerminology: 'CELULAS' })
      .expect(403);
    expect(termRes.body.code).toBe('PLAN_FEATURE_RESTRICTED');
  });

  it('BASIC lider registra chamada idempotente, dispara alerta SQL de 3+ faltas seguidas e BASIC participante respeita LGPD', async () => {
    // Ajusta entrouEm para antes dos encontros de teste
    await harness.prisma.grupoMembro.updateMany({
      where: { grupoId },
      data: { entrouEm: new Date('2026-10-01T00:00:00.000Z') },
    });

    // 3 encontros REALIZADOS com ctx.basic AUSENTE e notas pastorais sensíveis
    for (const dataEncontro of ['2026-11-04', '2026-11-11', '2026-11-18']) {
      await request(harness.server)
        .post(`/api/grupos/${grupoId}/encontros`)
        .set('Cookie', leaderSession.cookie)
        .send({
          dataEncontro,
          status: 'REALIZADO',
          tema: `Encontro ${dataEncontro}`,
          anotacoesPastorais: 'Oração confidencial do líder',
          presencas: [
            { membroId: leaderSession.memberId, status: 'PRESENTE' },
            { membroId: ctx.basic.memberId, status: 'AUSENTE' },
          ],
          visitantes:
            dataEncontro === '2026-11-18'
              ? [{ nome: 'Visitante Avulso E2E', cadastrarComoVisitante: false }]
              : [],
        })
        .expect(201);
    }

    // Reenvio idempotente na mesma data não duplica encontro
    await request(harness.server)
      .post(`/api/grupos/${grupoId}/encontros`)
      .set('Cookie', leaderSession.cookie)
      .send({
        dataEncontro: '2026-11-18',
        status: 'REALIZADO',
        tema: 'Encontro Atualizado',
        anotacoesPastorais: 'Oração confidencial atualizada',
        presencas: [
          { membroId: leaderSession.memberId, status: 'PRESENTE' },
          { membroId: ctx.basic.memberId, status: 'AUSENTE' },
        ],
      })
      .expect(201);

    // Window Function no PostgreSQL real deve apontar 3 faltas seguidas para ctx.basic
    const resumoRes = await request(harness.server)
      .get('/api/grupos/resumo-saude')
      .set('Cookie', leaderSession.cookie)
      .expect(200);

    expect(resumoRes.body.alertasAusencia).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          grupoId,
          membroId: ctx.basic.memberId,
          faltasSeguidas: 3,
        }),
      ]),
    );

    // LGPD: BASIC participante vê seu grupo em /api/grupos/meus, mas SEM anotacoesPastorais e é bloqueado em GET /api/grupos/:id
    const meusRes = await request(harness.server)
      .get('/api/grupos/meus')
      .set('Cookie', ctx.basic.cookie)
      .expect(200);

    expect(meusRes.body).toHaveLength(1);
    expect(JSON.stringify(meusRes.body)).not.toContain('Oração confidencial');

    await request(harness.server)
      .get(`/api/grupos/${grupoId}`)
      .set('Cookie', ctx.basic.cookie)
      .expect(403);
  });
});
