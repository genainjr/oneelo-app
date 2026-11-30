# Backlog - Governança de Planos, Preços, Limites e Configuração Comercial

### FT-025 Matriz Oficial de Planos, Feature Flags por Plano e Configuração Comercial no Super Admin

- **Prioridade**: alta (base obrigatória para abertura comercial, self-service gratuito e nova Landing Page)
- **Status**: concluído (entregue na branch `feature/go-to-market-planos-cadastro-landing` conforme [go-to-market-planos-cadastro-landing-plan.md](../plans/go-to-market-planos-cadastro-landing-plan.md))
- **Fase**: estruturação comercial e go-to-market
- **Categoria**: produto / comercial / arquitetura multi-tenant / super-admin
- **Esforço estimado**: médio

---

## 1. Contexto e Posicionamento de Mercado

Na análise competitiva do mercado brasileiro de sistemas para igrejas:
- **Concorrentes de entrada/médio porte (*Igreja Digital* e *Enuves*):** exibem preços abertos no site, possuem plano gratuito limitado a **30 pessoas** com travas funcionais e planos pagos mensais na faixa de **R$ 69,90 a R$ 109+/mês** (escalando por recursos ou faixa de membros).
- **Grandes players enterprise:** escondem preços, exigem reunião comercial, cobram implantação e impõem **contrato anual com fidelidade de 12 meses**.

### Posicionamento Oficial Definido para o One Elo
1. **Grafia oficial da marca:** usar sempre **`One Elo`** (com espaço) em toda a interface, Landing Page, comunicações comerciais e mensagens pré-preenchidas de WhatsApp.
2. **Transparência total de preços** na Landing Page e **zero fidelidade obrigatória no ciclo mensal** (com desconto de ~17% / ~2 meses grátis no ciclo anual opcional).
3. **Plano Gratuito permanente até 50 membros ativos** (superando o teto de 30 membros do *Enuves* e *Igreja Digital*), focado na rotina essencial de Secretaria, Ministérios, Escalas e Agenda — **já com a logo da igreja e exportação automática em PDF/PNG de Escalas e Agenda liberadas** para adoção orgânica imediata — enquanto módulos com custo contínuo de infraestrutura ou valor avançado (Financeiro/PIX com Storage privado de comprovantes, Central de Documentos/Carteirinhas PDF e Lote A4, Excel `.xlsx`, Importação em Lote, Paletas/HEX e Site Institucional/Domínio Próprio) atuam como gatilhos naturais de upgrade.
4. **Ativação híbrida sem atrito:** auto-cadastro self-service imediato no plano `GRATUITO` ([FT-026](auto-cadastro-igreja-gratuito.md)) e contratação/upgrade assistido via **WhatsApp Comercial configurável** nos planos pagos (`BASICO` / *Essencial* e `PROFISSIONAL`).

---

## 2. Tabela Oficial Consolidada — Planos e Preços One Elo

> **Nota sobre nomenclatura:** o enum técnico no banco permanece `Plano.BASICO` (sem migration desnecessária), mas todos os rótulos de interface, mensagens de erro, i18n, Super Admin (`/admin`), `<PlanUpgradeGate />` e Landing Page exibem o nome comercial **`Essencial`** via mapa centralizado `PLAN_LABELS`.
> **Nota de transparência comercial:** itens sinalizados com *(Em breve)* ainda estão pendentes no roadmap e devem exibir badge claro de disponibilidade futura na vitrine comercial até entrarem em produção.

