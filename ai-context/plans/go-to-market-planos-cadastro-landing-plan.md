# Plano - Go-To-Market One Elo: Governança de Planos, Auto-Cadastro Gratuito e Nova Landing Page (FT-025 + FT-026 + FT-027)

Status geral: concluido  
Data de criação: 2026-11-29  
Branch sugerida para implementação: feature/go-to-market-planos-cadastro-landing  

## Planos e Referências Relacionados

- [Template Oficial de Planos](PLAN_TEMPLATE.md)
- [Backlog FT-025: Governança de Planos, Preços e Contato Comercial](../backlog/governanca-planos-precos.md)
- [Backlog FT-026: Auto-Cadastro Self-Service Gratuito (`/comecar`)](../backlog/auto-cadastro-igreja-gratuito.md)
- [Backlog FT-027: Redesign Completo da Landing Page Comercial (`/`)](../backlog/redesign-landing-page-comercial.md)
- [Backlog IMP-012: Refatoração da Sidebar (contrato `lockedRoutes` concluído)](../backlog/refatoracao-sidebar-navegacao.md)
- [Plano IMP-012: Refatoração da Sidebar (Concluído)](refatoracao-sidebar-navegacao-plan.md)
- [Regras de Navegação e Sidebar](../frontend/navigation-rules.md)
- [Decisões de RBAC e Autorização](../architecture/rbac-decisions.md)
- [OneElo Design System (ODS)](../../ai-core/skills/oneelo-design-system/README.md)
- [Padrão de Formulários ODS](../../ai-core/skills/oneelo-design-system/FORM_STANDARD.md)

---

## 1. Objetivo da Entrega

Unificar a estrutura comercial e de aquisição self-service do **One Elo** em uma entrega sequencial na branch única `feature/go-to-market-planos-cadastro-landing`, cobrindo três frentes interdependentes na ordem técnica correta (**Travas de Plano → Auto-Cadastro Gratuito → Vitrine Comercial**):

1. **Governança de Planos, Cotas e Contato Comercial (`FT-025`):** centralizar `PlanCapabilities` e `PLAN_LABELS` (`Gratuito`, `Essencial`, `Profissional`), corrigir bugs pré-existentes de contagem de membros (`VISITANTE` ilimitado e off-by-one na importação), aplicar bloqueios no backend (inclusive no Super Admin) e travas visuais com `<PlanUpgradeGate />` no frontend (`ADMIN`) / guarda neutra (`STAFF`/`BASIC`), implementar soft-lock seguro em downgrades (preservando dados, tema salvo e validação QR de carteirinhas já emitidas; mantendo exportação síncrona em PDF/PNG de Escalas e Agenda liberada no `GRATUITO` sem consumir Storage), adicionar `PlatformConfig` configurável no `/admin` com revalidação sob demanda e evoluir a gestão operacional de `Lead`.
2. **Auto-Cadastro Self-Service de Novas Igrejas (`FT-026`):** entregar a jornada pública `/comecar` + `/termos` + `/privacidade` na identidade Azul oficial **One Elo** (aplicada localmente sem alterar `:root`), com provisionamento atômico de `Tenant` (`GRATUITO`, 50 membros, `ATIVA`, `SELF_SERVICE`) + `Membro` + `User` (`ADMIN`) + `FinancePermission` (`FINANCE_MANAGER`), tratamento de race condition `P2002`, Cloudflare Turnstile fail-closed em produção, rate limit e login automático imediato no `/dashboard`.
3. **Redesign Completo da Landing Page Comercial (`FT-027`):** reescrever `apps/web/src/app/page.tsx` como Server Component SEO com Next.js Data Cache (`revalidate: 300`, tag `'platform-contact'`) e timeout curto com fallback resiliente no Render Free, publicar `sitemap.ts` e `robots.ts`, consumindo o catálogo único `plans-catalog.ts` e o contato comercial configurável `GET /api/public/platform-contact`, com Hero, Vitrine Real de módulos, tabela Mensal × Anual, badges `"Em breve"` para itens de roadmap e FAQ comercial.

---

## 2. Contexto e Diagnóstico

A auditoria cruzada do código real revelou dependências críticas e bugs pré-existentes que tornam a execução unificada mais segura (uma única migration Prisma, contratos compartilhados e zero colisão de rotas):

1. **Contratos atuais de plano e bugs pré-existentes na contagem de membros (`tenant-plan.ts`, `membros.service.ts`, `member-import.service.ts`):**
   - `apps/api/src/common/utils/tenant-plan.ts` controla apenas `limiteMembros` e `canUseCustomDomain`; não há matriz de capacidades (`PlanCapabilities`), nem limites de `maxAdminStaffUsers` ou `maxActiveMinistries`, nem bloqueios para Financeiro/PIX, Central de Documentos, Carteirinhas, Importação em Lote, Paletas/HEX ou Site Institucional.
   - `apps/api/src/common/filters/http-exception.filter.ts` repassa apenas `message`, `code`, `requerConfirmacao` e `conflitos`, descartando campos estruturados adicionais (`feature`, `limit`, `current`, `max`, `requiredPlan`).
   - `MembrosService.create()` (`membros.service.ts:195-204`) conta todos os membros não deletados sem filtrar `status: StatusMembro.ATIVO` e aplica cota mesmo ao cadastrar `VISITANTE` (violando `Visitantes: Ilimitado`); `MemberImportService` (`member-import.service.ts:605, 902-904, 917`) também omite `status: ATIVO` e tem erro *off-by-one* em `!canAddMember(tenant, totalAtivos + toCreate.length)` (rejeitando o preenchimento exato da cota).
   - Os bloqueios existentes de limite de membros interpolam o enum cru `BASICO` nas mensagens; `domain-setup-card.tsx` e `admin/page.tsx` também exibem `BASICO` / `Básico`.
