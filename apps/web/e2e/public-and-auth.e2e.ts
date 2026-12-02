import { test, expect } from '@playwright/test';
import { loadE2eSession, loginViaUi } from './helpers/auth-session';

test.describe('Public pages & Auth flows @smoke @public @auth', () => {
  test('renderiza /, /login e /login?igreja=<slug> sem erros @public', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.locator('body')).toBeVisible();

    await page.goto('/login');
    await expect(page.locator('form')).toBeVisible();

    const session = loadE2eSession();
    await page.goto(`/login?igreja=${session.slug}`);
    await expect(page.locator('form')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('middleware redireciona usuario anonimo de /dashboard para /login?redirect=/dashboard @auth', async ({
    page,
  }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login\?redirect=%2Fdashboard|\/login\?redirect=\/dashboard/);
  });

  test('login real redireciona ADMIN para /dashboard e BASIC para /personal-panel @auth', async ({
    browser,
  }) => {
    const session = loadE2eSession();

    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    await loginViaUi(adminPage, session.admin);
    await expect(adminPage).toHaveURL(/\/dashboard/);
    await adminCtx.close();

    const basicCtx = await browser.newContext();
    const basicPage = await basicCtx.newPage();
    await loginViaUi(basicPage, session.basic);
    await expect(basicPage).toHaveURL(/\/personal-panel/);
    await basicCtx.close();
  });
});
