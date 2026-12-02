import { test, expect } from '@playwright/test';
import { loadE2eSession, loginViaUi } from './helpers/auth-session';

test.describe('Dashboard & RBAC Smoke @smoke @rbac', () => {
  test('ADMIN navega pelas rotas criticas sem erro 500 @smoke', async ({ page }) => {
    const session = loadE2eSession();
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
    });

    await loginViaUi(page, session.admin);
    await expect(page).toHaveURL(/\/dashboard/);

    for (const route of ['/membros', '/ministerios', '/escalas', '/agenda']) {
      await page.goto(route);
      await expect(page).toHaveURL(new RegExp(route));
      await expect(page.locator('main')).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test('BASIC e redirecionado para /personal-panel ao tentar acessar rotas administrativas @rbac', async ({
    page,
  }) => {
    const session = loadE2eSession();
    await loginViaUi(page, session.basic);
    await expect(page).toHaveURL(/\/personal-panel/);

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/personal-panel/);

    await page.goto('/membros');
    await expect(page).toHaveURL(/\/personal-panel/);
  });
});
