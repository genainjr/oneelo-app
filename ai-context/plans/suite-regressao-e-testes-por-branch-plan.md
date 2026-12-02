# Plano - Suíte de Regressão Pré-Deploy e Testes Específicos por Branch (IMP-014)

Status geral: concluido  
Data de criação: 2026-11-30  
Branch sugerida para implementação: `feature/suite-regressao-e-testes-por-branch`  

## Planos e Referências Relacionados

- [Backlog IMP-014 — Suíte de Regressão Pré-Deploy e Testes por Branch](../backlog/suite-regressao-e-testes-por-branch.md)
- [Template Oficial de Planos](PLAN_TEMPLATE.md)
- [Workflow de Desenvolvimento de Feature](../workflows/feature-development.md)
- [Visão Geral da Arquitetura](../architecture/overview.md)
- [Decisões de RBAC e Autorização Contextual](../architecture/rbac-decisions.md)
- [Matriz de Permissões](../backlog/permissions-matrix.md)
- [Regras de Navegação e Sidebar](../frontend/navigation-rules.md)
- [Testes de Integração](../testing/integration-tests.md)
- [Plano Unificado Go-To-Market (FT-025 + FT-026 + FT-027)](go-to-market-planos-cadastro-landing-plan.md)

---

## 1. Objetivo da Entrega

Estruturar uma arquitetura completa, segura, determinística e multiplataforma (Windows PowerShell + Ubuntu Linux CI) de qualidade para o monorepo `oneelo-app`, apoiada em três pilares:

1. **Suíte Completa de Regressão Pré-Deploy (`npm run test:predeploy` / `test:regression`):** pipeline em camadas fail-fast cobrindo validação i18n nos 3 idiomas sem falsos positivos, `typecheck` global 100% verde (`api` + `web`), `lint` sem `--fix` escopado aos arquivos alterados da branch, testes unitários de Backend e Frontend, testes E2E de API com PostgreSQL efêmero e Supertest (alinhados ao RBAC atual, papéis financeiros reais e governança de planos `FT-025`/`FT-026`), Smoke E2E de UI com Playwright (`globalSetup`/`globalTeardown` Prisma) e builds de produção de `apps/api` e `apps/web`.
2. **Motor Híbrido de Testes Específicos por Branch (`npm run test:branch`):** orquestrador que inspeciona o `git diff` contra a branch base (`development` ou `main`, com suporte a `GITHUB_BASE_REF` em CI), seleciona apenas unitários, E2E de API e tags Playwright impactados pelos domínios alterados e descobre specs dedicados da branch.
3. **Integração Contínua no GitHub Actions (`.github/workflows/ci-and-predeploy.yml`):** checkout com `fetch-depth: 0`, Postgres efêmero (`postgres:17-alpine`), execução focada por branch em PRs/branches de trabalho (`feature/**`, `feat/**`, `fix/**`, `refactor/**`, `perf/**`) e regressão pré-deploy completa em `development` e `main`.

---

## 2. Contexto e Diagnóstico

A auditoria técnica empírica sobre o código real, `schema.prisma`, `main.ts`, `tsc` e `eslint` evidenciou os seguintes bloqueadores e lacunas:

1. **Falhas pré-existentes de `typecheck` e `lint`:**
   - `apps/web` passa `tsc --noEmit` (`exit 0`), mas `apps/api` (`tsc -p apps/api/tsconfig.json --noEmit`) falha hoje em **5 specs unitários de `src/`** (`auth.controller.pwa.spec.ts`, `configuracao-escalas.service.spec.ts`, `escalas.service.spec.ts`, `eventos.service.spec.ts`, `notification-dispatch.service.spec.ts`) e nos 2 E2E legados (`app.e2e-spec.ts`, `escalas.e2e-spec.ts`), anteriormente mascarados porque `apps/api/tsconfig.build.json` exclui `**/*spec.ts` e `test`.
   - `apps/api/package.json` executa `eslint ... --fix` (mutando arquivos durante validação), e tanto `apps/api` quanto `apps/web` possuem erros pré-existentes de ESLint/Prettier (ex.: `react-hooks/purity` em `agenda/page.tsx:147`, regras Prettier/no-unsafe em `apps/api/src/`). Um gate de `lint` global quebraria imediatamente o `test:predeploy` até que exista uma iniciativa dedicada de limpeza global.
2. **Validador `check-i18n.cjs` acoplado e gerador de falsos positivos:**
   - Usa caminhos absolutos hardcoded (`C:/lookup/oneelo-app/...`), termina com `exit code 0` mesmo encontrando erros, não valida paridade estrutural nem placeholders `{var}` entre `pt-BR.json`, `pt-PT.json` e `en-US.json` (hoje os 3 locales têm exatamente 752 chaves sincronizadas) e faz produto cartesiano de todos os `useTranslations(...)` contra `\bt(...)` — gerando falsos positivos nos 6 arquivos com múltiplos namespaces (`agenda/page.tsx`, `configuracoes/page.tsx`, `escalas/page.tsx`, `ministerios/page.tsx`, `liturgia-escalas-settings.tsx`, `sidebar.tsx`).
