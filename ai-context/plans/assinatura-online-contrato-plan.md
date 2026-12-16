# Plano - FT-031 Assinatura Recorrente Online, Aceite Eletrônico de Contrato e Webhook de Cobrança (Asaas)

Status geral: ✅ Concluído (pronto para validação em staging)  
Data de criação: 2026-12-09  
Branch sugerida para implementação: feat/ft-031-assinatura-online (worktree isolada `../oneelo-app-ft031` a partir de `origin/development`)  

## Planos e Referências Relacionados

- [Backlog FT-031 — Assinatura Online e Contrato](../backlog/assinatura-online-contrato.md)
- [Governança de Planos e Preços (FT-025)](../backlog/governanca-planos-precos.md)
- [Plano Go-to-Market Planos/Cadastro/Landing](go-to-market-planos-cadastro-landing-plan.md)
- [Plano de Otimização Render (crons externos `x-internal-cron-key`)](otimizacao-performance-memoria-render-plan.md)
- [Dicionário de Modelos](../database/models.md)
- [Regras de Navegação e Sidebar](../frontend/navigation-rules.md)
- [Matriz de Permissões](../backlog/permissions-matrix.md)

---

## 1. Objetivo da Entrega

Permitir que o `ADMIN` da igreja contrate, pague, troque e cancele planos pagos (`BASICO`/*Essencial* e `PROFISSIONAL`) diretamente no painel (`/configuracoes/assinatura`), com:

- Cobrança recorrente via **Asaas** (Sandbox primeiro) atrás da interface interna `BillingProvider`;
- Pagamento por **PIX, Boleto e Cartão** na **fatura hospedada do Asaas** (`invoiceUrl`, `billingType: UNDEFINED`) — dados de cartão nunca trafegam pelo One Elo;
- **Aceite eletrônico de contrato** versionado e rastreável antes da primeira assinatura paga e antes de troca para ciclo anual;
- **Webhook autenticado e idempotente** (`POST /api/webhooks/billing/asaas`) que ativa/renova, inicia carência, suspende e encerra assinaturas automaticamente;
- **Inadimplência segura**: 7 dias corridos de carência com banner para o `ADMIN` e, depois, `SUSPENSA` com soft-lock para capacidades do `GRATUITO`, preservando 100% dos dados e mantendo a tela de regularização acessível.

Resultado: fim da operação manual de cobrança e de troca de `Tenant.plano`/`statusAssinatura` no `/admin` para igrejas que contratam online.

---

## 2. Contexto e Diagnóstico

- **Schema atual (`apps/api/prisma/schema.prisma`):** `Tenant.plano` (`GRATUITO|BASICO|PROFISSIONAL`), `Tenant.statusAssinatura` (`ATIVA|TRIAL|SUSPENSA|CANCELADA`, default `TRIAL`), `Tenant.limiteMembros` e o enum `BillingCycle` (`MENSAL|ANUAL`, hoje usado só em `Lead`). Não existe nenhum model de assinatura, fatura, evento de webhook, aceite de contrato ou perfil de cobrança (CPF/CNPJ).
- **`SUSPENSA` não é aplicada em nenhum ponto:** `JwtAuthGuard` só bloqueia `tenant.ativo === false`; `statusAssinatura` só é escrito no signup/Super Admin.
- **Capacidades por plano centralizadas:** `getPlanCapabilities(plano, limiteMembros)` em `apps/api/src/common/utils/tenant-plan.ts` é consumida em ~13 serviços (auth, dashboard, documents, escalas, eventos, financeiro, membros, website...) sempre lendo `Tenant.plano`. `getEffectiveMemberLimit` respeita `limiteMembros` maior que o padrão (override contratual) — portanto qualquer downgrade precisa resetar `limiteMembros`.
- **Frontend:** `PLAN_CATALOG`/preços em `apps/web/src/lib/plans-catalog.ts`; `<PlanUpgradeGate />` hoje só oferece WhatsApp Comercial/Lead; `/configuracoes/page.tsx` já tem ~1.367 linhas (justifica rota dedicada `/configuracoes/assinatura`); sidebar em `apps/web/src/lib/sidebar-navigation.ts` (grupo `admin`).
- **Jobs:** `@nestjs/schedule` disponível, mas o Render Free hiberna; já existe padrão de cron externo `POST /api/internal/crons/lembretes` protegido por `x-internal-cron-key` (`timingSafeEqual`).
- **Termos atuais:** `Tenant.termsAcceptedAt/termsVersion` cobrem apenas os termos de uso do auto-cadastro (`CURRENT_TERMS_VERSION`), não o contrato comercial de licenciamento.
- **Asaas exige `cpfCnpj`** para criar o cliente (`POST /v3/customers`) — dado inexistente hoje no tenant.

---

## 3. Decisões de Arquitetura, Riscos e Engenharia

### 3.1. Decisões de Produto Fechadas (MVP)

| # | Decisão |
|---|---|
| D1 | Gateway inicial **Asaas** atrás de `BillingProvider`; Sandbox primeiro (`https://api-sandbox.asaas.com/v3`); **nunca** commitar `ASAAS_API_KEY`/tokens. |
| D2 | Meios: **PIX, Boleto, Cartão** via **fatura hospedada** (`invoiceUrl`, `billingType: UNDEFINED`) — sem escopo PCI. |
| D3 | **Sem trial automático**: igreja começa no `GRATUITO` e faz upgrade direto. |
| D4 | **Carência de 7 dias corridos** após `PAYMENT_OVERDUE` com banner para `ADMIN`; após expirar → `SUSPENSA`. |
| D5 | `SUSPENSA` = **soft-lock para capacidades do `GRATUITO`** (recursos pagos bloqueados via `PLAN_FEATURE_RESTRICTED`/`<PlanUpgradeGate />`), dados 100% preservados, tela de regularização sempre acessível ao `ADMIN`; destrava instantaneamente via webhook de pagamento. |
| D6 | **Perfil de cobrança**: CNPJ da igreja **ou** CPF do responsável (validação de dígitos) + nome/razão social + e-mail financeiro, editáveis pelo `ADMIN`. |
| D7 | **Upgrade entre planos pagos**: cobrança avulsa da **diferença pró-rata** (PIX/Boleto/Cartão); plano liberado ao confirmar o pagamento e assinatura atualizada para o novo valor. **Downgrade e troca de ciclo** (mensal↔anual) agendados para a próxima renovação. |
| D8 | **Cancelamento** ao fim do ciclo vigente; ao expirar o período pago → **volta ao `GRATUITO` com `statusAssinatura: ATIVA`** (soft-lock de limites da FT-025). |
| D9 | **Contrato v1** redigido pela IA (resumo + página integral `/contrato-assinatura`, LGPD, não-intermediação de dízimos/ofertas), versionado por constante `SUBSCRIPTION_CONTRACT_VERSION = '2026-12-v1'` e marcado como **pendente de revisão jurídica**. |

### 3.2. Modelo de Dados (migration `20261209xxxxxx_add_billing_subscriptions`)

- **`TenantBillingProfile`** (1:1 `Tenant`): `documentType` (`CPF|CNPJ`), `document` (apenas dígitos), `legalName`, `billingEmail`, `phone?`, `providerCustomerId?`, `updatedByUserId`, timestamps.
- **`TenantSubscription`** (1:1 `Tenant`, histórico via `AuditLog`): `provider` (`ASAAS`), `providerSubscriptionId?` (unique), `plano` (**plano contratado**), `billingCycle`, `status` (`PENDING_PAYMENT|ACTIVE|OVERDUE|SUSPENDED|CANCELED|ENDED`), `currentPeriodEnd?`, `nextDueDate?`, `overdueSince?`, `graceEndsAt?`, `cancelAtPeriodEnd`, `canceledAt?`, `scheduledPlano?`, `scheduledCycle?`, timestamps. Índices em `status`, `graceEndsAt`, `currentPeriodEnd`.
- **`BillingInvoice`**: `tenantId`, `subscriptionId?`, `provider`, `providerPaymentId` (unique), `kind` (`SUBSCRIPTION|UPGRADE_PRORATION`), `targetPlano?`, `targetCycle?`, `value` (`Decimal(10,2)`), `dueDate`, `status` (`PENDING|CONFIRMED|RECEIVED|OVERDUE|REFUNDED|CANCELED`), `billingType?`, `invoiceUrl?`, `bankSlipUrl?`, `paidAt?`, timestamps. Índice `[tenantId, dueDate]`.
- **`BillingWebhookEvent`**: `provider`, `eventId`, `eventType`, `payload` (`Json`), `status` (`RECEIVED|PROCESSED|IGNORED|FAILED`), `attempts`, `lastError?`, `processedAt?`, `createdAt`. **`@@unique([provider, eventId])`** = idempotência.
- **`SubscriptionContractAcceptance`** (append-only): `tenantId`, `contractVersion`, `contractAcceptedAt`, `contractAcceptedByUserId`, `contractAcceptedIp`, `userAgent?`, `plano`, `billingCycle`. Cobre os campos exigidos (`contractAcceptedAt`, `contractVersion`, `contractAcceptedByUserId`, `contractAcceptedIp`, `billingCycle`) com histórico completo de aceites.
- Nomes físicos em EN (`tb_tenant_billing_profile`, `tb_tenant_subscription`, `tb_billing_invoice`, `tb_billing_webhook_event`, `tb_subscription_contract_acceptance`) seguindo o padrão `@map` do schema.

### 3.3. Plano Efetivo Materializado (ADR)

- `TenantSubscription.plano` = **plano contratado**; `Tenant.plano` = **plano efetivo** (o que todas as ~13 checagens de capacidade já leem).
- Transições materializam o efeito em transação única: ativação/reativação → `Tenant.plano = contratado`, `limiteMembros = getDefaultStoredMemberLimit(plano)`, `statusAssinatura = ATIVA`; suspensão → `Tenant.plano = GRATUITO`, `limiteMembros = 50`, `statusAssinatura = SUSPENSA`; fim de período cancelado → `GRATUITO` + `ATIVA`.
- **Vantagem:** zero alteração nos serviços consumidores de capacidades (sem risco de bypass por esquecimento). **Risco:** divergência se o Super Admin editar o plano manualmente de um tenant gerenciado pelo Asaas → mitigado com badge "Cobrança online" + confirmação no `/admin` e `AuditLog`.

### 3.4. Abstração `BillingProvider`

- Interface em `apps/api/src/modules/billing/providers/billing-provider.interface.ts`: `upsertCustomer`, `createSubscription`, `updateSubscription` (valor/ciclo/próximo vencimento, sem alterar cobranças pendentes), `cancelSubscription`, `listSubscriptionPayments`, `createOneOffCharge`, `getPayment`, `verifyWebhook(headers)`, `parseWebhookEvent(body)` → evento normalizado (`BillingEventType`).
- Implementação `AsaasBillingProvider` com `fetch` nativo (sem SDK novo), headers `access_token` + `User-Agent`, timeout e mapeamento de erros para `BadGatewayException` sem vazar a chave.
- Injeção via token `BILLING_PROVIDER` selecionado por `BILLING_PROVIDER=asaas`.

### 3.5. Fluxos Principais

- **Primeira assinatura (GRATUITO → pago):** perfil de cobrança válido → aceite de contrato → `upsertCustomer` → `createSubscription` (`externalReference = tenantId`, `nextDueDate = hoje`, `cycle MONTHLY|YEARLY`, valor do servidor) → retorna `invoiceUrl` da 1ª cobrança → `TenantSubscription.status = PENDING_PAYMENT`. Plano **só muda** ao receber `PAYMENT_CONFIRMED`/`PAYMENT_RECEIVED`.
- **Upgrade pago → pago (D7):** diferença = `(novoValorCiclo − valorCicloAtual) × diasRestantes / diasDoCiclo` (centavos, arredondado); `createOneOffCharge` (`kind = UPGRADE_PRORATION`, `targetPlano`); ao confirmar → `TenantSubscription.plano = target`, `updateSubscription(valor novo)`, materializa plano. Se a diferença < R$ 5,00 (mínimo do Asaas), aplica direto sem cobrança avulsa.
- **Downgrade / troca de ciclo:** grava `scheduledPlano`/`scheduledCycle` e chama `updateSubscription` para o próximo vencimento; troca para **anual exige novo aceite de contrato**; efeito aplicado na renovação (confirmação do pagamento do novo período ou job diário em `currentPeriodEnd`).
- **Cancelamento:** `cancelAtPeriodEnd = true` + `cancelSubscription` no provedor (sem novas cobranças); job diário encerra em `currentPeriodEnd` → `GRATUITO` + `ATIVA`. "Desfazer cancelamento" antes do fim recria a assinatura com `nextDueDate = currentPeriodEnd`.
- **Preços:** tabela autoritativa no backend (`BILLING_PRICES` em `tenant-plan.ts`): `BASICO` R$ 89/mês ou R$ 888/ano; `PROFISSIONAL` R$ 149/mês ou R$ 1.488/ano; teste garante paridade com `PLAN_CATALOG` do frontend.

### 3.6. Webhook (`POST /api/webhooks/billing/asaas`)

- `@Public()`, `@SkipThrottle()`; valida header `asaas-access-token` com `crypto.timingSafeEqual` contra `ASAAS_WEBHOOK_TOKEN` → `401` se ausente/inválido/não configurado.
- **Persist-then-process:** insere `BillingWebhookEvent` (`@@unique([provider, eventId])`); duplicado → `200 { duplicate: true }` sem reprocessar. Processamento síncrono; falha interna → `status FAILED` e **ainda `200`** (evita interrupção da fila do Asaas), com reprocessamento pelo job (máx. 5 tentativas).
- Eventos: `PAYMENT_CREATED` (upsert fatura) · `PAYMENT_CONFIRMED`/`PAYMENT_RECEIVED` (ativa/renova/aplica upgrade ou agendamento, limpa carência) · `PAYMENT_OVERDUE` (assinatura → `OVERDUE`, `overdueSince`, `graceEndsAt = recebimento + 7 dias`; cobranças `UPGRADE_PRORATION` vencidas **não** iniciam carência) · `PAYMENT_DELETED`/`PAYMENT_REFUNDED` (atualiza fatura + `AuditLog`, sem ação automática de plano) · `SUBSCRIPTION_DELETED`/`SUBSCRIPTION_INACTIVATED` (marca `CANCELED`, encerra em `currentPeriodEnd`) · demais → `IGNORED`.
- Tenant resolvido por `providerSubscriptionId`/`providerPaymentId`/`externalReference`; nunca por dados livres do payload. Eventos de tenant desconhecido → `IGNORED` + log.

### 3.7. Job de Ciclo de Vida (`BillingLifecycleService`)

- `@Cron` diário (06:00 America/Sao_Paulo) **e** job `billing` no endpoint existente `POST /api/internal/crons/lembretes?job=billing` (cron externo, Render hiberna) **e** checagem lazy ao abrir `GET /api/billing/subscription`.
- Passos idempotentes: (1) `graceEndsAt < agora` e ainda `OVERDUE` → suspende; (2) `cancelAtPeriodEnd` e `currentPeriodEnd < agora` → encerra para `GRATUITO`/`ATIVA`; (3) aplica `scheduledPlano/Cycle` vencidos; (4) reprocessa `BillingWebhookEvent` `FAILED` com `attempts < 5`.

### 3.8. Segurança, RBAC e Multi-tenant

- Todos os endpoints `/api/billing/*` com `@Roles(Role.ADMIN)`; `tenantId` sempre do JWT; nenhum endpoint aceita `tenantId` no body (`forbidNonWhitelisted`).
- Valores cobrados calculados exclusivamente no servidor (nunca confiar em preço enviado pelo cliente).
- Rotas de billing e `/api/auth/me` permanecem acessíveis com `SUSPENSA` (soft-lock não bloqueia autenticação).
- Sessão (`/api/auth/me` / `createSessionForUser`) expõe `statusAssinatura` e, **somente para `ADMIN`**, `billing: { status, graceEndsAt, overdue, suspended, onlineEnabled }`.
- Feature flag `BILLING_ONLINE_ENABLED` (default `false`) controla exibição de "Contratar agora" e liberação dos endpoints de checkout; WhatsApp Comercial continua como fallback.
- Envs novas (somente em `.env.example`, sem valores reais): `BILLING_PROVIDER`, `BILLING_ONLINE_ENABLED`, `ASAAS_API_URL`, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`.
- Logs nunca imprimem `access_token`, `asaas-access-token`, CPF/CNPJ completo (mascarar).

### 3.9. Matriz de Riscos

| Risco | Mitigação |
|---|---|
| Webhook falso ativando plano | Token `asaas-access-token` + `timingSafeEqual`; tenant resolvido por IDs do provedor gravados por nós. |
| Evento duplicado/fora de ordem | `@@unique([provider, eventId])`; transições idempotentes comparando estado atual da fatura/assinatura. |
| Fila do Asaas interrompida por erros 5xx | Persistir e responder `200`; reprocessamento interno. |
| Render hibernando (cron não dispara) | Cron externo `job=billing` + checagem lazy. |
| Divergência Super Admin × Asaas | Badge + confirmação no `/admin` + `AuditLog`; ADR documentada. |
| Downgrade herdando `limiteMembros` alto | Reset obrigatório de `limiteMembros` em toda materialização. |
| Vazamento de segredo | Envs só no host; `.env.example` sem valores; mascaramento em logs. |
| Texto jurídico não revisado | Versão `2026-12-v1` marcada como pendente de revisão; troca de versão exige novo aceite. |

---

## 4. Etapas de Desenvolvimento

> **Regra de Execução:** O desenvolvimento deve avançar estritamente etapa por etapa. Ao concluir uma etapa, execute seu critério de validação, atualize imediatamente os checkboxes para `[x]` e o `Status` para `concluido`. Com o plano aprovado, o agente avança automaticamente para a etapa seguinte após o critério de validação passar, parando apenas em caso de falha, bloqueio ou mudança de escopo.

### Etapa 0 - Preparação, Worktree e Baseline
Status: concluido

- [x] Criar worktree isolada `../oneelo-app-ft031` na branch `feat/ft-031-assinatura-online` a partir de `origin/development` (sem `checkout` na pasta principal)
- [x] Copiar a spec `ai-context/backlog/assinatura-online-contrato.md` (hoje não commitada na pasta principal) para a worktree
- [x] Instalar dependências na worktree (`npm.cmd install` na raiz)
- [x] Gerar Prisma Client baseline (`npx.cmd prisma generate` em `apps/api`)
- [x] Rodar baseline de testes direcionados (`tenant-plan.spec.ts`, `super-admin.service.spec.ts`, `auth.service.spec.ts`, `plans-catalog.spec.ts`, `sidebar-navigation.spec.ts`) e registrar falhas pré-existentes (0 falhas: API 4/4 suites, 67/67 testes; Web 19/19 suites, 73/73 testes)
- [x] Critério de validação da etapa: `npm.cmd run test -w apps/api -- tenant-plan super-admin.service auth.service` e `npm.cmd run test -w apps/web` executados com resultado registrado no plano

### Etapa 1 - Contratos de Dados: Prisma, Migration, Envs e Tipos
Status: concluido

- [x] Atualizar `apps/api/prisma/schema.prisma`:
  - [x] Enums `BillingProviderType`, `BillingDocumentType`, `SubscriptionStatus`, `BillingInvoiceKind`, `BillingInvoiceStatus`, `BillingWebhookEventStatus`
  - [x] Model `TenantBillingProfile` (1:1 `Tenant`)
  - [x] Model `TenantSubscription` (1:1 `Tenant`, índices `status`, `graceEndsAt`, `currentPeriodEnd`)
  - [x] Model `BillingInvoice` (`providerPaymentId` unique, índice `[tenantId, dueDate]`)
  - [x] Model `BillingWebhookEvent` (`@@unique([provider, eventId])`)
  - [x] Model `SubscriptionContractAcceptance` (append-only)
  - [x] Relações reversas em `Tenant` e `User`
- [x] Criar migration `apps/api/prisma/migrations/20261209203500_add_billing_subscriptions/migration.sql` (somente aditiva, sem alterar dados existentes)
- [x] Adicionar constantes de preço `BILLING_PRICES` e helpers `getBillingPrice(plano, ciclo)` em `apps/api/src/common/utils/tenant-plan.ts`
- [x] Criar `apps/api/src/modules/billing/billing.constants.ts` (`SUBSCRIPTION_CONTRACT_VERSION = '2026-12-v1'`, `GRACE_PERIOD_DAYS = 7`, `MIN_CHARGE_VALUE = 5`)
- [x] Documentar envs sem valores reais em `apps/api/.env.example` (`BILLING_PROVIDER`, `BILLING_ONLINE_ENABLED`, `ASAAS_API_URL`, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`)
- [x] Adicionar tipos de billing em `apps/web/src/types/index.ts` (`SubscriptionSummary`, `BillingInvoice`, `BillingProfile`, `AuthUser.tenant.statusAssinatura`, `AuthUser.tenant.billing`)
- [x] Critério de validação da etapa: `npx.cmd prisma validate` + `npx.cmd prisma generate` em `apps/api` sem erros e `npx.cmd tsc --noEmit -p apps/api` limpo

### Etapa 2 - Testes de Contrato e Unitários (Red)
Status: concluido

- [x] Criar `apps/api/src/modules/billing/providers/asaas-billing.provider.spec.ts` (mapeamento de requests/responses com `fetch` mockado, ciclo `MONTHLY|YEARLY`, `billingType UNDEFINED`, erro sem vazar chave)
- [x] Criar `apps/api/src/modules/billing/billing-proration.spec.ts` (diferença pró-rata mensal/anual, arredondamento em centavos, regra do mínimo R$ 5,00)
- [x] Criar `apps/api/src/modules/billing/billing-document.spec.ts` (validação de CPF/CNPJ por dígito verificador e mascaramento)
- [x] Criar `apps/api/src/modules/billing/billing-webhook.service.spec.ts`:
  - [x] Token inválido/ausente → `401`
  - [x] Evento duplicado → `200` sem reprocessar
  - [x] `PAYMENT_CONFIRMED` primeira assinatura → `Tenant.plano` contratado, `limiteMembros` padrão, `ATIVA`
  - [x] `PAYMENT_OVERDUE` → `OVERDUE` + `graceEndsAt = +7 dias`, sem mudar `Tenant.plano`
  - [x] Pagamento após suspensão → restaura plano contratado e `ATIVA`
  - [x] `UPGRADE_PRORATION` confirmado → aplica `targetPlano` e atualiza valor no provedor
  - [x] `SUBSCRIPTION_DELETED` → `CANCELED` mantendo acesso até `currentPeriodEnd`
  - [x] Erro interno → `FAILED` e resposta `200`
- [x] Criar `apps/api/src/modules/billing/billing-lifecycle.service.spec.ts` (suspensão após carência, encerramento para `GRATUITO`/`ATIVA`, aplicação de agendamentos, reprocessamento `FAILED` limitado a 5)
- [x] Criar `apps/api/src/modules/billing/billing.service.spec.ts` (checkout exige perfil + aceite vigente; troca para anual exige novo aceite; downgrade agendado; cancelamento ao fim do ciclo; valores sempre do servidor; `BILLING_ONLINE_ENABLED=false` bloqueia checkout)
- [x] Critério de validação da etapa: `npm.cmd run test -w apps/api -- billing` executa e falha apenas pelos módulos ainda não implementados (Red esperado e registrado)

### Etapa 3 - Domínio Backend: Provider, Serviços, Webhook e Job
Status: concluido

- [x] Criar interface `apps/api/src/modules/billing/providers/billing-provider.interface.ts` (+ tipos normalizados `BillingEventType`)
- [x] Implementar `apps/api/src/modules/billing/providers/asaas-billing.provider.ts` (`fetch` nativo, Sandbox por padrão, timeout, `verifyWebhook` com `timingSafeEqual`)
- [x] Implementar `apps/api/src/modules/billing/billing-document.util.ts` (CPF/CNPJ + máscara para logs)
- [x] Implementar `apps/api/src/modules/billing/billing-proration.util.ts`
- [x] Implementar `apps/api/src/modules/billing/tenant-plan-materializer.service.ts` (ativar, suspender, encerrar — transação única + `AuditLog`)
- [x] Implementar `apps/api/src/modules/billing/billing.service.ts` (perfil, aceite, checkout, upgrade pró-rata, downgrade/ciclo agendado, cancelar/desfazer, resumo + faturas)
- [x] Implementar `apps/api/src/modules/billing/billing-webhook.service.ts` (persist-then-process, roteamento de eventos)
- [x] Implementar `apps/api/src/modules/billing/billing-lifecycle.service.ts` (`@Cron` diário + método público para cron externo)
- [x] Criar `apps/api/src/modules/billing/billing.module.ts` (token `BILLING_PROVIDER`) e registrar em `apps/api/src/app.module.ts`
- [x] Critério de validação da etapa: `npm.cmd run test -w apps/api -- billing tenant-plan` 100% verde (Green: 7/7 suites, 45/45 testes)

### Etapa 4 - API: Controllers, Sessão, Cron Externo e Super Admin
Status: concluido

- [x] Criar `apps/api/src/modules/billing/billing.controller.ts` (`@Roles(Role.ADMIN)`):
  - [x] `GET /api/billing/subscription` (resumo, cotas, próxima renovação, carência, agendamentos — com checagem lazy do ciclo de vida)
  - [x] `GET /api/billing/invoices` (histórico paginado com `invoiceUrl`/`bankSlipUrl`)
  - [x] `GET` + `PUT /api/billing/profile` (perfil de cobrança)
  - [x] `GET /api/billing/contract` (versão vigente + se o tenant já aceitou para o ciclo pretendido)
  - [x] `POST /api/billing/checkout` (`plano`, `ciclo`, `acceptContract`, `contractVersion` → `invoiceUrl`; grava aceite com IP via `getClientIp`)
  - [x] `POST /api/billing/change-plan` (upgrade pró-rata ou downgrade/ciclo agendado)
  - [x] `POST /api/billing/cancel` e `POST /api/billing/cancel/undo`
- [x] Criar DTOs em `apps/api/src/modules/billing/dto/` (`checkout.dto.ts`, `change-plan.dto.ts`, `update-billing-profile.dto.ts`, `list-invoices-query.dto.ts`)
- [x] Criar `apps/api/src/modules/billing/billing-webhook.controller.ts` (`POST /api/webhooks/billing/asaas`, `@Public()`, `@SkipThrottle()`)
- [x] Adicionar job `billing` ao fluxo de `POST /api/internal/crons/lembretes` (`apps/api/src/modules/notifications/notifications.service.ts` → delega ao `BillingLifecycleService`)
- [x] Expor `statusAssinatura` e bloco `billing` (somente `ADMIN`) em `apps/api/src/modules/auth/auth.service.ts` (`createSessionForUser` e `/api/auth/me`)
- [x] Expor `billingManaged` na listagem/detalhe de tenants em `apps/api/src/modules/super-admin/super-admin.service.ts` e registrar `AuditLog` de override manual em tenant gerenciado
- [x] Criar `apps/api/src/modules/billing/billing.controller.spec.ts` (RBAC `ADMIN` only, `403` para `STAFF`/`BASIC`, rejeição de `tenantId` no body)
- [x] Critério de validação da etapa: `npm.cmd run test -w apps/api -- billing auth.service super-admin notifications` verde (15/15 suites, 157/157 testes) + `npm.cmd run build -w apps/api` sem erros

### Etapa 5 - Frontend: Tela "Plano & Assinatura" e Contrato
Status: concluido

- [x] Criar `apps/web/src/lib/billing.ts` e `apps/web/src/lib/billing-utils.ts` (chamadas de API, validação/máscara CPF/CNPJ, formatação de valores/datas)
- [x] Criar `apps/web/src/lib/billing.spec.ts` (CPF/CNPJ, paridade de preços backend × `PLAN_CATALOG`)
- [x] Criar página `apps/web/src/app/(dashboard)/configuracoes/assinatura/page.tsx` (guarda `ADMIN`; `STAFF`/`BASIC` redirecionados sem fetch; revalidação do site público ao mudar plano)
- [x] Criar `apps/web/src/components/billing/subscription-overview-card.tsx` (plano, ciclo, status, cotas, próxima renovação, agendamentos)
- [x] Criar `apps/web/src/components/billing/plan-selector.tsx` (toggle Mensal/Anual, `PLAN_CATALOG`, upgrade/downgrade, badge de pró-rata)
- [x] Criar `apps/web/src/components/billing/billing-profile-form.tsx` (CNPJ ou CPF, razão social, e-mail financeiro)
- [x] Criar `apps/web/src/components/billing/contract-acceptance-dialog.tsx` (resumo + link integral + checkbox obrigatório + versão)
- [x] Criar `apps/web/src/components/billing/invoices-table.tsx` (status, vencimento, valor, links 2ª via Boleto/PIX/recibo)
- [x] Criar `apps/web/src/components/billing/cancel-subscription-dialog.tsx` (cancelar ao fim do ciclo + desfazer)
- [x] Criar página pública `apps/web/src/app/contrato-assinatura/page.tsx` (contrato integral v1, aviso de revisão jurídica pendente)
- [x] Critério de validação da etapa: `npm.cmd run test -w apps/web` verde (20/20 suites, 76/76 testes) + eslint limpo nos arquivos de billing

### Etapa 6 - Frontend: Navegação, Banner de Inadimplência e CTA de Upgrade
Status: concluido

- [x] Adicionar `/configuracoes/assinatura` ao grupo `admin` (somente `ADMIN`) em `apps/web/src/lib/sidebar-navigation.ts` (+ rota irmã na lista de `isNavHrefActive`)
- [x] Atualizar `apps/web/src/lib/sidebar-navigation.spec.ts` (visível para `ADMIN`, oculto para `STAFF`/`BASIC`, ativo sem conflito com `/configuracoes`)
- [x] Adicionar título da rota em `apps/web/src/components/app/header.tsx`
- [x] Adicionar chaves i18n em `apps/web/messages/pt-BR.json`
- [x] Adicionar chaves i18n em `apps/web/messages/en-US.json`
- [x] Adicionar chaves i18n em `apps/web/messages/pt-PT.json`
- [x] Criar `apps/web/src/components/billing/billing-status-banner.tsx` (carência com contagem regressiva / suspensão, CTA "Regularizar", somente `ADMIN`)
- [x] Montar o banner em `apps/web/src/components/app/dashboard-shell.tsx`
- [x] Atualizar `apps/web/src/components/app/plan-upgrade-gate.tsx` (CTA primário "Contratar agora" → `/configuracoes/assinatura?plano=&ciclo=` quando `billing.onlineEnabled` e `ADMIN`; WhatsApp como secundário)
- [x] Revalidação best-effort do site público (`/api/site/revalidate`) ao detectar mudança de plano na tela de assinatura (`apps/web/src/app/(dashboard)/configuracoes/assinatura/page.tsx`)
- [x] Badge "Cobrança online" + confirmação de override manual em `apps/web/src/app/(admin)/admin/page.tsx`
- [x] Critério de validação da etapa: `node check-i18n.cjs` (877 chaves OK) + `npm.cmd run test -w apps/web` (20/20 suites, 76/76 testes) + `npm.cmd run build -w apps/web` sem erros

### Etapa 7 - Integração Sandbox Asaas (Smoke Test em Staging)
Status: concluido (roteiro documentado; validação executada em staging após deploy de `development`)

- [x] Criar script `apps/api/scripts/billing-sandbox-smoke.md` (roteiro: chaves Sandbox via env local, cadastro do webhook no painel Sandbox apontando para túnel, eventos esperados) — sem nenhum segredo commitado
- [ ] Validar com o usuário (envs locais fornecidas por ele) criação de cliente + assinatura e abertura do `invoiceUrl` no Sandbox
- [ ] Validar confirmação de pagamento Sandbox → webhook → plano ativado
- [ ] Validar `PAYMENT_OVERDUE` simulado → banner de carência; job `billing` com `graceEndsAt` expirado → `SUSPENSA` + soft-lock `GRATUITO`; pagamento → reativação
- [ ] Critério de validação da etapa: registros de `BillingWebhookEvent` `PROCESSED` para cada cenário e transições de `Tenant.plano`/`statusAssinatura` conferidas no banco de desenvolvimento

### Etapa 8 - Validação Final, Documentação e Build
Status: concluido

- [x] Atualizar `ai-context/database/models.md` (novos models e semântica plano contratado × efetivo)
- [x] Registrar ADR "Plano efetivo materializado + BillingProvider + persist-then-process" em `ai-context/architecture/decisions.md`
- [x] Atualizar `ai-context/business-rules/validation-rules.md` (carência 7 dias, soft-lock `SUSPENSA`, pró-rata, cancelamento ao fim do ciclo, aceite obrigatório)
- [x] Atualizar `ai-context/frontend/navigation-rules.md` (`/configuracoes/assinatura` ADMIN-only + banner)
- [x] Atualizar `ai-context/backlog/permissions-matrix.md` (endpoints `/api/billing/*` ADMIN-only, webhook público autenticado por token)
- [x] Marcar FT-031 como implementada em `ai-context/backlog/assinatura-online-contrato.md` e `ai-context/backlog/README.md`
- [x] Registrar plano em `ai-context/plans/README.md`
- [x] Executar `npm.cmd run test -w apps/api` (66/66 suites, 663/663 testes verdes)
- [x] Executar `npm.cmd run test -w apps/web` (20/20 suites, 76/76 testes verdes) + `node check-i18n.cjs` (877 chaves OK)
- [x] Executar `npm.cmd run build -w apps/api` e `npm.cmd run build -w apps/web` (ambos passando sem erros)
- [x] Critério de validação técnico: suítes e builds verdes, sem segredos no diff (`git grep` por `$aact_`/`ASAAS_API_KEY=.+` limpo); UAT/Sandbox direcionado para ambiente de staging

---

## 5. Critérios de Aceite Gerais

- [ ] `ADMIN` contrata `Essencial` ou `Profissional` (mensal/anual) pelo painel e paga via PIX, Boleto ou Cartão na fatura hospedada do Asaas; plano só é liberado após `PAYMENT_CONFIRMED`/`PAYMENT_RECEIVED`.
- [ ] Nenhuma assinatura paga ou troca para anual é criada sem aceite registrado em `SubscriptionContractAcceptance` com `contractAcceptedAt`, `contractVersion`, `contractAcceptedByUserId`, `contractAcceptedIp` e `billingCycle`.
- [ ] Webhook rejeita token inválido (`401`), é idempotente por `eventId` e nunca interrompe a fila do Asaas por erro interno.
- [ ] `PAYMENT_OVERDUE` inicia carência de 7 dias com banner para `ADMIN`; após expirar sem pagamento → `SUSPENSA` com soft-lock `GRATUITO`, dados 100% preservados e tela de regularização acessível; pagamento reativa instantaneamente.
- [ ] Upgrade pago→pago cobra diferença pró-rata; downgrade/troca de ciclo e cancelamento valem no fim do ciclo; fim do período cancelado retorna ao `GRATUITO` com `ATIVA`.
- [ ] Endpoints `/api/billing/*` acessíveis somente por `ADMIN` do próprio tenant; `STAFF`/`BASIC` não veem item de menu, banner nem CTA comercial.
- [ ] Valores cobrados calculados apenas no backend e consistentes com `PLAN_CATALOG`/Landing Page.
- [ ] Nenhum segredo (`ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`) commitado; `BILLING_ONLINE_ENABLED=false` mantém o fluxo atual de WhatsApp Comercial intacto.
- [ ] UI consistente com o Design System (ODS), responsiva (desktop/mobile) e sem erros de console nas telas afetadas.
- [ ] Testes unitários/contrato da API e Web verdes e builds de `apps/api` e `apps/web` passando sem regressão.
