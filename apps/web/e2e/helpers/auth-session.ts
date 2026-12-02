import fs from 'node:fs';
import { Page, expect } from '@playwright/test';
import { SESSION_FILE } from '../global-setup';

export interface E2eAccount {
  userId: string;
  memberId: string;
  email: string;
  password: string;
  role: 'ADMIN' | 'STAFF' | 'BASIC';
}

export interface E2eSessionData {
  tenantId: string;
  slug: string;
  admin: E2eAccount;
  staff: E2eAccount;
  basic: E2eAccount;
}

export function loadE2eSession(): E2eSessionData {
  return JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8')) as E2eSessionData;
}

export async function loginViaUi(page: Page, account: E2eAccount) {
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.locator('form input').first().fill(account.email);
  await page.locator('input[type="password"]').first().fill(account.password);
  await page.locator('button[type="submit"]').first().click();
  await expect(page).not.toHaveURL(/\/login/);
}
