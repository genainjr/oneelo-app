# Backlog - Suíte de Regressão Pré-Deploy e Testes Específicos por Branch

### IMP-014 Suíte Automatizada de Regressão Pré-Deploy, Testes por Branch e CI no GitHub Actions

- **Prioridade**: alta (blindagem contra regressões em RBAC, multi-tenancy, planos e fluxos críticos conforme o sistema cresce)
- **Status**: concluído (implementado e validado em [suite-regressao-e-testes-por-branch-plan.md](../plans/suite-regressao-e-testes-por-branch-plan.md))
- **Plano de execução**: [suite-regressao-e-testes-por-branch-plan.md](../plans/suite-regressao-e-testes-por-branch-plan.md)
- **Fase**: qualidade contínua, DX e segurança de deploy
- **Categoria**: qualidade / testes / DX / CI-CD / segurança
- **Esforço estimado**: médio a alto

---

## 1. Contexto e Diagnóstico

Com o crescimento acelerado de módulos críticos (RBAC contextual, Financeiro/PIX, Governança de Planos `FT-025`, Auto-Cadastro `FT-026`, Exportação `.xlsx` `FT-024`, Sidebar `IMP-012` e Performance `IMP-013`), a auditoria técnica revelou lacunas e bloqueadores concretos na camada automatizada:

1. **Baseline de `typecheck` e `lint` inconsistente:**
   - `tsc --noEmit` em `apps/api` falha hoje em 5 specs unitários de `src/` + 2 E2E legados (o `nest build` os oculta via `tsconfig.build.json`).
   - `apps/api/package.json` roda `eslint --fix` (mutando arquivos durante checagens) e tanto `apps/api` quanto `apps/web` possuem débito técnico pré-existente de ESLint/Prettier que bloquearia um gate global caso não seja escopado aos arquivos alterados da branch.
2. **Validador `check-i18n.cjs` quebrado e com falsos positivos:**
   - Usa caminho absoluto hardcoded no Windows (`C:/lookup/oneelo-app/...`), encerra com `exit code 0` mesmo em erro, não valida paridade/placeholders entre `pt-BR.json`, `pt-PT.json` e `en-US.json` (atualmente com 752 chaves sincronizadas) e faz produto cartesiano de todos os `useTranslations(...)` contra `\bt(...)` — gerando falsos positivos imediatos nos 6 arquivos que declaram múltiplos namespaces.
3. **Falta de runner multiplataforma e Smoke E2E no `apps/web`:**
   - Existem 10 arquivos `*.spec.ts` em `apps/web/src/lib/` sem script `test` configurado com `tsx` e sem descoberta multiplataforma (PowerShell não expande `**/*.spec.ts` em npm scripts), além da ausência de cobertura Smoke E2E com `@playwright/test` alinhado à versão `playwright` já presente em `apps/api`.
4. **Suíte E2E da API defasada e com armadilhas de infraestrutura (`apps/api/test/`):**
   - Os 3 specs existentes usam roles/e-mails legados (`ADMIN_GERAL`, `PASTOR`), não espelham o pipeline completo de `main.ts` (`bodyParser: false`, limites `5mb`/`100kb`, `trust proxy`, `ValidationPipe`) e não cobrem Financeiro (`FINANCE_MANAGER` / `FINANCE_APPROVER` / `FINANCE_OPERATOR` / `FINANCE_VIEWER`), Eventos/Ministérios, Site Público, Planos `FT-025` e Auto-Cadastro `FT-026` / Triagem `FT-018`.
   - 7 tabelas ligadas a `Tenant` não possuem `onDelete: Cascade` (exigindo teardown topológico), `ThrottlerGuard` pode causar `429` em massa no Supertest, `DocumentWorkerService` (`@Interval(4000)`) e crons de notificação causam race conditions em `afterAll`, `PrismaService` não implementa `OnModuleDestroy`, `TurnstileService` exige bypass em teste e não há trava contra execução acidental sobre banco de produção.
5. **Sem pipeline CI/CD nem seleção inteligente por branch:**
   - `.github/workflows/` possui apenas `keep-render-awake.yml`, sem `fetch-depth: 0` para diff de branch nem gate pré-deploy em `development`/`main`.

---

## 2. Escopo Previsto (Decisões Alinhadas)