3. **Ausência de runner multiplataforma e Smoke E2E no `apps/web`:**
   - Existem **10** arquivos `*.spec.ts` em `apps/web/src/lib/` escritos com `node:test`, mas sem script `test` nem `tsx` em `devDependencies`; além disso, PowerShell não expande globs `**/*.spec.ts` em scripts npm.
   - `apps/api/package.json` já utiliza `playwright: ^1.64.0`; `@playwright/test` em `apps/web` precisa manter versão alinhada para evitar divergência do binário Chromium.
   - `apps/web/next.config.ts` usa `${process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL}/api/:path*` no rewrite: sem essas variáveis injetadas no ambiente de teste/CI, o rewrite vira `undefined/api/:path*`.
4. **Suíte E2E de API defasada e sujeita a falhas de infraestrutura (`apps/api/test/`):**
   - Os 3 arquivos existentes referenciam enums legados (`ADMIN_GERAL`, `PASTOR`, `MEMBRO`) e e-mails antigos do seed, não espelham o `main.ts` completo (`bodyParser: false`, `json({ limit: '5mb' })` em `/api/export/xlsx`, `100kb` global, `trust proxy = 1`, `ValidationPipe`) e não cobrem Financeiro (`FINANCE_MANAGER`, `FINANCE_APPROVER`, `FINANCE_OPERATOR`, `FINANCE_VIEWER`), Eventos/Ministérios, Site Público, Governança de Planos (`FT-025`), Auto-Cadastro (`FT-026`) nem Triagem (`FT-018`).
   - **7 tabelas ligadas a `Tenant` não possuem `onDelete: Cascade`** em `schema.prisma` (`User`, `Membro`, `Tag`, `Ministerio`, `Escala`, `Evento`, `AuditLog`) — um `tenant.delete` direto falha com `P2003`.
   - `ThrottlerGuard` (`@Throttle` com limites de 5 a 20 req/min por IP em `auth.controller.ts` e `export.controller.ts`) dispararia `429 Too Many Requests` no Supertest (`127.0.0.1`).
   - `DocumentWorkerService` (`@Interval(4000)`) e `NotificationQueueProcessorService` (`@Cron` + `setImmediate`) rodam em background contra o banco causando race conditions com o `afterAll`, e `PrismaService` não implementa `OnModuleDestroy` (`$disconnect()`), deixando *Open Handles* no Jest.
   - `TurnstileService` chamaria a Cloudflare se `TURNSTILE_SECRET_KEY` estiver no `.env`, e não existe trava contra execução acidental sobre banco de produção.
5. **Ausência de pipeline CI/CD:**
   - `.github/workflows/` possui apenas `keep-render-awake.yml`, sem gate automatizado de regressão nem `fetch-depth: 0` para diff entre branches.

---

## 3. Decisões de Arquitetura, Riscos e Engenharia

1. **Typecheck 100% Verde + Lint Sem `--fix` Escopado por Diff (Opção A):**
   - Corrigir já na Etapa 0 os 5 specs unitários de `apps/api` que quebram `tsc --noEmit` (e modernizar os E2E na Etapa 2) para que `npm run test:typecheck` valide integralmente `apps/api` e `apps/web` com `exit 0`.
   - Criar `lint:check` (sem `--fix`) em `apps/api` e `apps/web`, e implementar `scripts/lint-changed.mjs` para executar ESLint fail-fast **exclusivamente sobre os arquivos `.ts`/`.tsx` modificados na branch** (executando com o `cwd` de cada pacote para respeitar o ESLint 9 flat config), mantendo o `test:predeploy` verde sem exigir refatoração massiva do legado neste plano.
2. **Validador `scripts/check-i18n.cjs` Multiplataforma sem Falsos Positivos:**
   - Usar exclusivamente caminhos relativos via `path.resolve(__dirname, '..')`.
   - Validar paridade bidirecional de chaves **e** conjunto de placeholders `{param}` entre `pt-BR.json`, `pt-PT.json` e `en-US.json`.
   - Fazer análise estática vinculando cada identificador ao seu namespace (`const (\w+) = (?:await )?(?:use|get)Translations\(["']([^"']+)["']\)`) e verificando apenas chamadas daquela variável (`<var>("chave")`), eliminando o bug de produto cartesiano. Retornar `exit code 1` em qualquer inconsistência.