| Critério / Funcionalidade | **Gratuito** (`GRATUITO`) | **Essencial** (`BASICO`) | **Profissional** (`PROFISSIONAL`) ⭐ *Mais Escolhido* |
| :--- | :--- | :--- | :--- |
| **Preço no Ciclo Mensal** *(sem fidelidade)* | **R$ 0** / mês | **R$ 89** / mês | **R$ 149** / mês |
| **Preço no Ciclo Anual** *(~17% off / ~2 meses grátis)* | **R$ 0** | **R$ 74** / mês *(R$ 888/ano)* | **R$ 124** / mês *(R$ 1.488/ano)* |
| **Ativação na Landing Page** | **Self-service imediato** *(cria a igreja na hora)* | **WhatsApp Comercial** *(upgrade/ativação rápida)* | **WhatsApp Comercial** *(com onboarding assistido)* |
| **Membros Ativos (`ATIVO`)** | Até **50 membros** | Até **200 membros** | **Ilimitado** |
| **Visitantes (`VISITANTE` via QR Code)** | **Ilimitado** | **Ilimitado** | **Ilimitado** |
| **Usuários Gestores (`ADMIN` + `STAFF`)** | Até **2 gestores** *(membros `BASIC` livres)* | Até **10 gestores** *(membros `BASIC` livres)* | **Ilimitado** |
| **Ministérios Ativos** | Até **3 ministérios** | **Ilimitado** | **Ilimitado** |
| **Escalas + Agenda + Google/Apple/Outlook Agenda** | ✅ Incluso | ✅ Incluso | ✅ Incluso |
| **App PWA Instalável + Push Notifications** | ✅ Incluso *(logo da igreja + tema padrão)* | ✅ Incluso *(logo + paletas curadas)* | ✅ Incluso *(logo + paleta HEX livre)* |
| **Auto-Cadastro Público (`/join/[slug]`)** | ✅ Incluso *(Link + QR Code + Triagem)* | ✅ Incluso | ✅ Incluso |
| **Exportação de Dados** | `CSV` + **`PDF/PNG` de Escalas e Agenda (com logo)** | + `Excel (.xlsx)` *(Em breve — FT-024)* + **Extrato Financeiro PDF** | Completo |
| **Importação de Membros por Planilha (`FT-016`)** | ❌ Bloqueado | ✅ Incluso | ✅ Incluso + **Apoio na Migração** |
| **Financeiro + Contas Recorrentes (`FT-014`)** | ❌ Bloqueado | ✅ **Completo + Extrato PDF** | ✅ **Completo + Conciliação OFX** *(Em breve — FT-023)* |
| **Dízimos e Ofertas PIX (0% taxa) + Comprovantes (`FT-021`)** | ❌ Bloqueado | ✅ **App + Site + Telão QR Code** | ✅ **App + Site + Telão QR Code** |
| **Central de Documentos + Carteirinha Digital (QR Code)** | ❌ Bloqueado *(Escalas/Agenda PDF/PNG continuam automáticos)* | ✅ **Individual (App / PDF) + Central** | ✅ **Individual + Lote Gráfica A4 + Central** |
| **Site Institucional da Igreja + Notícias (`FT-019`)** | ❌ Bloqueado | ✅ **Incluso** (`oneelo.../suaigreja`) | ✅ **Incluso** |
| **Domínio Próprio (`suaigreja.com.br`) + SSL** | ❌ Bloqueado | ❌ Bloqueado | ✅ **Incluso** |
| **Próximos Módulos** *(Em breve)* | ❌ Bloqueado | Grupos/Células + Kids (`FT-017`) | Tudo incluso + **Patrimônio** |
| **Suporte** | E-mail / Central | WhatsApp Comercial | **WhatsApp Prioritário + Implantação** |

---

## 3. Escopo Funcional e Técnico Previsto