1. **Padronização de Scripts, Baseline `typecheck`, Lint Escopado e Validador i18n (Opção A):**
   - Corrigir os 5 specs unitários de `apps/api` para que `tsc --noEmit` passe **100% globalmente** em `apps/api` e `apps/web`.
   - Criar `lint:check` (sem `--fix`) e `scripts/lint-changed.mjs` para aplicar ESLint fail-fast **apenas aos arquivos `.ts`/`.tsx` alterados da branch** (sem travar entregas por débito legado).
   - Refatorar `scripts/check-i18n.cjs` com caminhos relativos multiplataforma, paridade + placeholders `{var}` nos 3 locales (`pt-BR`, `pt-PT`, `en-US`), parser por variável vinculada (`useTranslations` / `getTranslations`) sem falsos positivos e `exit code 1` em falhas.
   - Padronizar scripts na raiz, `apps/api` e `apps/web` (`test:i18n`, `test:typecheck`, `test:lint:changed`, `test:unit`, `test:e2e:api`, `test:e2e:web`, `test:branch`, `test:predeploy`, `test:regression`) com runner Node multiplataforma para unitários Web (`tsx --test`).
2. **Motor Híbrido de Testes por Branch (`scripts/test-branch.mjs` + `scripts/branch-test-map.json`):**
   - Detecta arquivos alterados contra `development`/`main` (com suporte a `GITHUB_BASE_REF` em CI), mapeia todos os módulos atuais (incluindo `signup`, `common/plan`, `common/export`, `website`, `documents`, `notifications`, `pwa`) para unitários, E2E de API e tags Playwright, e inclui specs dedicados da branch (`test/branches/<slug>` / `e2e/branches/<slug>`).
3. **Suíte E2E de API Efêmera, Segura e Determinística (`apps/api/test/` — Opções A):**
   - Trava de banco priorizando `DATABASE_URL_TEST`, bloqueando banco de produção e exigindo `E2E_ALLOW_DEV_DB=true` caso rode no banco de desenvolvimento.
   - `PrismaService.onModuleDestroy()` + guarda para desabilitar workers/crons em `NODE_ENV=test` / `DISABLE_BACKGROUND_WORKERS=true` + override controlado de `ThrottlerGuard` e `TurnstileService` + pipeline HTTP idêntico ao `main.ts` + `cleanupTenant` em ordem topológica (tratando as 7 FKs sem `Cascade`) e limpeza de órfãos `e2e-*`.
   - Modernização das suítes base (`app`, `membros`, `escalas`) e novas suítes: `eventos-ministerios`, `financeiro` (papéis oficiais `FINANCE_MANAGER` / `FINANCE_APPROVER` / `FINANCE_OPERATOR` / `FINANCE_VIEWER` + gate de plano) e `public-plans-triagem` (site público, travas de plano `FT-025`, `POST /api/public/signup` `FT-026` e auto-cadastro/triagem `FT-018`).
4. **Smoke E2E Web (`@playwright/test` com `globalSetup`/`globalTeardown` Prisma — Opção A):**
   - `@playwright/test` alinhado à versão `playwright` de `apps/api`, `globalSetup`/`globalTeardown` provisionando e limpando tenant + `ADMIN`/`STAFF`/`BASIC` (com `onboardingCompletedAt` preenchido) sem backdoor HTTP na API, e injeção explícita de `INTERNAL_API_URL`/`NEXT_PUBLIC_API_URL`/`CORS_ORIGIN`/`JWT_SECRET`.
   - Fluxos críticos em Chromium headless: páginas públicas (`/` e `/login`), proteção do middleware, redirecionamento pós-login por role (`ADMIN` → `/dashboard`, `BASIC` → `/personal-panel`) e navegação sem erro 500.
5. **CI/CD no GitHub Actions (`.github/workflows/ci-and-predeploy.yml`):**
   - Checkout com `fetch-depth: 0`, Postgres efêmero (`postgres:17-alpine`), validação focada por branch em PRs/branches de trabalho e regressão pré-deploy completa em `development` e `main`.

---

## 3. Impacto Esperado

- Reduz drasticamente o risco de quebrar permissões, isolamento multi-tenant, travas de plano, traduções ou builds ao acelerar entregas de novas features (como `FT-029`, `FT-028` e `FT-023`).
- Acelera o ciclo local de validação com `npm run test:branch` e garante gate objetivo, determinístico e seguro via `npm run test:predeploy` e GitHub Actions.

---

## Referências Relacionadas

- **Plano de execução:** [suite-regressao-e-testes-por-branch-plan.md](../plans/suite-regressao-e-testes-por-branch-plan.md)
- **Guia de testes de integração:** [integration-tests.md](../testing/integration-tests.md)
- **Matriz de permissões:** [permissions-matrix.md](permissions-matrix.md)