3. **Infraestrutura E2E de API Efêmera, Segura e Determinística (Opções A):**
   - **Trava de banco (`apps/api/test/helpers/e2e-db-safety.ts`):** priorizar `DATABASE_URL_TEST`; bloquear explicitamente strings/hosts de produção (ou ausência de confirmação); só permitir execução sobre `DATABASE_URL` de desenvolvimento quando `E2E_ALLOW_DEV_DB=true`.
   - **Desligamento limpo e sem race conditions:** implementar `OnModuleDestroy` (`await this.$disconnect()`) em `PrismaService` e guardar a execução de `@Interval(4000)` (`DocumentWorkerService`) e `@Cron` (`NotificationQueueProcessorService` / `NotificationsService`) quando `NODE_ENV === 'test' || process.env.DISABLE_BACKGROUND_WORKERS === 'true'`.
   - **Bootstrap HTTP fiel e determinístico (`apps/api/test/helpers/e2e-test-context.ts`):** replicar integralmente `apps/api/src/main.ts` (`bodyParser: false`, `json({ limit: '5mb' })` em `/api/export/xlsx`, `json`/`urlencoded` `100kb`, `trust proxy = 1`, `setGlobalPrefix('api')`, `cookieParser()`, `ValidationPipe`), aplicar override controlado de `ThrottlerGuard` (evitando `429`) e `TurnstileService` (evitando chamada externa à Cloudflare em teste).
   - **Teardown topológico + limpeza de órfãos:** apagar registros por `tenantId` em ordem compatível com as 7 FKs sem `Cascade` (`AuditLog` → `EscalaItem`/`EscalaDia`/`Escala` → `EventoMinisterio`/`Evento` → `MinisterioMembroFuncao`/`MinisterioMembro`/`MinisterioFuncao`/`Ministerio` → `MembroTag`/`Tag` → `FinancialTransaction`/`FinancialCategory`/`FinancialAccount`/`TenantPixConfig`/`FinancePermission` → `User` → `Membro` → `Tenant`, além do `SUPER_ADMIN` efêmero) e oferecer utilitário de limpeza de tenants órfãos com prefixo `e2e-`.
   - **Factories completas:** provisionar tenants efêmeros (`GRATUITO`, `BASICO`, `PROFISSIONAL`) e sessões reais (`SUPER_ADMIN`, `ADMIN`, `STAFF`, `BASIC`, `BASIC + LEADER`, `BASIC + ASSISTANT_LEADER`, além de `FinanceRole`: `FINANCE_MANAGER`, `FINANCE_APPROVER`, `FINANCE_OPERATOR`, `FINANCE_VIEWER`), sempre com `onboardingCompletedAt: new Date()` para evitar redirecionamento inesperado para `/onboarding`.
4. **Motor Híbrido de Testes por Branch (`scripts/test-branch.mjs` + `scripts/branch-test-map.json`):**
   - Detecção de base automática (`origin/main` / `main` para `development` e `hotfix/*`; `origin/development` / `development` para `feature/*`, `feat/*`, `fix/*`, `refactor/*`, `perf/*`; com suporte prioritário a `GITHUB_BASE_REF` em PRs no CI e flags `--base`, `--staged`, `--with-e2e`, `--dry-run`, `--ci`).
   - Mapeamento declarativo cobrindo todos os módulos atuais (`auth`, `membros`, `tags`, `ministerios`, `eventos`, `dashboard`, `escalas`, `super-admin`, `leads`, `notifications`, `pwa`, `financeiro`, `documents`, `website`, `signup`, `common/plan`, `common/export`, `common/guards`, `prisma` e rotas/libs/messages de `apps/web`).
   - Descoberta automática de specs alterados e diretórios dedicados (`apps/api/test/branches/<slug>/` e `apps/web/e2e/branches/<slug>/`), com promoção de segurança automática em `main`, `release/*` ou alteração em `prisma/schema.prisma`.
5. **Smoke E2E Web (`apps/web`) com Playwright e `globalSetup`/`globalTeardown` Prisma (Opção A):**
   - Instalar `@playwright/test` na mesma linha de versão do `playwright` já instalado em `apps/api` (`^1.64.0`) para compartilhar o mesmo binário Chromium.
   - `globalSetup` e `globalTeardown` rodando script Node que usa o helper Prisma efêmero para criar tenant + `ADMIN`, `STAFF` e `BASIC` (com `onboardingCompletedAt` preenchido) e limpar tudo ao final, sem expor nenhum endpoint backdoor na API.
   - `playwright.config.ts` e GitHub Actions injetando explicitamente `PORT=4001`, `INTERNAL_API_URL=http://127.0.0.1:4001`, `NEXT_PUBLIC_API_URL=http://127.0.0.1:4001`, `CORS_ORIGIN=http://127.0.0.1:3001`, `JWT_SECRET`, `DATABASE_URL` e `DISABLE_BACKGROUND_WORKERS=true` (usando apenas `globalSetup` via Prisma, sem `/signup` dependente de Turnstile).