### 3.1. Evolução Centralizada de Regras de Plano (`tenant-plan.ts`) e Erros Estruturados
- Expandir `apps/api/src/common/utils/tenant-plan.ts` para expor `PLAN_LABELS` (`BASICO` → `Essencial`) e um contrato único e tipado de capacidades por plano (`PlanCapabilities`):
  - **Limites quantitativos:**
    - `maxActiveMembers`: `50` (`GRATUITO`) | `200` (`BASICO`) | `null` (`PROFISSIONAL`) — contar estritamente membros `status: ATIVO` e `deletedAt: null` (corrigindo `MembrosService.create` e `MemberImportService` para não contar `VISITANTE`/`INATIVO`/`TRANSFERIDO`, pular cota ao cadastrar `VISITANTE` e corrigir off-by-one em `confirmImport`); preservar override contratual em `getEffectiveMemberLimit`, garantindo que trocar o plano no `/admin` resete `limiteMembros` tanto no `<select>` do frontend quanto defensivamente no `SuperAdminService.updateTenant` quando o valor enviado repetir o limite do plano anterior (evitando herdar `999999` em downgrades);
    - `maxAdminStaffUsers`: `2` (`GRATUITO`) | `10` (`BASICO`) | `null` (`PROFISSIONAL`) — usuários `BASIC` não consomem cota; contar usuários com `ativo: true` e `status !== DISABLED` (incluindo `PENDING`);
    - `maxActiveMinistries`: `3` (`GRATUITO`) | `null` (`BASICO`) | `null` (`PROFISSIONAL`).
  - **Feature flags booleanas:**
    - `customLogo`: `true` | `true` | `true`;
    - `scheduleAgendaExportPdfPng`: `true` | `true` | `true` *(exportação síncrona/automática em PDF e PNG de Escalas e Agenda, mantendo o uso interno do modelo `DocumentJob` liberado em todos os planos)*;
    - `curatedThemePalettes`: `false` | `true` | `true`;
    - `customHexTheme`: `false` | `false` | `true`;
    - `exportXlsx`: `false` | `true` | `true` *(exposta no contrato já pronta para a `FT-024`, mantendo `XLSX (em breve)` na UI até a entrega da `FT-024`)*;
    - `financeiro`: `false` | `true` | `true`;
    - `contribuicoesPix`: `false` | `true` | `true`;
    - `siteInstitucional`: `false` | `true` | `true` *(mantendo `/join/[slug]` e `/[slug]/cadastro` liberados em todos os planos)*;
    - `customDomain`: `false` | `false` | `true`;
    - `memberImportSpreadsheet`: `false` | `true` | `true`;
    - `memberCardIndividual`: `false` | `true` | `true`;
    - `memberCardBatchA4`: `false` | `false` | `true`;
    - `documentCenter`: `false` | `true` | `true` *(acesso à tela/histórico `/documentos` bloqueado no `GRATUITO`, sem impactar exportação automática de Escalas e Agenda)*.
- **Erros estruturados padronizados + `HttpExceptionFilter`:**
  - Padronizar exceções de plano com status HTTP `403` e códigos explícitos `PLAN_FEATURE_RESTRICTED` e `PLAN_LIMIT_REACHED` (preservando compatibilidade com os testes existentes de limite de membros), incluindo os campos `feature`, `limit`, `current`, `max` e `requiredPlan`;
  - Estender `apps/api/src/common/filters/http-exception.filter.ts` e `ApiError` em `apps/web/src/types/index.ts` para repassar esses campos sem descartá-los.
- Expor `plano` e `planCapabilities` na sessão (`/api/auth/me` e `createSessionForUser`).

### 3.2. Proteção Backend, Caminhos de Bypass e Regras de Downgrade
- **Cobertura completa contra bypass de cotas (inclusive no Super Admin):**
  - `maxAdminStaffUsers`: validar na **criação** (`AuthService.createUser` **e** `SuperAdminService.createTenantUser` — Super Admin também respeita integralmente os limites do plano), na **promoção** `BASIC` → `STAFF`/`ADMIN` (`updateUser`), na **reativação** de `ADMIN`/`STAFF` (`updateUser` e `reactivateDisabledUserInTx`);
  - `maxActiveMinistries`: validar na **criação** e na **reativação** (`ativo: false -> true`) em `MinisteriosService`;
  - `financeiro` e `contribuicoesPix`: validar `planCapabilities.financeiro` **antes** de `financePermission` e `financeCanBootstrap` em `FinanceAuthorizationService` (todos os `/api/financeiro/*`), validar `planCapabilities.contribuicoesPix` em `ContribuicoesService` (`/api/minhas-contribuicoes/*`), e zerar `pixEnabled` e `financeCanBootstrap` na sessão e no site público quando bloqueado;
  - `documentCenter`, `memberCardIndividual` e `memberCardBatchA4`: exigir `@Roles(Role.ADMIN, Role.STAFF)` e `documentCenter` em `GET /api/documents/history`, validar feature por tipo de documento em `createJob`, `retryJob`, `getJob` e `getDownloadUrl` (`memberCardIndividual`, `memberCardBatchA4`, `documentCenter` para `RELATORIO`), e pular `persistExportDocument` em `EscalasService`/`EventosService` quando `!documentCenter` — **mantendo 100% liberados** o download síncrono em PDF/PNG de Escalas/Agenda (sem gerar custo de Storage no `GRATUITO`) e a validação pública `GET /api/documents/validar/carteirinha/:id`;
  - `memberImportSpreadsheet`: bloquear `import/template`, `import/preview` e `import/confirm` quando `false`;
  - `curatedThemePalettes` e `customHexTheme`: validar em `updateTenantTheme`, permitindo sempre restaurar para o padrão oficial Azul (`royal-blue` / `#1d4ed8`).
