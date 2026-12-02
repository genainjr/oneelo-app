# Testes de Integração, E2E e Regressão Pré-Deploy

## Visão Geral

O monorepo `oneelo-app` utiliza uma suíte em camadas multiplataforma (Windows PowerShell e Ubuntu Linux CI) executável diretamente pela raiz:

| Comando | O que executa |
|---|---|
| `npm run test:i18n` | Valida paridade de chaves e placeholders `{var}` entre `pt-BR.json`, `pt-PT.json` e `en-US.json`, além de verificar uso no código sem falsos positivos (`scripts/check-i18n.cjs`). |
| `npm run test:typecheck` | Executa `tsc --noEmit` em `apps/api` (incluindo `src/**/*.spec.ts` e `test/**/*.ts`) e `apps/web`. |
| `npm run test:lint:changed` | Executa ESLint **sem `--fix`** apenas nos arquivos `.ts`/`.tsx` modificados contra a base (`scripts/lint-changed.mjs`). |
| `npm run test:unit` | Executa todos os testes unitários Jest de `apps/api` e `node:test` (`tsx --test`) de `apps/web` (`scripts/run-web-unit-tests.mjs`). |
| `npm run test:e2e:api` | Executa as 6 suítes E2E da API com Supertest (`--runInBand`). |
| `npm run test:e2e:web` | Executa os testes Smoke E2E Web em Chromium headless com Playwright (`apps/web/playwright.config.ts`). |
| `npm run test:branch` | Seleciona e executa apenas unitários, lint, typecheck e (com `--with-e2e`) E2E impactados pelo `git diff` da branch. |
| `npm run test:predeploy` | Executa todas as camadas em modo fail-fast, incluindo builds de produção de `apps/api` e `apps/web`. |

---

## Segurança de Banco de Dados (`e2e-db-safety`)

Os testes E2E da API (`apps/api/test/helpers/e2e-db-safety.ts`) e do Playwright (`apps/web/e2e/global-setup.ts`) aplicam travas automáticas:

- **Prioridade:** `DATABASE_URL_TEST` tem prioridade sobre `DATABASE_URL`.
- **Bloqueio de produção:** URLs contendo hosts remotos protegidos (ex.: Supabase, Neon, Render, AWS RDS) são bloqueadas por padrão, a menos que `E2E_ALLOW_REMOTE_TEST_DB=true` seja definido explicitamente para um banco de testes remoto dedicado.
- **Banco local:** se `DATABASE_URL_TEST` não estiver definido, exige `DATABASE_URL` local (`localhost` / `127.0.0.1`) ou `E2E_ALLOW_DEV_DB=true`.
- **Isolamento por tenant efêmero:** todas as suítes criam tenants `e2e-*` com `onboardingCompletedAt` preenchido e removem seus registros em ordem topológica no `afterAll` / `globalTeardown`.
- **Workers desativados:** `DISABLE_BACKGROUND_WORKERS=true` desabilita `@Interval` e `@Cron` durante E2E para evitar *race conditions* com o teardown.

---

## Testes Específicos por Branch (`test:branch`)

O motor em `scripts/test-branch.mjs` + `scripts/branch-test-map.json`:

1. Detecta a base automaticamente (`GITHUB_BASE_REF` em PRs no CI, `origin/main` para `development`/`hotfix/*`, `origin/development` para `feature/*`, `feat/*`, `fix/*`, `refactor/*`, `perf/*`).
2. Aceita flags `--base <ref>`, `--staged`, `--with-e2e`, `--dry-run` e `--ci`.
3. Descobre automaticamente testes dedicados para a branch em:
   - `apps/api/test/branches/<slug>/*.e2e-spec.ts`
   - `apps/web/e2e/branches/<slug>/*.e2e.ts`
4. Promove automaticamente para `test:predeploy` completo quando executado em `main`/`release/*` ou quando `apps/api/prisma/schema.prisma` é alterado.

---

## Smoke E2E Web (Playwright)

- Configuração em `apps/web/playwright.config.ts` com `globalSetup` (`apps/web/e2e/global-setup.ts`) e `globalTeardown` (`apps/web/e2e/global-teardown.ts`) via Prisma (sem backdoor HTTP na API).
- Variáveis injetadas para o `webServer`: `PORT=4001`, `INTERNAL_API_URL=http://127.0.0.1:4001`, `NEXT_PUBLIC_API_URL=http://127.0.0.1:4001`, `CORS_ORIGIN=http://127.0.0.1:3001` e `DISABLE_BACKGROUND_WORKERS=true`.
- Tags disponíveis: `@smoke`, `@public`, `@auth`, `@rbac`.

---

## CI/CD (GitHub Actions)

O workflow `.github/workflows/ci-and-predeploy.yml` utiliza `actions/checkout@v4` com `fetch-depth: 0` e um container `postgres:17-alpine`:

- **`branch-validation`:** roda `npm run test:branch -- --ci --with-e2e` em PRs e branches de trabalho.
- **`predeploy-regression`:** roda `npm run test:predeploy` em pushes para `development` e `main`.