6. **Compatibilidade Multiplataforma (Windows PowerShell + Ubuntu CI):**
   - Todos os scripts de orquestração (`scripts/check-i18n.cjs`, `scripts/run-web-unit-tests.mjs`, `scripts/lint-changed.mjs`, `scripts/test-branch.mjs`, `scripts/test-predeploy.mjs`) escritos em Node.js puro sem depender de expansão de glob do shell ou comandos exclusivos de Bash/PowerShell.

---

## 4. Etapas de Desenvolvimento

> **Regra de Execução:** O desenvolvimento deve avançar estritamente etapa por etapa. Ao concluir uma tarefa ou etapa, atualize imediatamente seu checkbox para `[x]`, apresente o resumo das validações e **aguarde a autorização explícita do usuário antes de iniciar a etapa seguinte**.

### Etapa 0 - Preparação, Baseline `typecheck`, Scripts Multiplataforma e Validador `check-i18n`
Status: concluido

- [x] Confirmar atualização da branch `development` com `origin/development` e criar a branch `feature/suite-regressao-e-testes-por-branch`
- [x] Corrigir os erros de tipagem pré-existentes nos 5 specs unitários de `apps/api` para zerar `tsc --noEmit`:
  - [x] Corrigir tipagem de `Express.Multer.File` em `apps/api/src/modules/auth/auth.controller.pwa.spec.ts`
  - [x] Corrigir narrowing do tipo de retorno com `message` em `apps/api/src/modules/escalas/configuracao-escalas.service.spec.ts`
  - [x] Corrigir tipagem de status/mock (`ENCERRADA` e `findFirst`) em `apps/api/src/modules/escalas/escalas.service.spec.ts`
  - [x] Corrigir propriedade `tenantId` nos mocks de retorno em `apps/api/src/modules/eventos/eventos.service.spec.ts`
  - [x] Completar `email` no mock de `JwtPayload` e substituir a data fixa `'2026-12-01T10:00:00Z'` por data relativa futura em `apps/api/src/modules/notifications/services/notification-dispatch.service.spec.ts`
  - [x] Ajustar tipagem de `prisma.ministerioMembro.findFirst` em `apps/api/src/modules/escalas/escalas.service.spec.ts`
- [x] Refatorar validador i18n em `scripts/check-i18n.cjs` (removendo ou substituindo `check-i18n.cjs` legado na raiz):
  - [x] Trocar caminhos absolutos hardcoded por resolução relativa multiplataforma (`path.resolve(__dirname, '..')`)
  - [x] Validar paridade bidirecional de chaves e placeholders `{var}` entre `apps/web/messages/pt-BR.json`, `pt-PT.json` e `en-US.json`
  - [x] Corrigir o parser de uso no código vinculando cada variável (`const <var> = (?:await )?(?:use|get)Translations('<ns>')`) às chamadas `<var>('...')`, eliminando falsos positivos nos 6 arquivos com múltiplos namespaces
  - [x] Retornar `process.exit(1)` quando houver qualquer chave ausente, extra ou placeholder divergente
- [x] Criar runner multiplataforma de testes unitários Web em `scripts/run-web-unit-tests.mjs`:
  - [x] Descobrir recursivamente `apps/web/src/**/*.spec.ts` via `fs` (sem depender de expansão de glob no PowerShell) e executar via `tsx --test` com repasse de filtros por arquivo
- [x] Atualizar `apps/web/package.json`:
  - [x] Instalar `tsx` e `@playwright/test` (versão alinhada ao `playwright` de `apps/api`) em `devDependencies`
  - [x] Adicionar scripts `test`, `test:unit`, `typecheck` (`tsc --noEmit`), `lint:check` (`eslint`) e `test:e2e` (`playwright test`)
- [x] Atualizar `apps/api/package.json`:
  - [x] Adicionar `typecheck` (`tsc --noEmit`), `lint:check` (`eslint "{src,apps,libs,test}/**/*.ts"` sem `--fix`) e `test:unit` (`jest`)
  - [x] Ajustar `test:e2e` para execução sequencial segura (`jest --config ./test/jest-e2e.json --runInBand`)
- [x] Atualizar `package.json` raiz:
  - [x] Adicionar scripts unificados `test:i18n`, `test:typecheck`, `test:lint:changed`, `test:unit`, `test:e2e:api`, `test:e2e:web`, `test:branch`, `test:predeploy` e `test:regression`
- [x] Critério de validação da etapa: executar `npm run test:i18n` (validando os 3 locales sem falsos positivos), `npm run typecheck -w apps/web`, `npx tsc -p apps/api/tsconfig.build.json --noEmit` (e conferência dos 5 specs corrigidos) e `npm run test:unit` na raiz passando 100% dos testes unitários de `apps/api` (49 suítes) e `apps/web` (10 suítes).

