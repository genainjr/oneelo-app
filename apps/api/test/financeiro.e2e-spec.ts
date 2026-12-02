import { FinanceRole, Plano, Role } from '@prisma/client';
import request from 'supertest';
import { E2eTenantContext, E2eTestHarness, E2eUserSession } from './helpers/e2e-test-context';

describe('Financeiro, Papéis Financeiros e Gate de Plano (e2e)', () => {
  const harness = new E2eTestHarness();
  let ctxA: E2eTenantContext;
  let ctxB: E2eTenantContext;
  let freeCtx: E2eTenantContext;
  let manager: E2eUserSession;
  let approver: E2eUserSession;
  let operator: E2eUserSession;
  let viewer: E2eUserSession;

  beforeAll(async () => {
    await harness.init();
    ctxA = await harness.createTenantWithSessions({
      suitePrefix: 'fin-a',
      plano: Plano.BASICO,
    });
    ctxB = await harness.createTenantWithSessions({
      suitePrefix: 'fin-b',
      plano: Plano.BASICO,
    });
    freeCtx = await harness.createTenantWithSessions({
      suitePrefix: 'fin-free',
      plano: Plano.GRATUITO,
    });

    manager = await harness.createMemberUserSession(ctxA.tenantId, ctxA.slug, 'fin-mgr', {
      role: Role.BASIC,
      financeRole: FinanceRole.FINANCE_MANAGER,
    });
    approver = await harness.createMemberUserSession(ctxA.tenantId, ctxA.slug, 'fin-app', {
      role: Role.BASIC,
      financeRole: FinanceRole.FINANCE_APPROVER,
    });
    operator = await harness.createMemberUserSession(ctxA.tenantId, ctxA.slug, 'fin-opr', {
      role: Role.BASIC,
      financeRole: FinanceRole.FINANCE_OPERATOR,
    });
    viewer = await harness.createMemberUserSession(ctxA.tenantId, ctxA.slug, 'fin-vw', {
      role: Role.BASIC,
      financeRole: FinanceRole.FINANCE_VIEWER,
    });
  });

  afterAll(async () => {
    await harness.close();
  });

  it('Plano GRATUITO bloqueia modulo financeiro com 403 PLAN_FEATURE_RESTRICTED', async () => {
    const res = await request(harness.server)
      .get('/api/financeiro/accounts')
      .set('Cookie', freeCtx.admin.cookie)
      .expect(403);

    expect(res.body.code).toBe('PLAN_FEATURE_RESTRICTED');
  });

  it('Papéis financeiros (MANAGER/APPROVER/OPERATOR/VIEWER) vs sem permissao e isolamento multi-tenant', async () => {
    // BASIC sem permissão financeira é bloqueado
    await request(harness.server)
      .get('/api/financeiro/accounts')
      .set('Cookie', ctxA.basic.cookie)
      .expect(403);

    // MANAGER cria conta e categoria
    const accRes = await request(harness.server)
      .post('/api/financeiro/accounts')
      .set('Cookie', manager.cookie)
      .send({ name: 'Conta Principal E2E', type: 'BANK' })
      .expect(201);
    const accountId = accRes.body.id;

    const catRes = await request(harness.server)
      .post('/api/financeiro/categories')
      .set('Cookie', manager.cookie)
      .send({ name: 'Dízimos E2E', type: 'INCOME' })
      .expect(201);
    const categoryId = catRes.body.id;

    // VIEWER pode ler contas/lançamentos, mas não pode criar conta nem lançamento
    await request(harness.server)
      .get('/api/financeiro/accounts')
      .set('Cookie', viewer.cookie)
      .expect(200);

    await request(harness.server)
      .post('/api/financeiro/accounts')
      .set('Cookie', viewer.cookie)
      .send({ name: 'Bloqueada', type: 'CASH' })
      .expect(403);

    // OPERATOR pode criar lançamento
    const txRes = await request(harness.server)
      .post('/api/financeiro/transactions')
      .set('Cookie', operator.cookie)
      .send({
        type: 'INCOME',
        description: 'Oferta E2E',
        amount: 150.5,
        date: '2026-12-01',
        accountId,
        categoryId,
      })
      .expect(201);

    // APPROVER consegue consultar lançamentos e resumo
    await request(harness.server)
      .get('/api/financeiro/summary')
      .set('Cookie', approver.cookie)
      .expect(200);

    // Tenant B não enxerga lançamento do Tenant A
    const tenantBViewer = await harness.createMemberUserSession(
      ctxB.tenantId,
      ctxB.slug,
      'fin-b-vw',
      { role: Role.BASIC, financeRole: FinanceRole.FINANCE_VIEWER },
    );
    const tenantBList = await request(harness.server)
      .get('/api/financeiro/transactions')
      .set('Cookie', tenantBViewer.cookie)
      .expect(200);

    expect(Array.isArray(tenantBList.body.items ?? tenantBList.body)).toBe(true);
    const itemsB = tenantBList.body.items ?? tenantBList.body;
    expect(itemsB.some((t: any) => t.id === txRes.body.id)).toBe(false);
  });
});
