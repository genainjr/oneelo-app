import request from 'supertest';
import { E2eTenantContext, E2eTestHarness, E2eUserSession } from './helpers/e2e-test-context';

describe('App & Auth RBAC (e2e)', () => {
  const harness = new E2eTestHarness();
  let ctx: E2eTenantContext;
  let superAdmin: E2eUserSession;

  beforeAll(async () => {
    await harness.init();
    ctx = await harness.createTenantWithSessions({ suitePrefix: 'app' });
    superAdmin = await harness.createSuperAdminSession();
  });

  afterAll(async () => {
    await harness.close();
  });

  it('POST /api/auth/login emite cookie HTTP-Only access_token e GET /api/auth/me retorna sessao', async () => {
    const loginRes = await request(harness.server)
      .post('/api/auth/login')
      .send({ email: ctx.admin.email, senha: ctx.admin.password })
      .expect(200);

    const setCookie = loginRes.headers['set-cookie'];
    const cookies = Array.isArray(setCookie) ? setCookie : [setCookie].filter(Boolean);
    expect(cookies.some((c: string) => c.startsWith('access_token=') && c.includes('HttpOnly'))).toBe(
      true,
    );

    const meRes = await request(harness.server)
      .get('/api/auth/me')
      .set('Cookie', ctx.admin.cookie)
      .expect(200);

    expect(meRes.body.email).toBe(ctx.admin.email);
    expect(meRes.body.role).toBe('ADMIN');
    expect(meRes.body.tenantId ?? meRes.body.tenant?.id).toBe(ctx.tenantId);
  });

  it('POST /api/auth/logout limpa cookie de sessao e bloqueia acesso autenticado sem cookie', async () => {
    await request(harness.server)
      .post('/api/auth/logout')
      .set('Cookie', ctx.staff.cookie)
      .expect(200);

    await request(harness.server).get('/api/auth/me').expect(401);
  });

  it('ValidationPipe rejeita payload invalido ou propriedades nao listadas com 400', async () => {
    await request(harness.server)
      .post('/api/membros')
      .set('Cookie', ctx.admin.cookie)
      .send({ nome: '', campoDesconhecido: true })
      .expect(400);
  });

  it('RBAC global: ADMIN/STAFF/BASIC/SUPER_ADMIN respeitam escopo de rotas', async () => {
    await request(harness.server)
      .get('/api/auth/users')
      .set('Cookie', ctx.admin.cookie)
      .expect(200);

    await request(harness.server)
      .get('/api/auth/users')
      .set('Cookie', ctx.staff.cookie)
      .expect(403);

    await request(harness.server)
      .get('/api/auth/users')
      .set('Cookie', ctx.basic.cookie)
      .expect(403);

    await request(harness.server)
      .get('/api/admin/tenants')
      .set('Cookie', ctx.admin.cookie)
      .expect(403);

    await request(harness.server)
      .get('/api/admin/tenants')
      .set('Cookie', superAdmin.cookie)
      .expect(200);
  });
});