### Etapa 1 - Motor Híbrido de Testes por Branch, Lint Escopado por Diff e Orquestrador Pré-Deploy
Status: concluido

- [x] Criar mapa declarativo de domínios, rotas e testes em `scripts/branch-test-map.json`:
  - [x] Mapear todos os módulos de `apps/api/src/modules/*` (`auth`, `membros`, `tags`, `ministerios`, `eventos`, `dashboard`, `escalas`, `super-admin`, `leads`, `notifications`, `pwa`, `financeiro`, `documents`, `website`, `signup`) para seus specs unitários e E2E correspondentes
  - [x] Mapear módulos transversais de `apps/api/src/common/*` (`plan`, `export`, `guards`, `prisma`, `security`) e `apps/api/prisma/*` com sinalização de impacto transversal (`coreShared`)
  - [x] Mapear rotas, componentes, libs e traduções de `apps/web/src/*` e `apps/web/messages/*` para specs unitários, `check-i18n` e tags Playwright (`@smoke`, `@auth`, `@rbac`, `@public`)
- [x] Criar validador ESLint escopado aos arquivos alterados em `scripts/lint-changed.mjs`:
  - [x] Coletar arquivos `.ts`/`.tsx` alterados contra a base (ou working tree/--staged), filtrar arquivos existentes por workspace (`apps/api` e `apps/web`) e rodar ESLint **sem `--fix`** com `cwd` em cada workspace
  - [x] Retornar `exit code 0` com mensagem clara quando nenhum arquivo `.ts`/`.tsx` foi alterado e `exit code 1` em erro de lint nos arquivos modificados
- [x] Implementar o executor inteligente por branch em `scripts/test-branch.mjs`:
  - [x] Detectar branch atual, branch base (`GITHUB_BASE_REF` em CI, `origin/main` para `development`/`hotfix/*`, `origin/development` para `feature/*`/`feat/*`/`fix/*`/`refactor/*`/`perf/*`) e consolidar arquivos alterados (`git diff` + working tree opcional)
  - [x] Resolver seleção híbrida (módulos mapeados + specs novos/alterados + diretórios dedicados `apps/api/test/branches/<slug>` e `apps/web/e2e/branches/<slug>`)
  - [x] Promover automaticamente cobertura quando executado em `main`/`release/*` ou quando `prisma/schema.prisma` for alterado
  - [x] Suportar flags `--base`, `--with-e2e`, `--staged`, `--dry-run` e `--ci`, exibindo resumo estruturado do plano de execução e tempo por etapa
- [x] Implementar o orquestrador de regressão pré-deploy em `scripts/test-predeploy.mjs`:
  - [x] Executar em sequência fail-fast: `test:i18n` -> `test:typecheck` -> `test:lint:changed` -> `test:unit` (API + Web) -> `test:e2e:api` -> `test:e2e:web` -> `build` (`apps/api` + `apps/web`), com suporte explícito a `--skip-e2e` / `--skip-build` somente para diagnóstico
- [x] Criar suíte de testes unitários do motor de seleção em `scripts/test-branch.spec.mjs`:
  - [x] Cobrir detecção de base local e via `GITHUB_BASE_REF`, mapeamento de domínios novos (`signup`, `plan`, `export`, `financeiro`, `website`), promoção em alteração de `schema.prisma` e descoberta de specs em diretórios `branches/<slug>`
- [x] Critério de validação da etapa: executar `node --test scripts/test-branch.spec.mjs`, `npm run test:lint:changed` e `npm run test:branch -- --dry-run` passando 100% e exibindo seleção coerente com o diff atual.

### Etapa 2 - Infraestrutura E2E Efêmera, Segura e Determinística + Suítes Base da API
Status: concluido

- [x] Atualizar `apps/api/src/common/prisma/prisma.service.ts`:
  - [x] Implementar `OnModuleDestroy` chamando `await this.$disconnect()` para evitar vazamento de conexões e *Open Handles* no Jest E2E
- [x] Proteger workers em background contra execução indevida durante testes E2E:
  - [x] Adicionar guarda `NODE_ENV === 'test' || process.env.DISABLE_BACKGROUND_WORKERS === 'true'` no `@Interval(4000)` em `apps/api/src/modules/documents/document-worker.service.ts`
  - [x] Adicionar guarda equivalente nos `@Cron` / disparo automático em `apps/api/src/modules/notifications/services/notification-queue-processor.service.ts`
  - [x] Adicionar guarda equivalente nos `@Cron` agendados em `apps/api/src/modules/notifications/notifications.service.ts`
- [x] Criar módulo de proteção de banco de teste em `apps/api/test/helpers/e2e-db-safety.ts`:
  - [x] Resolver `DATABASE_URL_TEST` com prioridade sobre `DATABASE_URL`
  - [x] Bloquear execução se o destino parecer banco de produção e exigir `E2E_ALLOW_DEV_DB=true` quando apontar para banco de desenvolvimento compartilhado