2. **Brechas concretas em downgrade, Storage, revalidação ISR e isolamento público:**
   - `WebsiteService.resolvePublicDomain()` não checa `tenant.plano`, permitindo que domínios próprios continuem resolvendo no `middleware.ts` após downgrade.
   - `POST /api/site/revalidate` (`apps/web/src/app/api/site/revalidate/route.ts:52-60`) hoje **rejeita `SUPER_ADMIN` com `403`** e exige cookie do browser (o backend `apps/api` não possui cliente de revalidação ISR); a revalidação ao trocar plano ou `PlatformConfig` deve habilitar `SUPER_ADMIN` nesse endpoint (com suporte à tag `'platform-contact'`) e ser disparada pelo frontend `/admin`.
   - Tanto `PublicJoinClient` (`/[slug]/cadastro`) quanto `LoginClient` (`/login?igreja=[slug]`) renderizam links *"Voltar para o site"* apontando para `/${slug}`, o que causaria `404` em tenants `GRATUITO`; `GET /api/public/tenants/:slug` ainda não expõe `hasPublicSite` nem filtra `customDomain` por plano.
   - `JoinLinkCard` (`/configuracoes`) chama `GET /api/site/config` quando `customDomain` não é passado, e `/configuracoes` + `UsuarioModal` chamam `GET/PATCH /api/financeiro/permissions*` — ambos gerariam `403` no console em tenants `GRATUITO` se não forem guardados por `planCapabilities`.
   - `SuperAdminService.updateTenant()` sobrescreve `limiteMembros` somente quando `dto.limiteMembros === undefined` — se a requisição enviar o valor antigo (`999999`) ao rebaixar um tenant para `GRATUITO`, o override contratual manteria o tenant ilimitado; e `SuperAdminService.createTenant()` ainda herda `statusAssinatura: TRIAL` do schema mesmo para `GRATUITO`.
   - `EscalasService.persistExportDocument` e `EventosService.persistExportDocument` sobem em background uma cópia do PDF/PNG já retornado sincronamente para o Supabase Storage (`tenant-documents`) apenas para alimentar a Central de Documentos; pular `persistExportDocument` quando `!documentCenter` mantém o download síncrono PDF/PNG 100% funcional no `GRATUITO` sem gerar custo de Storage órfão.
   - `DocumentsController` não exige `@Roles(Role.ADMIN, Role.STAFF)` em `GET /api/documents/history` nem valida plano em `GET /api/documents/jobs/:id` e `GET /api/documents/:id/download`.
   - `CarteirinhaModal` renderiza o cartão digital no cliente em 3 rotas (`/membros`, `/personal-panel`, `/meu-perfil`) e só chama `/api/documents/jobs` no download do PDF — exigindo trava tanto no backend quanto na UI das 3 telas.
   - `IMP-012` já entregou em `development` o contrato `lockedRoutes` / `lockedByPlan` em `apps/web/src/lib/sidebar-navigation.ts` e `sidebar.tsx`; resta conectar `planCapabilities` na `sidebar.tsx` e proteger o acesso direto por URL para `STAFF`/`BASIC` nas páginas bloqueadas.
3. **Colisão real de rota para `FT-026`, `ValidationPipe` estrito e proteção de `Leads`:**
   - `PublicSolicitacoesController` (`MembrosModule`, importado na linha 41 de `app.module.ts`) já registra `@Controller('public/tenants')` com `@Get(':slug')`, o que capturaria `GET /api/public/tenants/check-slug` como `:slug` e devolveria `404`.
   - `apps/api/src/main.ts:28-29` configura `ValidationPipe` global com `whitelist: true` **e `forbidNonWhitelisted: true`** — exigindo declarar explicitamente o honeypot `website?: string` nos DTOs públicos (para não devolver `400` quando vier vazio `""`), enquanto omitir `tenantId` em `CreateLeadDto` já rejeita qualquer tentativa de spoofing com `400`.
   - `LeadsController` (`POST /api/leads`) hoje é `@Public()` sem `@UseGuards(ThrottlerGuard)` nem honeypot.
4. **Landing Page atual (`apps/web/src/app/page.tsx`) e renderização dinâmica por `next-intl`:**
   - Arquivo único `'use client'` (627 linhas), sem `metadata` SEO própria, paleta `indigo + teal` antiga, apenas 4 módulos básicos, sem tabela de planos/preços e sem `sitemap.ts`/`robots.ts`.
   - Como `RootLayout` (`apps/web/src/app/layout.tsx:51-52`) lê `cookies()` via `getLocale()` (`i18n/request.ts:6`), todas as rotas filhas rodam em renderização dinâmica (`ƒ`), de modo que `export const revalidate = 60` sozinho não cria page-level ISR — a resiliência contra cold start do Render Free deve usar Next.js Data Cache (`next: { revalidate: 300, tags: ['platform-contact'] }`) + `AbortSignal.timeout(2500)` + fallback imediato.
   - Em `apps/web/src/app/globals.css:7-35`, `:root` usa Índigo (`#4f46e5`, empregado no `/admin`); portanto, `/`, `/comecar`, `/termos` e `/privacidade` devem aplicar a paleta Azul `#0f2f73` localmente sem alterar `:root`.

---

## 3. Decisões de Arquitetura, Riscos e Engenharia

1. **Migration Prisma única e coesa (`apps/api/prisma/schema.prisma`):**
   - Criar `PlatformConfig` singleton (`id String @id @default("default")`, `commercialWhatsapp String?`, `commercialEmail String?`, `whatsappGreetingTemplate String?`, `updatedByUserId String?`, `updatedAt DateTime @updatedAt`).
   - Criar enums `TenantOrigin` (`SUPER_ADMIN`, `SELF_SERVICE`), `BillingCycle` (`MENSAL`, `ANUAL`), `LeadOrigin` (`LANDING`, `UPGRADE_DASHBOARD`) e `LeadStatus` (`NOVO`, `CONTATADO`, `CONVERTIDO`).
   - Adicionar em `Tenant`: `origemCadastro TenantOrigin @default(SUPER_ADMIN)`, `termsAcceptedAt DateTime?`, `termsVersion String?`.
   - Evoluir `Lead`: `planoInteresse Plano?`, `ciclo BillingCycle?`, `origem LeadOrigin @default(LANDING)`, `tenantId String?`, `nomeIgreja String?`, `status LeadStatus @default(NOVO)`, `updatedAt DateTime @updatedAt`, com índices em `[status, createdAt]` e `[origem]`.
2. **Contrato de Planos, Correção de Cotas e Erros Estruturados (`403` com `code` explícito):**
   - Padronizar `PLAN_LABELS` (`GRATUITO: 'Gratuito'`, `BASICO: 'Essencial'`, `PROFISSIONAL: 'Profissional'`) e `PlanCapabilities` em `apps/api/src/common/utils/tenant-plan.ts`, incluindo `documentCenter` (`false | true | true`).
   - Padronizar status HTTP `403` para `PLAN_FEATURE_RESTRICTED` e `PLAN_LIMIT_REACHED` (preservando compatibilidade com os testes existentes de limite de membros) e atualizar `HttpExceptionFilter` + `ApiError` para propagar `{ code, feature, limit, current, max, requiredPlan }`.
   - Corrigir contagem de membros ativos (`status: StatusMembro.ATIVO`, `deletedAt: null`) em `MembrosService.create` (liberando `VISITANTE`) e `MemberImportService` (corrigindo off-by-one `totalAtivos + toCreate.length > effectiveLimit`).
   - **Cota rígida inclusive no Super Admin:** `SuperAdminService.createTenantUser` também aplica `maxAdminStaffUsers` (`ativo: true && status !== DISABLED`); `SuperAdminService.updateTenant` reseta `limiteMembros` para o padrão do novo plano tanto quando `dto.limiteMembros === undefined` quanto quando `dto.limiteMembros === tenant.limiteMembros` em mudança de plano; `SuperAdminService.createTenant` usa `StatusAssinatura.ATIVA` para `GRATUITO`.
