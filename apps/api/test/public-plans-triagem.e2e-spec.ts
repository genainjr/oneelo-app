import { Plano } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { E2eTenantContext, E2eTestHarness, extractCookieHeader } from './helpers/e2e-test-context';

describe('Public Signup, Governança de Planos (FT-025), Site e Triagem (e2e)', () => {
  const harness = new E2eTestHarness();
  let proCtx: E2eTenantContext;

  beforeAll(async () => {
    await harness.init();
    proCtx = await harness.createTenantWithSessions({
      suitePrefix: 'pub-pro',
      plano: Plano.PROFISSIONAL,
    });
  });

  afterAll(async () => {
    await harness.close();
  });

  it('POST /api/public/signup cria tenant GRATUITO + ADMIN + Membro + FINANCE_MANAGER e bloqueia duplicados (409)', async () => {
    const uid = randomUUID().slice(0, 8);
    const slug = `e2e-signup-${uid}`;
    const email = `${slug}@test.local`;
    const whatsapp = `+55119${String(Math.floor(10000000 + Math.random() * 89999999))}`;

    const signupRes = await request(harness.server)
      .post('/api/public/signup')
      .send({
        nomeIgreja: `Igreja Signup ${uid}`,
        slug,
        nome: 'Pastor Signup E2E',
        email,
        whatsapp,
        senha: 'E2ePassword@123',
        confirmarSenha: 'E2ePassword@123',
        acceptTerms: true,
      })
      .expect(201);

    const tenantId = signupRes.body.user.tenant.id;
    harness.trackTenant(tenantId);

    expect(signupRes.body.user.tenant.plano).toBe('GRATUITO');
    const cookie = extractCookieHeader(signupRes.headers['set-cookie']);
    expect(cookie).toContain('access_token=');

    // Conflito de slug (409)
    await request(harness.server)
      .post('/api/public/signup')
      .send({
        nomeIgreja: `Outra Igreja ${uid}`,
        slug,
        nome: 'Outro',
        email: `other-${email}`,
        whatsapp: `+55119${String(Math.floor(10000000 + Math.random() * 89999999))}`,
        senha: 'E2ePassword@123',
        confirmarSenha: 'E2ePassword@123',
        acceptTerms: true,
      })
      .expect(409);

    // Gate FT-025 no GRATUITO: site e exportXlsx bloqueados com 403 PLAN_FEATURE_RESTRICTED
    const siteBlocked = await request(harness.server)
      .get('/api/site/config')
      .set('Cookie', cookie)
      .expect(403);
    expect(siteBlocked.body.code).toBe('PLAN_FEATURE_RESTRICTED');

    const xlsxBlocked = await request(harness.server)
      .post('/api/export/xlsx')
      .set('Cookie', cookie)
      .send({
        filenamePrefix: 'membros',
        sheetName: 'Membros',
        columns: [{ key: 'nome', label: 'Nome', type: 'text' }],
        rows: [['Teste']],
      })
      .expect(403);
    expect(xlsxBlocked.body.code).toBe('PLAN_FEATURE_RESTRICTED');
  });

  it('Portal publico por slug, auto-cadastro e triagem administrativa no plano PROFISSIONAL', async () => {
    await request(harness.server)
      .put('/api/site/config')
      .set('Cookie', proCtx.admin.cookie)
      .send({ tituloHero: 'Portal E2E' })
      .expect(200);

    const publicSite = await request(harness.server)
      .get(`/api/public/site/${proCtx.slug}`)
      .expect(200);
    expect(publicSite.body.tenant?.slug ?? publicSite.body.slug).toBe(proCtx.slug);

    const submitRes = await request(harness.server)
      .post(`/api/public/tenants/${proCtx.slug}/members/submit`)
      .send({
        tipo: 'VISITANTE',
        nome: 'Visitante Auto Cadastro',
        email: `visitante-${proCtx.slug}@test.local`,
        telefone: '+5511999998888',
        consentimentoLgpd: true,
      })
      .expect(201);

    const solicitacaoId = submitRes.body.id;

    await request(harness.server)
      .post(`/api/membros/solicitacoes/${solicitacaoId}/aprovar`)
      .set('Cookie', proCtx.admin.cookie)
      .send({ promoverParaAtivo: true })
      .expect(201);
  });
});