- [x] Criar helper central de bootstrap e teardown cirúrgico em `apps/api/test/helpers/e2e-test-context.ts`:
  - [x] Inicializar `INestApplication` espelhando fielmente `apps/api/src/main.ts` (`bodyParser: false`, `json({ limit: '5mb' })` em `/api/export/xlsx`, `json`/`urlencoded` `100kb`, `trust proxy = 1`, `setGlobalPrefix('api')`, `cookieParser()`, `ValidationPipe`)
  - [x] Aplicar override controlado de `ThrottlerGuard` (evitando `429` em massa no Supertest `127.0.0.1`) e `TurnstileService` (evitando chamada externa à Cloudflare em `NODE_ENV=test`)
  - [x] Implementar factories de tenants efêmeros (`slug: e2e-<suite>-<uuid>`, planos `GRATUITO`, `BASICO`, `PROFISSIONAL`) e sessões autenticadas (`SUPER_ADMIN`, `ADMIN`, `STAFF`, `BASIC`, `BASIC + LEADER`, `BASIC + ASSISTANT_LEADER`, além de `FinanceRole` reais) sempre com `onboardingCompletedAt: new Date()`
  - [x] Implementar `cleanupTenant(tenantId)` em ordem topológica tratando explicitamente as 7 tabelas sem `onDelete: Cascade` (`AuditLog`, `Escala`, `Evento`, `Ministerio`, `Tag`, `Membro`, `User`) + exclusão de `SUPER_ADMIN` efêmero e rotina de limpeza de tenants órfãos `e2e-*`
- [x] Atualizar `apps/api/test/jest-e2e.json`:
  - [x] Configurar `testTimeout`, `testEnvironment: 'node'` e `setupFiles` para garantir `NODE_ENV=test` e `DISABLE_BACKGROUND_WORKERS=true`
- [x] Modernizar `apps/api/test/app.e2e-spec.ts`:
  - [x] Validar login com cookie HTTP-Only `access_token`, `/api/auth/me`, logout, `ValidationPipe` (`400` para payload inválido/campos extras) e RBAC global (`ADMIN`, `STAFF`, `BASIC`, `SUPER_ADMIN`), corrigindo tipagem de `set-cookie` para zerar `tsc --noEmit`
- [x] Modernizar `apps/api/test/membros.e2e-spec.ts`:
  - [x] Validar CRUD para `ADMIN`/`STAFF`, bloqueio para `BASIC`, isolamento estrito entre tenants (`404`), limite de membros ativos do plano (`403` `PLAN_LIMIT_REACHED`), visitantes ilimitados (`VISITANTE`), soft delete (`deletedAt`), `AuditLog` e tags
- [x] Modernizar `apps/api/test/escalas.e2e-spec.ts`:
  - [x] Validar liderança ministerial contextual (`MinisterioMembro.role = LEADER` / `ASSISTANT_LEADER`), conflito de agenda, bloqueio cruzado entre ministérios e confirmação/recusa de presença pelo membro, corrigindo tipagem de cookies para zerar `tsc --noEmit`
- [x] Critério de validação da etapa: executar `npm run test:typecheck` (100% verde em `api` + `web`, incluindo `apps/api/test/*`) e `npm run test:e2e:api` com PostgreSQL ativo passando `app.e2e-spec.ts`, `membros.e2e-spec.ts` e `escalas.e2e-spec.ts` sem *Open Handles*, sem `429` e sem deixar registros órfãos `e2e-*`.

### Etapa 3 - Expansão E2E da API (Eventos/Ministérios, Financeiro Real e Planos/Público/Signup/Triagem)
Status: concluido

- [x] Criar suíte `apps/api/test/eventos-ministerios.e2e-spec.ts`:
  - [x] Validar CRUD de ministérios e eventos, cancelamento de evento, visibilidade por perfil (`ADMIN`/`STAFF`/`BASIC`), limite de ministérios no plano `GRATUITO` (`maxActiveMinistries: 3`) e isolamento estrito entre tenants
- [x] Criar suíte `apps/api/test/financeiro.e2e-spec.ts`:
  - [x] Validar bloqueio do plano `GRATUITO` (`403` `PLAN_FEATURE_RESTRICTED`) e liberação no plano `BASICO`/`PROFISSIONAL`
  - [x] Validar contas, categorias e lançamentos exercitando os 4 papéis oficiais de `FinanceRole` (`FINANCE_MANAGER`, `FINANCE_APPROVER`, `FINANCE_OPERATOR`, `FINANCE_VIEWER`) versus usuário sem permissão financeira
  - [x] Validar isolamento multi-tenant (`Tenant A` vs `Tenant B`)