3. **Política exata de Soft-Lock em Downgrade, Storage e Revalidação:**
   - **Nunca apagar dados históricos.**
   - **Tema personalizado e validação QR de carteirinhas:** o que já estava salvo/emitido **não muda** (tema salvo continua renderizando e `GET /api/documents/validar/carteirinha/:id` permanece válido); bloqueia apenas novas trocas para paletas/HEX restritas (permitindo sempre restaurar para o padrão oficial Azul `royal-blue`) e novas emissões/download/abertura da carteirinha no app.
   - **Site Público, Domínio Próprio e PIX:** desativados imediatamente enquanto o plano não comportar (`404` em `/api/public/site/:slug`, `/noticias/:noticiaSlug` e `resolvePublicDomain`; `pixEnabled: false` e `pix: null` na sessão/site).
   - **Revalidação sob demanda pelo `/admin`:** autorizar `SUPER_ADMIN` em `apps/web/src/app/api/site/revalidate/route.ts` (suportando `slug` do tenant e `scope: 'platform-contact'` com `revalidateTag('platform-contact', { expire: 0 })` + `revalidatePath('/')`) e disparar `fetch('/api/site/revalidate')` best-effort em `apps/web/src/app/(admin)/admin/page.tsx` após alterar plano/slug ou salvar `PlatformConfig`.
   - **Central de Documentos × Escalas/Agenda:** `/documentos`, `GET /api/documents/history` (`@Roles(ADMIN, STAFF)`), `GET /api/documents/jobs/:id` e `GET /api/documents/:id/download` respeitam `documentCenter` e as flags por tipo de documento; em `EscalasService` e `EventosService`, pular `persistExportDocument` quando `!planCapabilities.documentCenter`, mantendo o download síncrono PDF/PNG 100% liberado no `GRATUITO` sem consumir Supabase Storage.
4. **Rotas dedicadas de Signup (`@Controller('public/signup')`) e segurança anti-abuso:**
   - Usar `GET /api/public/signup/check-slug` e `POST /api/public/signup` em módulo/controller próprio, eliminando qualquer conflito com `@Controller('public/tenants') @Get(':slug')`.
   - Reutilizar helpers extraídos de cookies (`apps/api/src/common/utils/auth-cookie.util.ts`) e `AuthService.createSessionForUser()`.
   - Cloudflare Turnstile **fail-closed em produção** (`503` se `TURNSTILE_SECRET_KEY` ausente quando `NODE_ENV === 'production'`; bypass somente explícito em `dev/test`).
   - Senha mínima de **8 caracteres** no `/comecar` + `@Throttle` + honeypot `website` declarado opcional no DTO + `409 Conflict` amigável (inclusive capturando `P2002` dentro de `$transaction`) sem vazamento de dados de outras igrejas; no frontend `/comecar`, exibir aviso discreto se o visitante já tiver sessão ativa no navegador.
5. **Segurança de `Lead` sem spoofing:**
   - `POST /api/leads` (`@Public()`, `@UseGuards(ThrottlerGuard)`, `@Throttle`, honeypot `website` declarado opcional no DTO) aceita apenas leads públicos com `origem: LANDING` (sem declarar `tenantId` no DTO, rejeitado com `400` pelo `forbidNonWhitelisted: true`).
   - `POST /api/leads/upgrade` (autenticado) atende o fallback do `<PlanUpgradeGate />`, derivando `tenantId`, `nomeIgreja`, `nome` e `email` diretamente do usuário autenticado no servidor (`origem: UPGRADE_DASHBOARD`).
6. **Catálogo Único no Frontend + Identidade Visual Oficial Azul + UX por Papel + Resiliência no Render Free:**
   - Criar `apps/web/src/lib/plans-catalog.ts` como fonte única de nomes, preços, limites, matriz comparativa (com badges `"Em breve"` para OFX, `.xlsx`, Grupos, Kids, Patrimônio) e interpolação do link WhatsApp — consumido por `<PlanUpgradeGate />` (`FT-025`) e pela Landing Page (`FT-027`).
   - Todas as superfícies institucionais (`/`, `/comecar`, `/termos`, `/privacidade`) usam a **paleta Azul oficial One Elo / Lookup Labs** (`#0f2f73` / `blue-600` / `blue-700` / `sky`) aplicada localmente (sem alterar `:root` Índigo do `/admin`) e a grafia **`One Elo`** (com espaço).
   - Fetch server-side em `apps/web/src/app/page.tsx` para `GET /api/public/platform-contact` protegido com Data Cache (`next: { revalidate: 300, tags: ['platform-contact'] }`) + `AbortSignal.timeout(2500)` + fallback imediato (`commercialWhatsapp: null`), acompanhado de `apps/web/src/app/sitemap.ts` e `apps/web/src/app/robots.ts`.
   - `Sidebar` passa `lockedRoutes` derivados de `user?.tenant?.planCapabilities` para `buildSidebarGroups` (contrato já pronto na `IMP-012`); em acesso direto por URL a rotas bloqueadas pelo plano (`/financeiro/*`, `/configuracoes/site`, `/documentos`), `ADMIN` vê `<PlanUpgradeGate />` e `STAFF`/`BASIC` são redirecionados ou veem estado neutro sem disparar fetches nem exibir CTA comercial.

### Checklist Operacional Pré-Deploy (Auditoria de Tenants Piloto)

