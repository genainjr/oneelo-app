import { Plano } from '@prisma/client';
import request from 'supertest';
import { E2eTenantContext, E2eTestHarness } from './helpers/e2e-test-context';

describe('Eventos, Ministérios & Plano Gratuito (e2e)', () => {
  const harness = new E2eTestHarness();
  let ctxA: E2eTenantContext;
  let ctxB: E2eTenantContext;
  let freeCtx: E2eTenantContext;

  beforeAll(async () => {
    await harness.init();
    ctxA = await harness.createTenantWithSessions({
      suitePrefix: 'evmin-a',
      plano: Plano.PROFISSIONAL,
    });
    ctxB = await harness.createTenantWithSessions({
      suitePrefix: 'evmin-b',
      plano: Plano.PROFISSIONAL,
    });
    freeCtx = await harness.createTenantWithSessions({
      suitePrefix: 'evmin-free',
      plano: Plano.GRATUITO,
    });
  });

  afterAll(async () => {
    await harness.close();
  });

  it('CRUD de ministerios e eventos, cancelamento e isolamento multi-tenant', async () => {
    const minRes = await request(harness.server)
      .post('/api/ministerios')
      .set('Cookie', ctxA.admin.cookie)
      .send({ nome: 'Intercessão E2E', usaEscalas: true, funcoes: ['Oração'] })
      .expect(201);

    const minId = minRes.body.id;

    // BASIC sem liderança não vê nem edita ministério
    await request(harness.server)
      .get(`/api/ministerios/${minId}`)
      .set('Cookie', ctxA.basic.cookie)
      .expect(403);

    // Tenant B não acessa ministério do Tenant A
    await request(harness.server)
      .get(`/api/ministerios/${minId}`)
      .set('Cookie', ctxB.admin.cookie)
      .expect(404);

    // Criar evento e cancelar
    const futureDate = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const evRes = await request(harness.server)
      .post('/api/eventos')
      .set('Cookie', ctxA.staff.cookie)
      .send({
        titulo: 'Culto E2E',
        dataInicio: futureDate,
        tipo: 'GERAL',
      })
      .expect(201);

    const evId = evRes.body.id;

    await request(harness.server)
      .patch(`/api/eventos/${evId}`)
      .set('Cookie', ctxA.admin.cookie)
      .send({ status: 'CANCELADO' })
      .expect(200);

    await request(harness.server)
      .get(`/api/eventos/${evId}`)
      .set('Cookie', ctxB.admin.cookie)
      .expect(404);
  });

  it('Plano GRATUITO bloqueia criacao do 4o ministerio ativo (maxActiveMinistries: 3)', async () => {
    for (let i = 1; i <= 3; i++) {
      await request(harness.server)
        .post('/api/ministerios')
        .set('Cookie', freeCtx.admin.cookie)
        .send({ nome: `Min Gratuito ${i}` })
        .expect(201);
    }

    const blocked = await request(harness.server)
      .post('/api/ministerios')
      .set('Cookie', freeCtx.admin.cookie)
      .send({ nome: 'Min Gratuito 4' })
      .expect(403);

    expect(blocked.body.code).toBe('PLAN_LIMIT_REACHED');
  });
});