- [x] Criar suíte `apps/api/test/public-plans-triagem.e2e-spec.ts`:
  - [x] Validar `POST /api/public/signup` (`FT-026` com `TurnstileService` bypassado em teste): criação atômica de `Tenant` (`GRATUITO`, `SELF_SERVICE`) + `ADMIN` + `Membro` + `FINANCE_MANAGER`, cookie de sessão imediato e conflitos `409` (`SLUG_ALREADY_EXISTS` / `EMAIL_ALREADY_EXISTS` / `PHONE_ALREADY_EXISTS`)
  - [x] Validar governança de planos (`FT-025`): bloqueio `403` em `GRATUITO` para Site Institucional (`/api/site/config`) e Exportação Excel (`/api/export/xlsx`), mantendo exportação PDF/PNG de escalas/agenda e logo liberados
  - [x] Validar consulta pública do portal por slug (tenant `BASICO`/`PROFISSIONAL`), submissão pública de auto-cadastro (`SolicitacaoCadastroMembro` — `FT-018`) e fluxo administrativo de aprovação/rejeição na triagem
- [x] Atualizar `scripts/branch-test-map.json` conectando `eventos-ministerios.e2e-spec.ts`, `financeiro.e2e-spec.ts` e `public-plans-triagem.e2e-spec.ts` aos respectivos módulos
- [x] Critério de validação da etapa: executar `npm run test:e2e:api` passando todas as 6 suítes E2E da API em sequência (`--runInBand`) sem vazamento de conexões, sem `429` e com limpeza total dos tenants efêmeros.

### Etapa 4 - Suíte Smoke E2E Web (`apps/web`) com Playwright e `globalSetup`/`globalTeardown` Efêmero
Status: concluido

- [x] Criar `apps/web/playwright.config.ts`:
  - [x] Configurar `baseURL`, Chromium headless, traces/screenshots apenas em falha, suporte a tags `@smoke`, `@auth`, `@rbac`, `@public` e `globalSetup`/`globalTeardown`
  - [x] Configurar `webServer` condicional (API + Web) injetando explicitamente `PORT=4001`, `INTERNAL_API_URL=http://127.0.0.1:4001`, `NEXT_PUBLIC_API_URL=http://127.0.0.1:4001`, `CORS_ORIGIN=http://127.0.0.1:3001`, `JWT_SECRET`, `DATABASE_URL` (respeitando `DATABASE_URL_TEST`) e `DISABLE_BACKGROUND_WORKERS=true`
- [x] Criar `apps/web/e2e/global-setup.ts` e `apps/web/e2e/global-teardown.ts`:
  - [x] Provisionar via Prisma (reutilizando trava `e2e-db-safety` e helper topológico sem backdoor HTTP na API) um tenant efêmero com usuários `ADMIN`, `STAFF` e `BASIC` (todos com `onboardingCompletedAt: new Date()`) e gravar as credenciais efêmeras em arquivo temporário ignorado pelo Git
  - [x] Garantir remoção completa do tenant efêmero e remoção do arquivo temporário no `globalTeardown` (inclusive em caso de falha nos specs)
- [x] Criar `apps/web/e2e/helpers/auth-session.ts`:
  - [x] Ler credenciais efêmeras do `globalSetup` e expor helper reutilizável de login real no browser
- [x] Criar `apps/web/e2e/public-and-auth.e2e.ts`:
  - [x] Validar renderização sem erro das páginas públicas (`/`, `/login` e `/login?igreja=<slug>`)
  - [x] Validar proteção do middleware (acesso anônimo a `/dashboard` redireciona para `/login?redirect=/dashboard`)
  - [x] Validar login real e redirecionamento pós-login por perfil (`ADMIN` -> `/dashboard`, `BASIC` -> `/personal-panel`)
- [x] Criar `apps/web/e2e/dashboard-rbac-smoke.e2e.ts`:
  - [x] Validar navegação da Sidebar e carregamento sem erro 500 das rotas críticas de `ADMIN` (`/dashboard`, `/membros`, `/ministerios`, `/escalas`, `/agenda`)
  - [x] Validar bloqueio de rotas administrativas para `BASIC` (redirecionamento para `/personal-panel` ao tentar acessar `/dashboard` ou `/membros`)
- [x] Atualizar `.gitignore`:
  - [x] Ignorar `apps/web/playwright-report/`, `apps/web/test-results/` e o arquivo temporário de credenciais efêmeras do Playwright
- [x] Critério de validação da etapa: executar `npm run test:e2e:web` passando 100% dos cenários Smoke Playwright em Chromium headless com teardown limpo no banco.

### Etapa 5 - Pipeline GitHub Actions CI/CD, Documentação e Validação Pré-Deploy Ponta a Ponta
Status: concluido