- **Isolamento completo de `/join/[slug]`, `/[slug]/cadastro` e `/login?igreja=[slug]`:**
  - As rotas `/join/[slug]` e `/[slug]/cadastro` permanecem públicas e funcionais em todos os planos;
  - `GET /api/public/site/:slug` e `GET /api/public/site/:slug/noticias/:noticiaSlug` retornam `404` quando `siteInstitucional === false`;
  - `WebsiteService.resolvePublicDomain()` (consumido pelo `middleware.ts`) deve exigir `canUseCustomDomain(tenant.plano)` para impedir que domínios próprios continuem resolvendo após downgrade;
  - `GET /api/public/tenants/:slug` (`SolicitacoesCadastroService.getPublicTenantInfo`) deve expor `hasPublicSite: capabilities.siteInstitucional` e omitir `customDomain` quando `!capabilities.customDomain`;
  - Tanto `PublicJoinClient` (`/[slug]/cadastro`) quanto `LoginClient` (`/login?igreja=[slug]`) devem usar `hasPublicSite` para ocultar os links *"Voltar ao site"* / *"Voltar para o site"* em tenants `GRATUITO`, evitando navegação para `404`;
  - `JoinLinkCard` (`/configuracoes`) não deve disparar `GET /api/site/config` quando `!planCapabilities.customDomain` (evitando `403` no console), e `/configuracoes` + `UsuarioModal` não devem disparar `GET/PATCH /api/financeiro/permissions*` quando `!planCapabilities.financeiro`.
- **Política explícita de Downgrade (Soft-Lock sem perda de dados):**
  - Nunca apagar dados históricos;
  - Manter visualização, exclusão/arquivamento e exportação `CSV` (e exportação síncrona PDF/PNG de Escalas/Agenda), bloqueando apenas novas criações/reativações acima do limite;
  - **Tema personalizado e validação QR de carteirinhas:** o que já estava salvo/emitido **não muda** (tema salvo continua renderizando e QR Code `/validar-carteirinha/:id` continua válido), bloqueando apenas novas trocas de tema restritas e novas emissões/acesso à carteirinha no app;
  - Desativar automaticamente a exibição pública do site institucional (`404`), resolução de domínio próprio (`404`) e PIX público/sessão enquanto o plano não comportar o recurso; liberar `SUPER_ADMIN` em `POST /api/site/revalidate` (com suporte à tag `'platform-contact'`) e acionar a revalidação best-effort diretamente pelo frontend `/admin` ao salvar plano ou `PlatformConfig`.

### 3.3. Experiência de Upgrade na Sidebar e no Frontend (`<PlanUpgradeGate />`)
- **Catálogo único de planos no Frontend (`apps/web/src/lib/plans-catalog.ts`):** fonte única de nomes comerciais, preços mensais/anuais, limites, matriz de recursos e montador de URL WhatsApp compartilhada entre `<PlanUpgradeGate />` (`FT-025`) e Landing Page (`FT-027`).
- **Sidebar orientada a descoberta para `ADMIN` (consumindo o contrato `lockedRoutes` já entregue na `IMP-012`):**
  - Para `ADMIN` em plano sem acesso a `Financeiro`, `Site da Comunidade` ou `Documentos`, manter o item visível na sidebar com ícone de cadeado navegando diretamente para a rota que renderiza `<PlanUpgradeGate />`;
  - Para `STAFF` e `BASIC`, **ocultar** completamente itens indisponíveis no plano; em acesso direto por URL a rota bloqueada (`/financeiro/*`, `/configuracoes/site`, `/documentos`), redirecionar para `/dashboard`/`/personal-panel` ou exibir estado neutro sem disparar fetches nem mostrar CTA comercial.
- **Travas visuais nas telas internas:**
  - `/financeiro/*`, `/configuracoes/site`, `/documentos`: `<PlanUpgradeGate />` para `ADMIN` e guarda neutra/redirect para `STAFF`/`BASIC`;
  - `/membros` (Importar Planilha, Carteirinha Individual e 2 botões de Lote A4), `/personal-panel` e `/meu-perfil` (Carteirinha Digital — ocultada para `BASIC`/`STAFF` quando `!memberCardIndividual`, gate para `ADMIN`), `TenantThemeSettings` (paletas curadas e HEX livre), `Configurações > Usuários` (ocultar permissão financeira e pular `GET /api/financeiro/permissions*` quando `!financeiro`; exibir aviso de cota `maxAdminStaffUsers`), `/ministerios` (tratamento de `PLAN_LIMIT_REACHED`).
