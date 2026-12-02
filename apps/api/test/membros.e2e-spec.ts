import { Plano, StatusMembro } from '@prisma/client';
import request from 'supertest';
import { E2eTenantContext, E2eTestHarness } from './helpers/e2e-test-context';

describe('Membros & Isolamento Multi-Tenant (e2e)', () => {
  const harness = new E2eTestHarness();
  let ctxA: E2eTenantContext;
  let ctxB: E2eTenantContext;
  let freeCtx: E2eTenantContext;

  beforeAll(async () => {
    await harness.init();
    ctxA = await harness.createTenantWithSessions({
      suitePrefix: 'membros-a',
      plano: Plano.PROFISSIONAL,
    });
    ctxB = await harness.createTenantWithSessions({
      suitePrefix: 'membros-b',
      plano: Plano.PROFISSIONAL,
    });
    freeCtx = await harness.createTenantWithSessions({
      suitePrefix: 'membros-free',
      plano: Plano.GRATUITO,
    });
  });

  afterAll(async () => {
    await harness.close();
  });

  it('ADMIN/STAFF gerenciam membros, BASIC e bloqueado e Tenant B nao acessa Tenant A (404)', async () => {
    const createdRes = await request(harness.server)
      .post('/api/membros')
      .set('Cookie', ctxA.admin.cookie)
      .send({ nome: 'Maria E2E', email: `maria-${ctxA.slug}@test.local`, status: 'ATIVO' })
      .expect(201);

    const membroId = createdRes.body.id;

    await request(harness.server)
      .get(`/api/membros/${membroId}`)
      .set('Cookie', ctxA.staff.cookie)
      .expect(200);

    await request(harness.server)
      .post('/api/membros')
      .set('Cookie', ctxA.basic.cookie)
      .send({ nome: 'Bloqueado' })
      .expect(403);

    await request(harness.server)
      .get(`/api/membros/${membroId}`)
      .set('Cookie', ctxB.admin.cookie)
      .expect(404);

    // Soft delete + AuditLog
    await request(harness.server)
      .delete(`/api/membros/${membroId}`)
      .set('Cookie', ctxA.admin.cookie)
      .expect(200);

    await request(harness.server)
      .get(`/api/membros/${membroId}`)
      .set('Cookie', ctxA.admin.cookie)
      .expect(404);

    const logs = await harness.prisma.auditLog.findMany({
      where: { tenantId: ctxA.tenantId },
    });
    expect(logs.length).toBeGreaterThan(0);
  });

  it('Plano GRATUITO bloqueia membro ATIVO acima do limite (50), mas permite VISITANTE ilimitado', async () => {
    const existingActive = await harness.prisma.membro.count({
      where: { tenantId: freeCtx.tenantId, status: StatusMembro.ATIVO, deletedAt: null },
    });
    const toInsert = Math.max(0, 50 - existingActive);
    if (toInsert > 0) {
      await harness.prisma.membro.createMany({
        data: Array.from({ length: toInsert }, (_, i) => ({
          tenantId: freeCtx.tenantId,
          nome: `Membro Limite ${i + 1}`,
          status: StatusMembro.ATIVO,
        })),
      });
    }

    const blockedRes = await request(harness.server)
      .post('/api/membros')
      .set('Cookie', freeCtx.admin.cookie)
      .send({ nome: 'Excedente Ativo', status: 'ATIVO' })
      .expect(403);

    expect(blockedRes.body.code).toBe('PLAN_LIMIT_REACHED');

    await request(harness.server)
      .post('/api/membros')
      .set('Cookie', freeCtx.admin.cookie)
      .send({ nome: 'Visitante Livre', status: 'VISITANTE' })
      .expect(201);
  });
});