- [x] Criar workflow `.github/workflows/ci-and-predeploy.yml`:
  - [x] Configurar job `branch-validation` para PRs e pushes em branches de trabalho (`feature/**`, `feat/**`, `fix/**`, `refactor/**`, `perf/**`) com `actions/checkout@v4` (`fetch-depth: 0`), Node 24, container `postgres:17-alpine`, `prisma migrate deploy`, variáveis explícitas (`DATABASE_URL`, `DATABASE_URL_TEST`, `PORT=4001`, `INTERNAL_API_URL=http://127.0.0.1:4001`, `NEXT_PUBLIC_API_URL=http://127.0.0.1:4001`, `CORS_ORIGIN=http://127.0.0.1:3001`, `JWT_SECRET`, `DISABLE_BACKGROUND_WORKERS=true`) e `npm run test:branch -- --ci --with-e2e`
  - [x] Configurar job `predeploy-regression` para `development` e `main` com `fetch-depth: 0`, serviço `postgres:17-alpine`, instalação de Chromium (`npx --workspace=apps/web playwright install chromium --with-deps`) e execução completa de `npm run test:predeploy` (escopando `lint:changed` ao último commit/merge em `development`/`main`)
- [x] Atualizar documentação operacional em `ai-context/testing/integration-tests.md`:
  - [x] Documentar trava de banco (`DATABASE_URL_TEST` e `E2E_ALLOW_DEV_DB`), `test:i18n`, `test:lint:changed`, criação de testes específicos por branch (`branches/<slug>`), Playwright `globalSetup` e fluxo completo `test:predeploy`
- [x] Executar validação local ponta a ponta (`npm run test:branch -- --dry-run` e `npm run test:predeploy`) confirmando aprovação integral de todas as camadas e builds (`apps/api` e `apps/web`)
- [x] Atualizar status em `ai-context/backlog/suite-regressao-e-testes-por-branch.md` e `ai-context/backlog/README.md` para `Implementado`
- [x] Atualizar status em `ai-context/plans/suite-regressao-e-testes-por-branch-plan.md` e `ai-context/plans/README.md` para `Concluído`
- [x] Critério de validação da etapa: `npm run test:predeploy` concluindo com 100% de aprovação (i18n, typecheck global, lint dos arquivos alterados, unitários API/Web, 6 suítes E2E API, Smoke E2E Playwright e builds de produção `apps/api` + `apps/web`) e `.github/workflows/ci-and-predeploy.yml` validado sintaticamente.

---

## 5. Critérios de Aceite Gerais

- [x] `npm run test:predeploy` executa de ponta a ponta (`test:i18n`, `test:typecheck`, `test:lint:changed`, `test:unit`, `test:e2e:api`, `test:e2e:web` e builds de produção `apps/api` e `apps/web`) bloqueando regressões com exit code não-zero sem mutar arquivos (`--fix` proibido nos gates)
- [x] `npm run test:typecheck` passa com `exit 0` globalmente em `apps/api` e `apps/web`, incluindo os specs unitários e E2E
- [x] `scripts/check-i18n.cjs` funciona igualmente no Windows e Linux sem caminhos absolutos, valida paridade e placeholders `{var}` em `pt-BR.json`, `pt-PT.json` e `en-US.json`, não gera falsos positivos em arquivos com múltiplos `useTranslations` e retorna `exit code 1` em falhas
- [x] `npm run test:branch` identifica arquivos alterados contra a base correta (local e CI com `fetch-depth: 0`), roda apenas escopo impactado + specs dedicados da branch e promove segurança em `main`/`release/*` ou alteração de `prisma/schema.prisma`
- [x] Nenhum teste E2E roda acidentalmente em banco de produção ou corrompe dados locais: respeita `DATABASE_URL_TEST` / trava `E2E_ALLOW_DEV_DB=true`, opera exclusivamente em tenants `e2e-*` com teardown topológico das 7 FKs sem `Cascade` e encerra sem *Open Handles* (`PrismaService.onModuleDestroy` + workers desativados em teste)
- [x] Os testes E2E cobrem os papéis reais (`ADMIN`, `STAFF`, `BASIC`, `SUPER_ADMIN`, `LEADER`/`ASSISTANT_LEADER` e `FINANCE_MANAGER`/`FINANCE_APPROVER`/`FINANCE_OPERATOR`/`FINANCE_VIEWER`), travas de plano `FT-025`, `POST /api/public/signup` (`FT-026` com `TurnstileService` bypassado em teste) e auto-cadastro/triagem (`FT-018`)
- [x] O Smoke E2E Web com Playwright usa versão alinhada ao `playwright` de `apps/api`, provisiona/limpa dados efêmeros via `globalSetup`/`globalTeardown` Prisma (sem backdoor HTTP na API) e injeta `INTERNAL_API_URL`/`NEXT_PUBLIC_API_URL` para o rewrite do Next.js
- [x] O workflow `.github/workflows/ci-and-predeploy.yml` protege branches de trabalho (`branch-validation`) e `development`/`main` (`predeploy-regression`)