Antes de ativar a entrega em produção, executar no Painel Super Admin (`/admin`):
- Listar todos os tenants ativos com `plano = GRATUITO` e verificar quais igrejas piloto reais utilizam Financeiro/PIX, Site Institucional, Central de Documentos/Carteirinhas, Importação em Lote, paletas personalizadas ou possuem > 50 membros ativos / > 2 gestores / > 3 ministérios ativos;
- Promover cada igreja piloto identificada para `BASICO` (*Essencial*) ou `PROFISSIONAL` antes do deploy (ou imediatamente após aplicar a migration em staging/produção);
- Configurar `TURNSTILE_SECRET_KEY` (backend) e `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (frontend) em produção antes de divulgar `/comecar` (fail-closed `503` se ausente em produção);
- Configurar `PlatformConfig` no `/admin` (WhatsApp Comercial, e-mail comercial e template de saudação) ou validar o fallback via `POST /api/leads`.

---

## 4. Etapas de Desenvolvimento

> **Regra de Execução:** O desenvolvimento deve avançar estritamente etapa por etapa. Ao concluir uma tarefa ou etapa, atualize imediatamente seu checkbox para `[x]`, apresente o resumo das validações e **aguarde a autorização explícita do usuário antes de iniciar a etapa seguinte**.

### Etapa 0 - Preparação, Branch, Auditoria de Tenants e Baseline
Status: concluido

- [x] Confirmar branch `development` atualizada preservando arquivos não relacionados no working tree
- [x] Criar branch dedicada `feature/go-to-market-planos-cadastro-landing` a partir de `development`
- [x] Documentar checklist operacional pré-deploy para auditar no Super Admin (`/admin`) igrejas piloto cadastradas como `GRATUITO`, credenciais Turnstile e `PlatformConfig`
- [x] Validar baseline atual de testes e compilação (`npm.cmd test -w apps/api` e `npx.cmd -w apps/web tsc --noEmit`)
- [x] Critério de validação da etapa: Branch criada a partir de `development` e baseline de testes/tipos verde.

### Etapa 1 - Schema Prisma Único, Contrato Central de Planos, Erros Estruturados e Slugs Reservados
Status: concluido

- [x] Atualizar `apps/api/prisma/schema.prisma`:
  - [x] Adicionar enums `TenantOrigin` (`SUPER_ADMIN`, `SELF_SERVICE`), `BillingCycle` (`MENSAL`, `ANUAL`), `LeadOrigin` (`LANDING`, `UPGRADE_DASHBOARD`) e `LeadStatus` (`NOVO`, `CONTATADO`, `CONVERTIDO`)
  - [x] Adicionar campos em `Tenant`: `origemCadastro` (`@default(SUPER_ADMIN)`), `termsAcceptedAt` (`DateTime?`) e `termsVersion` (`String?`)
  - [x] Evoluir `Lead` com `planoInteresse`, `ciclo`, `origem`, `tenantId`, `nomeIgreja`, `status`, `updatedAt` e índices em `[status, createdAt]` e `[origem]`
  - [x] Criar model singleton `PlatformConfig` (`id @default("default")`, `commercialWhatsapp`, `commercialEmail`, `whatsappGreetingTemplate`, `updatedByUserId`, `updatedAt`)
- [x] Gerar e validar migration Prisma única (`npx prisma migrate dev` / `prisma generate`) em `apps/api/prisma/migrations/`
- [x] Expandir `apps/api/src/common/utils/tenant-plan.ts`:
  - [x] Exportar `PLAN_LABELS` (`GRATUITO: 'Gratuito'`, `BASICO: 'Essencial'`, `PROFISSIONAL: 'Profissional'`) e tipos `PlanFeatureKey`, `PlanLimitKey`, `PlanCapabilities`
  - [x] Implementar `getPlanCapabilities(plano)` com todos os limites (`maxActiveMembers`, `maxAdminStaffUsers`, `maxActiveMinistries`) e flags (`customLogo`, `scheduleAgendaExportPdfPng`, `curatedThemePalettes`, `customHexTheme`, `exportXlsx`, `financeiro`, `contribuicoesPix`, `siteInstitucional`, `customDomain`, `memberImportSpreadsheet`, `memberCardIndividual`, `memberCardBatchA4`, `documentCenter`)
  - [x] Implementar `getMinimumPlanForFeature(feature)`, `throwPlanFeatureRestricted(...)` (`403` + `code: 'PLAN_FEATURE_RESTRICTED'`) e `throwPlanLimitReached(...)` (`403` + `code: 'PLAN_LIMIT_REACHED'`)
- [x] Criar serviço reutilizável de enforcement `apps/api/src/common/plan/plan-enforcement.service.ts` (e módulo global `PlanModule`) com helpers `getTenantPlanOrThrow`, `assertFeatureEnabled`, `assertCanAddAdminStaffUser` (contando `role in [ADMIN, STAFF]`, `ativo: true`, `status !== DISABLED`) e `assertCanAddActiveMinistry`
- [x] Atualizar `apps/api/src/common/filters/http-exception.filter.ts` para repassar `feature`, `limit`, `current`, `max` e `requiredPlan` na resposta JSON quando presentes
- [x] Sincronizar slugs reservados (`comecar`, `termos`, `privacidade`, `oneelo`, `lookup`, `planos`, `precos`, `suporte`, `ajuda`, `signup`, `check-slug`) em `apps/api/src/common/constants/reserved-slugs.ts` e `apps/web/src/lib/reserved-slugs.ts`
- [x] Atualizar/criar testes unitários em `apps/api/src/common/utils/tenant-plan.spec.ts` e `apps/api/src/common/filters/http-exception.filter.spec.ts`
- [x] Critério de validação da etapa: Migration aplicada sem erros, `npx jest tenant-plan.spec.ts http-exception.filter.spec.ts` e `npm.cmd run build -w apps/api` passando.

### Etapa 2 - Enforcement de Planos, Cotas, Correção de Membros e Soft-Lock no Backend (`FT-025`)
Status: concluido

- [x] Atualizar `apps/api/src/modules/auth/auth.service.ts`:
  - [x] Expor `plano` e `planCapabilities` em `tenant` nos métodos `me()` e `createSessionForUser()`
  - [x] Forçar `pixEnabled = false` quando `!planCapabilities.contribuicoesPix` e `financeCanBootstrap = false` quando `!planCapabilities.financeiro`
  - [x] Aplicar `assertCanAddAdminStaffUser` em `createUser()` (quando `ADMIN`/`STAFF` com `ativo !== false`), `updateUser()` (na promoção `BASIC -> ADMIN/STAFF` e na reativação de `ADMIN`/`STAFF`) e `reactivateDisabledUserInTx()`
  - [x] Aplicar `curatedThemePalettes` e `customHexTheme` em `updateTenantTheme()` (permitindo sempre restaurar para `royal-blue` padrão oficial Azul e preservando tema já salvo em caso de downgrade)
- [x] Atualizar `apps/api/src/modules/super-admin/super-admin.service.ts`:
  - [x] Aplicar `assertCanAddAdminStaffUser` em `createTenantUser()` garantindo que o Super Admin nunca crie usuários acima do limite do plano
  - [x] Garantir em `updateTenant()` o reset defensivo de `limiteMembros` para `getDefaultStoredMemberLimit(dto.plano)` quando `plano` mudar e `dto.limiteMembros` não for informado ou repetir `tenant.limiteMembros` anterior
  - [x] Definir `statusAssinatura: StatusAssinatura.ATIVA` em `createTenant()` quando `plano === Plano.GRATUITO` e retornar `origemCadastro` e `termsAcceptedAt` em `listTenants()`
- [x] Atualizar `apps/api/src/modules/ministerios/ministerios.service.ts`:
  - [x] Aplicar `assertCanAddActiveMinistry` em `create()` e na reativação (`ativo: false -> true`) em `update()`
- [x] Atualizar `apps/api/src/modules/membros/membros.service.ts`:
  - [x] Corrigir `create()` para contar apenas `status: StatusMembro.ATIVO` e pular checagem de cota quando `dto.status !== StatusMembro.ATIVO` (garantindo `VISITANTE` ilimitado)
  - [x] Padronizar erros de limite de membros em `create()`, `update()` e `promoteVisitante()` via `throwPlanLimitReached` usando `PLAN_LABELS` (`Essencial` em vez de `BASICO`)
- [x] Atualizar `apps/api/src/modules/membros/import/member-import.service.ts`:
  - [x] Aplicar `assertFeatureEnabled(tenantId, 'memberImportSpreadsheet')` em `generateTemplate()`, `previewImport()` e `confirmImport()`
  - [x] Filtrar `status: StatusMembro.ATIVO` na contagem de ativos em `previewImport()` e `confirmImport()`, corrigir o off-by-one (`totalAtivos + toCreate.length > effectiveLimit`) e padronizar erro via `throwPlanLimitReached`
- [x] Atualizar `apps/api/src/modules/membros/solicitacoes-cadastro.service.ts`:
  - [x] Padronizar erros de limite de membros via `throwPlanLimitReached`
  - [x] Em `getPublicTenantInfo(slug)`, retornar `hasPublicSite: capabilities.siteInstitucional` e omitir `customDomain` quando `!capabilities.customDomain`
- [x] Atualizar `apps/api/src/modules/financeiro/finance-authorization.service.ts` e `apps/api/src/modules/financeiro/contribuicoes.service.ts`:
  - [x] Validar `planCapabilities.financeiro` antes de `financePermission` e `financeCanBootstrap` em todos os métodos de `FinanceAuthorizationService`
  - [x] Validar `planCapabilities.contribuicoesPix` em `ContribuicoesService` (`/api/minhas-contribuicoes/*`)
- [x] Atualizar `apps/api/src/modules/documents/documents.controller.ts` e `apps/api/src/modules/documents/document-jobs.service.ts`:
  - [x] Adicionar `@Roles(Role.ADMIN, Role.STAFF)` e aplicar `assertFeatureEnabled(tenantId, 'documentCenter')` em `GET /api/documents/history`
  - [x] Validar feature do tipo de documento (`memberCardIndividual` para `CARTEIRINHA_INDIVIDUAL`, `memberCardBatchA4` para `CARTEIRINHAS_LOTE`, `documentCenter` para `RELATORIO`) em `createJob()`, `retryJob()`, `getJob()` e `getDownloadUrl()`
  - [x] Manter `GET /api/documents/validar/carteirinha/:id` (soft-lock QR) 100% liberado
- [x] Atualizar `apps/api/src/modules/escalas/escalas.service.ts` e `apps/api/src/modules/eventos/eventos.service.ts`:
  - [x] Pular `persistExportDocument(...)` quando `!planCapabilities.documentCenter`, mantendo o download síncrono em PDF/PNG de Escalas e Agenda (`scheduleAgendaExportPdfPng: true`) 100% liberado no `GRATUITO` sem consumir Supabase Storage
- [x] Atualizar `apps/api/src/modules/website/website.service.ts`:
  - [x] Aplicar `assertFeatureEnabled(tenantId, 'siteInstitucional')` nos endpoints administrativos do CMS
  - [x] Retornar `404 NotFoundException` em `getPublicSiteData()` e `getPublicNewsBySlug()` quando `!siteInstitucional`
  - [x] Exigir `canUseCustomDomain(tenant.plano)` em `resolvePublicDomain()` (fechando brecha de downgrade no middleware), `setCustomDomain()` e `verifyCustomDomain()`
  - [x] Retornar `pix: null` em `getPublicSiteData()` quando `!planCapabilities.contribuicoesPix`
- [x] Atualizar e expandir testes unitários nos specs afetados (`auth.service.spec.ts`, `super-admin.service.spec.ts`, `ministerios.service.spec.ts`, `membros.service.spec.ts`, `member-import.service.spec.ts`, `solicitacoes-triagem.service.spec.ts`, `financeiro`, `document-jobs.service.spec.ts`, `website.service.spec.ts`)
- [x] Critério de validação da etapa: `npm.cmd test -w apps/api` e `npm.cmd run build -w apps/api` passando 100% sem regressões.

### Etapa 3 - Contato Comercial Configurável (`PlatformConfig`), Evolução de `Lead` e Endpoints Super Admin (`FT-025`)
Status: concluido

- [x] Criar serviço e controller de configuração comercial (`apps/api/src/modules/super-admin/platform-config.service.ts` e rotas em `super-admin.controller.ts` + rota pública):
  - [x] `GET /api/public/platform-contact` (`@Public()`, `@UseGuards(ThrottlerGuard)`, `@Throttle`, `Cache-Control` curto, fallback via `COMMERCIAL_WHATSAPP` / `COMMERCIAL_EMAIL`)
  - [x] `GET /api/admin/platform-config` e `PUT /api/admin/platform-config` (`@Roles(Role.SUPER_ADMIN)`, validação de WhatsApp E.164/e-mail/template e registro em `AuditLog`)
- [x] Evoluir `apps/api/src/modules/leads/`:
  - [x] Atualizar `dto/create-lead.dto.ts` com `planoInteresse`, `ciclo`, `nomeIgreja` e honeypot opcional `website` (`@IsOptional() @IsString() @MaxLength(200)`, compatível com `forbidNonWhitelisted: true`), mantendo `tenantId` fora do DTO (rejeitado com `400`)
  - [x] Proteger `POST /api/leads` com `@UseGuards(ThrottlerGuard)` + `@Throttle({ default: { ttl: 60_000, limit: 10 } })` + descarte silencioso quando `website` preenchido, fixando `origem: LeadOrigin.LANDING`
  - [x] Criar `POST /api/leads/upgrade` (autenticado `ADMIN`/`STAFF`) derivando `tenantId`, `nomeIgreja`, `nome` e `email` do usuário autenticado no servidor e salvando `origem: LeadOrigin.UPGRADE_DASHBOARD`
  - [x] Criar endpoints Super Admin `GET /api/admin/leads` (com filtros de `status`, `origem`, `planoInteresse`) e `PATCH /api/admin/leads/:id` (atualizando `status` + `AuditLog`)
- [x] Criar testes unitários em `apps/api/src/modules/leads/leads.service.spec.ts` e `apps/api/src/modules/super-admin/platform-config.service.spec.ts`
- [x] Critério de validação da etapa: Testes unitários de `leads` e `platform-config` passando e `npm.cmd run build -w apps/api` sem erros.

### Etapa 4 - Provisionamento Atômico Self-Service + Cloudflare Turnstile (`FT-026` Backend)
Status: concluido

- [x] Extrair helpers de cookies de sessão (`isHttpsRequest`, `setAccessTokenCookie`, `syncTenantBrandCookie`, `clearTenantBrandCookie`) para `apps/api/src/common/utils/auth-cookie.util.ts` e refatorar `apps/api/src/modules/auth/auth.controller.ts` para reutilizá-los
- [x] Criar serviço de verificação Turnstile em `apps/api/src/common/security/turnstile.service.ts`:
  - [x] Validar token via `https://challenges.cloudflare.com/turnstile/v0/siteverify` com timeout curto
  - [x] Aplicar política **fail-closed em produção** (`503 ServiceUnavailableException` se `TURNSTILE_SECRET_KEY` ausente quando `NODE_ENV === 'production'`; bypass explícito apenas em desenvolvimento/testes)
- [x] Criar módulo/controller dedicado `apps/api/src/modules/signup/` (`@Controller('public/signup')` — sem colisão com `@Controller('public/tenants') @Get(':slug')`):
  - [x] `GET /api/public/signup/check-slug`: `@Public()`, `@UseGuards(ThrottlerGuard)`, `@Throttle`, valida formato (3–48 chars `^[a-z0-9]+(?:-[a-z0-9]+)*$`) e `isReservedSlug`, retornando exclusivamente `{ available, normalizedSlug, reason? }` sem vazar dados de terceiros
  - [x] `POST /api/public/signup`: `@Public()`, `@UseGuards(ThrottlerGuard)`, `@Throttle`, DTO com honeypot opcional `website`, validação Turnstile, senha mínima de 8 caracteres + confirmação, aceite obrigatório de termos (`acceptTerms: true`), normalização de e-mail/slug/WhatsApp E.164 e unicidade global (`409 Conflict` amigável, incluindo captura de race condition Prisma `P2002` na `$transaction`, sem expor nome de outra igreja)
  - [x] Executar provisionamento atômico em `prisma.$transaction`: criar `Tenant` (`GRATUITO`, `ATIVA`, `limiteMembros: 50`, `origemCadastro: SELF_SERVICE`, `termsAcceptedAt`, `termsVersion`), `Membro` ativo do fundador, `User` (`ADMIN`, `ACTIVE`, `activatedAt`, `onboardingCompletedAt`, `telefoneLogin`), `FinancePermission` (`FINANCE_MANAGER`) e `AuditLog` (`userId: adminUser.id`, IP e metadados LGPD)
  - [x] Emitir cookies `access_token` e `oneelo_tenant_brand` via `auth-cookie.util.ts` + `AuthService.createSessionForUser()`
- [x] Registrar `SignupModule` em `apps/api/src/app.module.ts`
- [x] Criar testes unitários em `apps/api/src/modules/signup/public-signup.service.spec.ts` e `apps/api/src/common/security/turnstile.service.spec.ts`
- [x] Critério de validação da etapa: `npm.cmd test -w apps/api` e `npm.cmd run build -w apps/api` passando 100%, cobrindo rollback atômico, conflitos `409` (inclusive `P2002`), Turnstile fail-closed e emissão de cookies.

### Etapa 5 - Catálogo Único de Planos, `<PlanUpgradeGate />`, Travas Visuais no Dashboard, Revalidação e Super Admin (`FT-025` Frontend)
Status: concluido

- [x] Atualizar `apps/web/src/types/index.ts` com `PlanCapabilities`, `PlanFeatureKey`, `PlatformContact`, `LeadItem`, `TenantOrigin`, `BillingCycle`, `LeadStatus`, `Tenant.origemCadastro`/`termsAcceptedAt`, `AuthUser.tenant.planCapabilities` e campos estruturados em `ApiError`
- [x] Criar `apps/web/src/lib/plans-catalog.ts` (fonte única compartilhada entre `FT-025` e `FT-027` com `PLAN_LABELS`, preços Mensal/Anual, limites, matriz comparativa sinalizando itens `"Em breve"` e helper `buildCommercialWhatsappUrl`) e testes unitários em `apps/web/src/lib/plans-catalog.spec.ts` (`node:test`)
- [x] Criar componente reutilizável `apps/web/src/components/app/plan-upgrade-gate.tsx` (modos página/card e modal, consulta `GET /api/public/platform-contact`, CTA WhatsApp pré-preenchido com nome da igreja e plano ou formulário fallback conectado a `POST /api/leads/upgrade`)
- [x] Integrar `planCapabilities` em `apps/web/src/components/app/sidebar.tsx` montando o `Set<string>` `lockedRoutes` (`/financeiro`, `/configuracoes/site`, `/documentos`) para o contrato `buildSidebarGroups` já implementado na `IMP-012`
- [x] Atualizar `apps/web/src/app/api/site/revalidate/route.ts` autorizando `role === 'SUPER_ADMIN'` e suportando `scope: 'platform-contact'` (`revalidateTag('platform-contact', { expire: 0 })` + `revalidatePath('/')`) além da revalidação por `slug` do tenant
- [x] Aplicar `<PlanUpgradeGate />` (`ADMIN`) e guarda neutra/redirect (`STAFF`/`BASIC`, sem disparar fetches nem CTA comercial) nas telas bloqueadas por plano (mantendo exportação PDF/PNG síncrona de Escalas e Agenda liberada no `GRATUITO`):
  - [x] `apps/web/src/app/(dashboard)/financeiro/page.tsx`, `visualizacao/page.tsx` e `exportacao/page.tsx` (`planCapabilities.financeiro`)
  - [x] `apps/web/src/app/(dashboard)/configuracoes/site/page.tsx` e `apps/web/src/components/app/site/domain-setup-card.tsx` (`siteInstitucional`, `customDomain` e substituição do `{tenantPlano}` cru por `PLAN_LABELS`)
  - [x] `apps/web/src/app/(dashboard)/documentos/page.tsx` (`documentCenter`)
  - [x] `apps/web/src/app/(dashboard)/membros/page.tsx` e `apps/web/src/components/app/member-import-modal.tsx` (`memberImportSpreadsheet`, `memberCardIndividual`, 2 botões de `memberCardBatchA4` e tratamento de `PLAN_LIMIT_REACHED`)
  - [x] `apps/web/src/app/(dashboard)/personal-panel/page.tsx`, `apps/web/src/app/(dashboard)/meu-perfil/page.tsx` e `apps/web/src/components/app/carteirinha-modal.tsx` (`memberCardIndividual` + padronizar fallback `"One Elo"`)
  - [x] `apps/web/src/components/app/tenant-theme-settings.tsx` (`curatedThemePalettes`, `customHexTheme` e preservação do botão "Restaurar padrão")
  - [x] `apps/web/src/app/(dashboard)/configuracoes/page.tsx`, `apps/web/src/components/app/usuario-modal.tsx` e `apps/web/src/components/app/join-link-card.tsx` (ocultar permissão financeira e pular `GET/PATCH /api/financeiro/permissions*` quando `!financeiro`; evitar fetch de `/api/site/config` quando `!customDomain`; exibir limite `maxAdminStaffUsers`)
  - [x] `apps/web/src/app/(dashboard)/ministerios/page.tsx` (tratamento amigável de `PLAN_LIMIT_REACHED` com `<PlanUpgradeGate />`)
- [x] Isolar links de site público em tenants `GRATUITO`:
  - [x] Atualizar `apps/web/src/components/public-site/join/tenant-public.ts` adicionando `hasPublicSite?: boolean`
  - [x] Atualizar `apps/web/src/app/[slug]/cadastro/page.tsx` e `apps/web/src/components/public-site/join/public-join-client.tsx` ocultando *"Voltar ao site"* quando `hasPublicSite === false`
  - [x] Atualizar `apps/web/src/app/(auth)/login/login-client.tsx` ocultando *"Voltar para o site"* quando `church?.hasPublicSite === false`
- [x] Evoluir Painel Super Admin:
  - [x] Atualizar `apps/web/src/app/(admin)/admin/login/page.tsx` padronizando grafia `"One Elo Admin"`
  - [x] Atualizar `apps/web/src/app/(admin)/admin/page.tsx`: trocar `Básico` → `Essencial`, resetar `limiteMembros` para o padrão do plano ao alterar o `<select>` de plano na edição, acionar `POST /api/site/revalidate` best-effort após alterar plano/slug ou salvar `PlatformConfig`, exibir badge e filtro `Self-Service` × `Super Admin`, adicionar aba/seção **Configurações Comerciais** (`GET/PUT /api/admin/platform-config`) e aba/seção **Leads Comerciais** (`GET /api/admin/leads` + atualização de status `NOVO | CONTATADO | CONVERTIDO`)
- [x] Critério de validação da etapa: `npx.cmd tsx --test apps/web/src/lib/plans-catalog.spec.ts apps/web/src/lib/sidebar-navigation.spec.ts`, `npx.cmd -w apps/web tsc --noEmit` e `npx.cmd -w apps/web eslint` nos arquivos modificados/criados passando com 0 erros.

### Etapa 6 - Páginas Públicas de Auto-Cadastro (`/comecar`) e Conformidade LGPD (`/termos`, `/privacidade`) (`FT-026` Frontend)
Status: concluido

- [x] Atualizar `apps/web/src/middleware.ts` adicionando `/comecar`, `/termos` e `/privacidade` em `PUBLIC_PATHS`
- [x] Criar `apps/web/src/app/termos/page.tsx` (Server Component com `metadata` SEO e paleta Azul oficial `#0f2f73` aplicada localmente)
- [x] Criar `apps/web/src/app/privacidade/page.tsx` (Server Component com `metadata` SEO, bases legais LGPD e paleta Azul oficial `#0f2f73` aplicada localmente)
- [x] Criar `apps/web/src/components/public-site/signup/turnstile-widget.tsx` (wrapper cliente resiliente carregando Cloudflare Turnstile quando `NEXT_PUBLIC_TURNSTILE_SITE_KEY` estiver configurada)
- [x] Criar `apps/web/src/components/public-site/signup/church-signup-form.tsx`:
  - [x] Campos da igreja (nome, geração automática + edição de `slug` com validação debounced via `GET /api/public/signup/check-slug` e preview do endereço)
  - [x] Campos do fundador `ADMIN` (nome completo, e-mail, WhatsApp E.164 via `InternationalPhoneInput`, senha >= 8 chars + confirmação)
  - [x] Aviso discreto quando o visitante já possuir sessão ativa no navegador informando que criar nova igreja iniciará sessão nela
  - [x] Checkbox obrigatório de aceite dos Termos (`/termos`) e Privacidade (`/privacidade`), honeypot silencioso `website` e integração com `TurnstileWidget`
  - [x] Tratamento claro de erros (`409` amigável orientando ir para `/login`, `429` rate limit, `503` Turnstile) e pós-cadastro sincronizando `saveCachedTenantPwa` e redirecionando para `/dashboard`
- [x] Criar `apps/web/src/app/comecar/page.tsx` (Server Component com `metadata` SEO, layout em Azul oficial `#0f2f73`, resumo dos benefícios inclusos no plano Gratuito e renderização de `ChurchSignupForm`)
- [x] Critério de validação da etapa: `npx.cmd -w apps/web tsc --noEmit`, `npx.cmd -w apps/web eslint` nos arquivos novos/alterados e `npm.cmd run build -w apps/web` passando sem erros; validação desktop e mobile (`390×844`) de `/comecar`, `/termos` e `/privacidade`.

### Etapa 7 - Redesign Completo da Landing Page Comercial SEO (`/`) (`FT-027` Frontend)
Status: concluido

- [x] Criar componentes modulares da Landing Page em `apps/web/src/components/landing/` na paleta **Azul oficial One Elo / Lookup Labs** (`#0f2f73` / `blue-600` / `blue-700` / `sky`, aplicada localmente sem alterar `:root`) e grafia **`One Elo`**:
  - [x] `apps/web/src/components/landing/landing-navbar.tsx` (logo `/logo.jpg`, âncoras de navegação, *Entrar* `/login` e *Começar Grátis* `/comecar`)
  - [x] `apps/web/src/components/landing/landing-hero.tsx` (proposta de valor sem fidelidade + PIX 0% taxa + 50 membros grátis, mockup rico Dashboard + App Mobile do Voluntário e duplo CTA)
  - [x] `apps/web/src/components/landing/landing-showcase.tsx` (`'use client'`, Bento Grid / abas interativas cobrindo Secretaria & Auto-Cadastro, Ministérios/Escalas/Agenda + Calendários, Tesouraria & PIX 0% Taxa, e Identidade/App PWA/Carteirinha/Site com exemplos de cores por igreja)
  - [x] `apps/web/src/components/landing/landing-pricing.tsx` (`'use client'`, consumindo `plans-catalog.ts`, alternador Mensal × Anual, 3 cards com destaque *Mais Escolhido* no Profissional, matriz comparativa expansível com badges explícitos `"Em breve"` para roadmap, e CTA dinâmico WhatsApp pré-preenchido × fallback formulário de Lead)
  - [x] `apps/web/src/components/landing/landing-faq-and-lead.tsx` (`'use client'`, FAQ comercial em accordion + formulário comercial conectado a `POST /api/leads` com `planoInteresse`, `ciclo`, `nomeIgreja`, `website` honeypot silencioso)
  - [x] `apps/web/src/components/landing/landing-footer.tsx` (assinatura Lookup Labs `/LogoLookupLabs.png`, links `/termos`, `/privacidade`, `/comecar`, `/login`)
- [x] Criar `apps/web/src/app/sitemap.ts` e `apps/web/src/app/robots.ts` expondo `/`, `/comecar`, `/termos` e `/privacidade` para indexação orgânica
- [x] Reescrever `apps/web/src/app/page.tsx` como **Server Component**:
  - [x] Definir `metadata` SEO completa (`title`, `description`, `openGraph`, `twitter`, `alternates.canonical`) e script JSON-LD (`SoftwareApplication`)
  - [x] Buscar `GET /api/public/platform-contact` no servidor com Next.js Data Cache (`next: { revalidate: 300, tags: ['platform-contact'] }`) + `AbortSignal.timeout(2500)` + fallback resiliente (`commercialWhatsapp: null`) para proteger a abertura da `/` contra cold starts do Render Free
  - [x] Compor todas as seções da Landing Page de forma limpa e responsiva
- [x] Critério de validação da etapa: `npx.cmd -w apps/web tsc --noEmit`, `npx.cmd -w apps/web eslint` nos arquivos novos/alterados e `npm.cmd run build -w apps/web` passando sem erros; validação visual desktop e mobile (`390×844`) da `/`.

### Etapa 8 - Validação Integrada E2E, Segurança, Builds e Sincronização Documental
Status: concluido

- [x] Executar bateria completa de testes backend (`npm.cmd test -w apps/api`) e testes unitários frontend (`npx.cmd tsx --test apps/web/src/lib/*.spec.ts`)
- [x] Executar verificação de tipos, lint nos arquivos modificados/criados e builds de produção (`npx.cmd -w apps/web tsc --noEmit`, `npx.cmd -w apps/web eslint <arquivos alterados>`, `npm.cmd run build -w apps/api`, `npm.cmd run build -w apps/web`)
- [x] Executar validação integrada ponta a ponta em desktop e mobile (`390×844`):
  - [x] Jornada `/ → /comecar → /dashboard`: criar igreja gratuita real via self-service, verificar login automático, `Membro` + `ADMIN` + `FINANCE_MANAGER` criados, badge `Self-Service` visível no `/admin`
  - [x] Travas do plano `GRATUITO`: confirmar cadeados na sidebar (`Financeiro`, `Site da Comunidade`, `Documentos`) para `ADMIN` e ocultação + guarda direta por URL para `STAFF`/`BASIC`; confirmar exportação PDF/PNG síncrona de Escalas e Agenda com logo funcionando sem persistir no Storage; confirmar `VISITANTE` ilimitado + bloqueio de membro ativo #51, gestor #3 (tanto no tenant quanto no `/admin`), ministério #4, importação de planilha, carteirinha digital nas 3 telas e endpoints `jobs/:id`/`download`, paletas curadas/HEX, site `/[slug]` retornando `404`, e ausência do link *"Voltar ao site"* em `/[slug]/cadastro` e `/login?igreja=[slug]`
  - [x] Upgrade `GRATUITO → BASICO` (*Essencial*) e `PROFISSIONAL`: confirmar desbloqueio imediato dos respectivos módulos e limites (inclusive importação atingindo exatamente o limite de 200)
  - [x] Downgrade `PROFISSIONAL → GRATUITO`: confirmar preservação integral dos dados, tema já salvo mantido, validação QR `/validar-carteirinha/:id` funcionando, site público e domínio próprio retornando `404` após revalidação pelo `/admin`, PIX ocultado e `limiteMembros` resetado corretamente para 50
  - [x] Fluxo comercial: configurar WhatsApp no `/admin`, validar revalidação imediata e abertura pré-preenchida na `/` e no `<PlanUpgradeGate />`; limpar WhatsApp no `/admin` e validar fallback gravando `Lead` (`LANDING` e `UPGRADE_DASHBOARD`) com gestão de status no `/admin`
- [x] Atualizar `ai-context/frontend/navigation-rules.md` refletindo rotas públicas (`/comecar`, `/termos`, `/privacidade`) e visibilidade por plano na sidebar/rotas diretas
- [x] Atualizar `ai-context/backlog/governanca-planos-precos.md`, `ai-context/backlog/auto-cadastro-igreja-gratuito.md` e `ai-context/backlog/redesign-landing-page-comercial.md` marcando status concluído
- [x] Atualizar `ai-context/backlog/README.md` marcando `FT-025`, `FT-026` e `FT-027` como implementados
- [x] Atualizar `ai-context/plans/go-to-market-planos-cadastro-landing-plan.md` marcando todos os checkboxes `[x]` e `Status geral: concluido`
- [x] Atualizar `ai-context/plans/README.md` refletindo a conclusão do plano unificado
- [x] Critério de validação da etapa: Testes e builds verdes em `apps/api` e `apps/web`, cenários críticos de planos/downgrade/self-service/landing validados e documentação 100% sincronizada.

---

## 5. Critérios de Aceite Gerais

- [x] A matriz de capacidades (`PlanCapabilities`) e rótulos comerciais (`BASICO` → `Essencial`) é a fonte única de verdade em backend (`tenant-plan.ts`) e frontend (`plans-catalog.ts`), com erros `403 PLAN_FEATURE_RESTRICTED` / `PLAN_LIMIT_REACHED` propagando metadados estruturados via `HttpExceptionFilter`.
- [x] Todas as cotas (`maxActiveMembers` contando apenas `ATIVO` e mantendo `VISITANTE` ilimitado + importação sem off-by-one, `maxAdminStaffUsers`, `maxActiveMinistries`) são aplicadas sem brechas de bypass — inclusive na criação de usuários pelo Super Admin (`/admin`), em promoções de papel e em reativações.
- [x] No plano `GRATUITO`, a logo da igreja e a exportação síncrona PDF/PNG de Escalas e Agenda funcionam normalmente (sem persistir arquivos órfãos no Supabase Storage), enquanto Financeiro/PIX, Central de Documentos (`/documentos` + `history`/`jobs/:id`/`download`), Carteirinhas (nas 3 telas + backend), Importação de Planilhas, Paletas/HEX e Site Institucional ficam bloqueados (cadeado + `<PlanUpgradeGate />` para `ADMIN`, ocultos + guarda direta para `STAFF`/`BASIC`).
- [x] Em downgrades, nenhum dado histórico é apagado; tema personalizado já salvo e validação QR `/validar-carteirinha/:id` permanecem intactos (bloqueando apenas novas trocas/emissões), enquanto site público (`404`), resolução de domínio próprio (`404`) e PIX são desativados automaticamente, `limiteMembros` é resetado defensivamente no backend e no `/admin`, e `POST /api/site/revalidate` (aceitando `SUPER_ADMIN`) invalida cache sob demanda.
- [x] `/join/[slug]` e `/[slug]/cadastro` continuam públicos e funcionais em todos os planos, e tanto `PublicJoinClient` quanto `LoginClient` ocultam *"Voltar ao site"* quando `hasPublicSite === false`.
- [x] O auto-cadastro self-service `/comecar` provisiona atomicamente `Tenant` (`GRATUITO`, `ATIVA`, `SELF_SERVICE`, `termsAcceptedAt`, `termsVersion`) + `Membro` + `User` (`ADMIN`) + `FINANCE_MANAGER` sob `@Controller('public/signup')` (sem colisão com `public/tenants/:slug`), tratando race conditions `P2002`, protegido por Cloudflare Turnstile fail-closed em produção, `@Throttle` e honeypot `website` declarado no DTO, com `/termos` e `/privacidade` publicados.
- [x] O Super Admin (`/admin`) permite configurar WhatsApp/e-mail/mensagem comercial (`PlatformConfig`) com revalidação da tag `'platform-contact'`, filtrar tenants por origem (`Self-Service` × `Super Admin`) e gerenciar leads (`NOVO | CONTATADO | CONVERTIDO`) vindos da Landing (`POST /api/leads`) e do Dashboard (`POST /api/leads/upgrade`).
- [x] A nova Landing Page (`/`) é Server Component SEO com `sitemap.ts`/`robots.ts` e Data Cache + timeout curto resiliente ao Render Free, na identidade Azul oficial **One Elo** (sem alterar `:root`), exibindo vitrine fiel ao produto, preços Mensal × Anual sincronizados com `plans-catalog.ts`, badges `"Em breve"` nos itens de roadmap e CTAs integrados a `/comecar` e ao contato comercial configurável.