- **Padronização de labels:** atualizar `BASICO` → `Essencial` e `"One Elo"` (com espaço) em `/admin`, `/admin/login`, `domain-setup-card.tsx`, `member-import-modal.tsx` e `carteirinha-modal.tsx`.
- **Auditoria prévia de dados:** antes de ativar em produção, auditar no Super Admin igrejas piloto cadastradas como `GRATUITO` que devam ser promovidas para `BASICO` (*Essencial*) ou `PROFISSIONAL`.

### 3.4. Contato Comercial Configurável (`PlatformConfig`) + Evolução de `Lead` no Super Admin (`/admin`)
- Criar model singleton `PlatformConfig` (`id = "default"`) gerenciável via `GET/PUT /api/admin/platform-config` (`@Roles(Role.SUPER_ADMIN)` + `AuditLog`), com fallback opcional via env (`COMMERCIAL_WHATSAPP`, `COMMERCIAL_EMAIL`):
  - `commercialWhatsapp` (E.164 opcional);
  - `commercialEmail` (opcional);
  - `whatsappGreetingTemplate` (mensagem pré-preenchida interpolando plano, ciclo e nome da igreja).
- Expor endpoint público leve `GET /api/public/platform-contact` (com `@Throttle` e cache curto).
- **Segurança e gestão operacional de `Lead`:**
  - Evoluir `Lead` com `planoInteresse` (`Plano?`), `ciclo` (`BillingCycle?`), `origem` (`LANDING | UPGRADE_DASHBOARD`), `tenantId?`, `nomeIgreja?`, `status` (`NOVO | CONTATADO | CONVERTIDO`) e `updatedAt`;
  - `POST /api/leads` (`@Public()`): adicionar `@UseGuards(ThrottlerGuard)` + `@Throttle` + campo honeypot `website` declarado opcional no `CreateLeadDto` (compatível com `forbidNonWhitelisted: true`), fixando `origem: LANDING` (sem declarar `tenantId` no DTO — rejeitado automaticamente com `400`);
  - `POST /api/leads/upgrade` (autenticado): endpoint dedicado para o fallback do `<PlanUpgradeGate />`, derivando `tenantId`, `nomeIgreja`, `nome` e `email` do usuário autenticado no servidor (`origem: UPGRADE_DASHBOARD`);
  - Incluir listagem, filtros e atualização de status de `Leads` (`GET /api/admin/leads` e `PATCH /api/admin/leads/:id`) e a seção **Configurações Comerciais** no Painel Super Admin (`/admin`).

---

## 4. Impacto Esperado

- Protege custos de servidor, storage privado e geração pesada de documentos contra uso gratuito sem receita, mantendo a rotina essencial de Secretaria, Ministérios, Escalas e Agenda (com logo e exportação PDF/PNG automática) 100% funcional no plano gratuito.
- Transforma recursos bloqueados em vitrine orgânica de upgrade dentro do próprio painel do `ADMIN` (cadeado na sidebar + `<PlanUpgradeGate />`).
- Dá autonomia total à operação no Super Admin para configurar o WhatsApp comercial e gerenciar leads de contratação/upgrade sem depender de novo deploy.

---

## Referências Relacionadas

- **Plano unificado oficial:** [go-to-market-planos-cadastro-landing-plan.md](../plans/go-to-market-planos-cadastro-landing-plan.md)
- **Limites atuais por plano:** `apps/api/src/common/utils/tenant-plan.ts`
- **Auto-cadastro Self-Service Gratuito:** [auto-cadastro-igreja-gratuito.md](auto-cadastro-igreja-gratuito.md) (`FT-026`)
- **Nova Landing Page Comercial:** [redesign-landing-page-comercial.md](redesign-landing-page-comercial.md) (`FT-027`)
- **Refatoração da Sidebar (contrato `lockedRoutes`):** [refatoracao-sidebar-navegacao.md](refatoracao-sidebar-navegacao.md) (`IMP-012`)
