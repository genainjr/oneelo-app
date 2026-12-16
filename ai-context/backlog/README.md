# Índice do Backlog

Este diretório registra funcionalidades, melhorias, correções e referências técnicas para priorização e acompanhamento do ciclo de vida do One Elo.

Os documentos abaixo estão ordenados pela data em que foram adicionados ao repositório, do mais recente para o mais antigo, acompanhados de seu status real de implementação frente à base de código.

---

## Dezembro de 2026

| Criação | Documento | Assunto | Status no Código |
|---|---|---|---|
| 09/12/2026 | [assinatura-online-contrato.md](assinatura-online-contrato.md) | **FT-031: Assinatura Recorrente Online, Aceite Eletrônico de Contrato e Webhook de Cobrança (Asaas)** | 🟢 **Implementado (Sandbox/UAT pendente)** (`BillingProvider` + `AsaasBillingProvider` com fatura hospedada PIX/Boleto/Cartão, `TenantBillingProfile` CPF/CNPJ, `SubscriptionContractAcceptance` rastreável com `/contrato-assinatura`, webhook idempotente `POST /api/webhooks/billing/asaas`, carência de 7 dias + soft-lock `SUSPENSA`, pró-rata em upgrades, cancelamento ao fim do ciclo, cron `job=billing`, painel `/configuracoes/assinatura` `ADMIN`-only e `BillingStatusBanner` — plano em [assinatura-online-contrato-plan.md](../plans/assinatura-online-contrato-plan.md)) |
| 08/12/2026 | [improvements.md](improvements.md) | **IMP-019: Evolução Tipográfica do One Elo (`Inter` → `Plus Jakarta Sans`)** | ✅ **Concluído** (Troca de `Inter` por `Plus Jakarta Sans` via `next/font/google` em `layout.tsx` com pesos `400`–`800` e `variable: '--font-sans'`, atualização de `:root`/`@theme inline`/`body`/`@media print` em `globals.css` sem referências a `--font-inter`/`'Inter'`, e garantia de `tabular-nums` alinhado nas tabelas e cartões do Financeiro via `feat/tipografia-plus-jakarta-sans`) |
| 03/12/2026 | [migracao-pwa-e-oauth-dinamico.md](migracao-pwa-e-oauth-dinamico.md) | **IMP-016: Aviso de Migração de Domínio no PWA Antigo (`oneelo.vercel.app`) e Callback Dinâmico Google OAuth** | 🟢 **Implementado** (Banner não-bloqueante em `oneelo.vercel.app` com dispensa na sessão, preservação de `?igreja=<slug>`/rotas, limpeza best-effort do Push legado sem `401`/bloqueio iOS, Route Handler `/api/auth/oauth/google/start` + `callbackUrl` assinado no `state` JWT validado contra `CORS_ORIGIN`, `X-Robots-Tag: noindex` em `*.vercel.app` e limpeza de fallbacks legados — plano em [migracao-pwa-e-oauth-dinamico-plan.md](../plans/migracao-pwa-e-oauth-dinamico-plan.md)) |
| 02/12/2026 | [improvements.md](improvements.md) | **IMP-017: Melhorar UX do modal de inserção/gestão de pessoas em Ministérios seguindo padrão de Grupos** | ⚪ **Pendente** (Alinhar inclusão/gestão de membros em `/ministerios` ao padrão enxuto e responsivo de `grupo-members-modal.tsx`, mantendo as funções ministeriais) |
| 01/12/2026 | [improvements.md](improvements.md) | **IMP-015: Exportação / impressão de comprovante anual em PDF em `/minhas-contribuicoes`** | ⚪ **Pendente** (Informe anual consolidado em PDF para o próprio membro em `/minhas-contribuicoes`, reutilizando `ExportModule` com isolamento estrito por `memberId` e status `CONFIRMED`) |
| 01/12/2026 | [suite-regressao-e-testes-por-branch.md](suite-regressao-e-testes-por-branch.md) | **IMP-014: Suíte de Regressão Pré-Deploy, Testes por Branch e CI no GitHub Actions** | 🟢 **Implementado** (`typecheck` global verde + `lint:changed` sem `--fix`, validador `check-i18n` nos 3 locales sem falsos positivos, `test:branch` híbrido, 6 suítes E2E de API efêmero com trava `DATABASE_URL_TEST`/teardown topológico, Smoke Playwright com `globalSetup` Prisma e CI GitHub Actions com `fetch-depth: 0` — plano concluído em [suite-regressao-e-testes-por-branch-plan.md](../plans/suite-regressao-e-testes-por-branch-plan.md)) |
| 01/12/2026 | [otimizacao-performance-escalas-ministerios.md](otimizacao-performance-escalas-ministerios.md) | **IMP-013: Otimização de Performance no Gerenciamento de Escalas e Ministérios** | 🟢 **Implementado** (Corte de refetches em cascata em Ministérios com `useEffect` estabilizado, diff em memória no `MinisteriosService.update`, paralelismo de queries em `addMembro`/`fetchDetail`, memoização e trava de remoção no `EscalaGrid` — plano concluído em [escalas-ministerios-performance-plan.md](../plans/escalas-ministerios-performance-plan.md)) |
| 01/12/2026 | [checklist-primeiros-passos-dashboard.md](checklist-primeiros-passos-dashboard.md) | **FT-029: Checklist Guiado de Primeiros Passos da Igreja no `/dashboard`** | 🟡 **Planejado** (Guia 4 passos `ADMIN`-only pós-`/signup` via `GET /api/dashboard/indicadores` sem queries extras no pool, conclusão 100% por estado real do banco, Link/WhatsApp/QR Code canônico `/[slug]/cadastro` sem `403`, deep-links `?novo=1` com `<Suspense>` e máquina de estados `localStorage` zero-flash p/ veteranas — plano em [checklist-primeiros-passos-dashboard-plan.md](../plans/checklist-primeiros-passos-dashboard-plan.md)) |
| 01/12/2026 | [pequenos-grupos-celulas.md](pequenos-grupos-celulas.md) | **FT-028: Módulo de Grupos de Crescimento / Pequenos Grupos / Células (`/grupos`)** | ✅ **Concluído em 02/12/2026** (MVP enxuto `BASICO`+: terminologia `GroupTerminology`, `isHost` + múltiplos grupos, liberação `BASIC` líder no middleware/Sidebar/Painel Pessoal, chamada mobile 30s idempotente, visitante avulso ou `Membro VISITANTE` c/ deduplicação, 3 estados semanais + alertas 3+ `AUSENTE` via Window Function, proteção LGPD de notas/endereço e exportação CSV/XLSX — plano em [pequenos-grupos-celulas-plan.md](../plans/pequenos-grupos-celulas-plan.md)) |

---

## Novembro de 2026

| Criação | Documento | Assunto | Status no Código |
|---|---|---|---|
| 29/11/2026 | [refatoracao-sidebar-navegacao.md](refatoracao-sidebar-navegacao.md) | **IMP-012: Refatoração da Arquitetura de Informação e UI da Sidebar** | ✅ **Implementado** (Helper puro `sidebar-navigation.ts` + 12 testes unitários, grupos contextuais `GESTÃO` · `ADMINISTRAÇÃO`/`COMUNICAÇÃO` · `MEU ESPAÇO`, ícone `personalPanel` padronizado, rodapé compacto clicável p/ `/meu-perfil`, colapso persistente em `localStorage` + drawer mobile sempre expandido com `X`, scrollbar `.sidebar-scroll`, remoção de `EM BREVE`, `Visão geral` p/ `FINANCE_VIEWER` na sidebar/Header, filtro `usaEscalas` na sidebar/Painel Pessoal e contrato `lockedRoutes` p/ `FT-025` — plano em [refatoracao-sidebar-navegacao-plan.md](../plans/refatoracao-sidebar-navegacao-plan.md)) |
| 29/11/2026 | [redesign-landing-page-comercial.md](redesign-landing-page-comercial.md) | **FT-027: Redesign Completo da Landing Page Comercial e Vitrine de Planos** | ✅ **Implementado** (Server Component SEO + Data Cache `platform-contact` + `sitemap.ts`/`robots.ts` na identidade Azul oficial One Elo, catálogo único `plans-catalog.ts`, vitrine interativa 4 áreas, toggle Mensal × Anual com matriz comparativa e badges *Em breve*, FAQ e CTA integrado ao WhatsApp configurável / Lead — plano unificado [go-to-market-planos-cadastro-landing-plan.md](../plans/go-to-market-planos-cadastro-landing-plan.md)) |
| 29/11/2026 | [auto-cadastro-igreja-gratuito.md](auto-cadastro-igreja-gratuito.md) | **FT-026: Auto-Cadastro Self-Service de Novas Igrejas no Plano Gratuito (`/comecar`)** | ✅ **Implementado** (Rotas dedicadas `public/signup`, provisionamento atômico `Tenant` `GRATUITO` + `ADMIN` + `Membro` + `FINANCE_MANAGER` + `P2002` handling, Turnstile fail-closed em produção, `/termos` e `/privacidade` LGPD, cookies reutilizados em `auth-cookie.util.ts` e origem `SELF_SERVICE` no `/admin` — plano unificado [go-to-market-planos-cadastro-landing-plan.md](../plans/go-to-market-planos-cadastro-landing-plan.md)) |
| 29/11/2026 | [governanca-planos-precos.md](governanca-planos-precos.md) | **FT-025: Matriz Oficial de Planos, Preços, Feature Flags e WhatsApp Comercial Configurável** | ✅ **Implementado** (Gratuito R$ 0 / 50 membros ativos + visitantes ilimitados c/ logo e PDF/PNG síncrono de Escalas e Agenda sem Storage órfão, Essencial R$ 89 / 200 membros, Profissional R$ 149 / ilimitado; `PlanCapabilities` + `PlanEnforcementService` inclusive no Super Admin; `<PlanUpgradeGate />` + `<PlanRestrictedNotice />` + `lockedRoutes`; soft-lock preservando tema/QR já emitidos; `PlatformConfig` + revalidação `SUPER_ADMIN` e gestão de Leads no `/admin` — plano unificado [go-to-market-planos-cadastro-landing-plan.md](../plans/go-to-market-planos-cadastro-landing-plan.md)) |
| 19/11/2026 | [exportacao-excel-xlsx.md](exportacao-excel-xlsx.md) | **FT-024: Exportação para Excel (`.xlsx`) além de CSV** | ✅ **Implementado** (Geração server-side em streaming via `exceljs` com payload posicional + body `5mb` isolado + gate `exportXlsx` da `FT-025`, padrão `Excel` nos planos pagos, data/hora na Agenda, 15 campos pós-`FT-021` no Financeiro, anti-Formula Injection e remoção de `"Em breve"` na Landing — plano em [exportacao-excel-xlsx-plan.md](../plans/exportacao-excel-xlsx-plan.md)) |
| 19/11/2026 | [importacao-extrato-bancario.md](importacao-extrato-bancario.md) | **FT-023: Importação de Extratos Bancários (OFX / CSV / XLSX)** | ⚪ **Pendente** (Parser bancário, preview *dry-run*, anti-duplicidade `FITID`/hash, baixa em pendências e conciliação) |
| 18/11/2026 | [tema-personalizado-tenant.md](tema-personalizado-tenant.md) | **FT-022: Personalização de Cores e Identidade Visual da Igreja** | ✅ **Implementado** (7 presets curados + color picker HEX com contraste WCAG AA, preview em tempo real e sincronização em portal/login/dashboard/OG) |
| 18/11/2026 | [dizimos-ofertas-pix-comprovantes.md](dizimos-ofertas-pix-comprovantes.md) | **FT-021: Dízimos e Ofertas Digitais (PIX, Comprovantes e Conciliação)** | ✅ **Implementado** (PIX BRCode EMVCo nos 3 canais — app `/minhas-contribuicoes`, Telão PNG e site público c/ toggle — categorias curadas, storage privado LGPD com Signed URL inline, conciliação assistida e notificações) |
| 18/11/2026 | [notificacao-cancelamento-evento-ministerios.md](notificacao-cancelamento-evento-ministerios.md) | **IMP-011: Notificação de Cancelamento de Eventos por Ministério** | ✅ **Implementado** (Disparo In-App + Push em `PATCH CANCELADO` e `DELETE`, entrega obrigatória para voluntários escalados em escalas `PUBLICADA` via `ignorePreferences: true`, deduplicação, checkbox `notificarMembros` na Agenda e idempotência por bucket) |
| 18/11/2026 | [painel-pessoal-administrador.md](painel-pessoal-administrador.md) | **FT-020: Painel Pessoal para Administradores e Gestores** | ✅ **Implementado** (`Dashboard` em 1º na sidebar/login, `Painel Pessoal` em 2º e `Minhas Escalas` para `ADMIN`/`STAFF` com membro vinculado via `scope=personal`) |
| 13/11/2026 | [site-institucional-tenant.md](site-institucional-tenant.md) | **FT-019: Site Institucional Público do Tenant (Igreja Online)** | ✅ **Implementado** (Portal `/[slug]`, CMS `/configuracoes/site`, `/[slug]/cadastro`, domínio próprio + Vercel Domains API validados) |
| 11/11/2026 | [novo-membro-auto-cadastro.md](novo-membro-auto-cadastro.md) | **FT-018: Auto-Cadastro Público de Novos Membros (com Triagem)** | ✅ **Implementado** (Link/QR Code público `/join/[slug]`, triagem pastoral com visitante e expansão para `/[slug]/cadastro`) |
| 10/11/2026 | [importacao-membros-planilha.md](importacao-membros-planilha.md) | **FT-016: Importação de Membros em Lote (Excel/CSV)** | ✅ **Implementado** (Parser ExcelJS, preview dry-run, template oficial, detecção de duplicidades e exclusão em lote) |
| 10/11/2026 | [modulo-infantil.md](modulo-infantil.md) | **FT-017: Ministério Infantil Ágil (Aulas, Alergias e Cuidados)** | ⚪ **Pendente** (Apoio pedagógico e segurança sem hardware) |

---

## Outubro de 2026

| Criação | Documento | Assunto | Status no Código |
|---|---|---|---|
| 09/10/2026 | [exportacao-pdf.md](exportacao-pdf.md) | Exportação síncrona de PDF e imagens para Escalas e Agenda | ✅ **Implementado** (unificado PDF/PNG via PR #210) |

---

## Julho de 2026

| Criação | Documento | Assunto | Status no Código |
|---|---|---|---|
| 22/07/2026 | [central-documentos.md](central-documentos.md) | Central de documentos, Carteirinhas de Membros e Exportações | ✅ **Implementado** (Fila assíncrona, Supabase Storage, Carteirinha Digital estilo CNH, lote A4 duplex e QR Code) |
| 22/07/2026 | [financeiro-patrimonial.md](financeiro-patrimonial.md) | **FT-014: Módulo financeiro, permissões e patrimônio** | 🟡 **Parcial (MVP + Recorrentes 6.1 + Extrato PDF `IMP-010` Implementados)** — Entregas 1–5, 6.1 (recorrência/parcelamento em lote + baixa `confirm`) e exportação oficial em PDF (`GET /api/financeiro/exportacao`) ativas; **pendentes**: aprovação com motivo/dupla validação (6), ação em série `recurringGroupId`, relatórios/comparativos avançados (7), Patrimônio (8) e Conciliação OFX/CSV (9 / `FT-023`) |
| 18/07/2026 | [tenant-branded-experience.md](tenant-branded-experience.md) | **FT-012: Experiência personalizada da igreja por tenant** | ✅ **Concluído** (Entregue via PWA dinâmico, FT-018, FT-019 e Tema Unificado) |
| 17/07/2026 | [phone-password-login.md](phone-password-login.md) | Login com telefone e senha | ✅ **Implementado** (E.164, login unificado por email/telefone, Meu Perfil) |
| 17/07/2026 | [notification-center.md](notification-center.md) | Central e infraestrutura robusta de notificações | ✅ **Implementado** (Persistência, retentativas, inbox in-app, regras e preferências via PRs #212/#213) |
| 15/07/2026 | [escala-evento-vinculo.md](escala-evento-vinculo.md) | Vínculo entre escalas e eventos | ✅ **Implementado** (`requerEscala`, modo EVENTOS em escalas, vínculo `EscalaDia -> Evento`) |
| 13/07/2026 | [social-oauth-login.md](social-oauth-login.md) | Login social com OAuth | ✅ **Implementado** (Google OAuth funcional e vinculado ao User) |
| 11/07/2026 | [midia-membros-tenant.md](midia-membros-tenant.md) | Mídia de membros e tenant | ✅ **Implementado** (Upload de logo no admin e foto no perfil via Supabase Storage) |

---

## Junho de 2026

| Criação | Documento | Assunto | Status no Código |
|---|---|---|---|
| 05/06/2026 | [features-roadmap.md](features-roadmap.md) | Features de produto pós-MVP & Super Admin | 🟡 **FT-000 Super Admin e FT-002 Calendários Implementados**; demais pós-MVP despriorizados |
| 03/06/2026 | [security.md](security.md) | Correções de segurança pendentes | ✅ **Implementado** (IP real em auditoria `SEC-001` e cookies seguros `SEC-002`) |
| 03/06/2026 | [permissions-matrix.md](permissions-matrix.md) | Matriz de permissões por role e recurso | 📖 **Documentado** (Referência ativa de RBAC) |
| 03/06/2026 | [improvements.md](improvements.md) | Melhorias gerais e débito técnico | 🟡 **11 implementados, 2 pendentes** (`IMP-001` a `IMP-010` e `IMP-019` concluídos; `IMP-015` e `IMP-017` pendentes — detalhados em Dezembro/2026) |

---

## Formato recomendado para novas entradas

```markdown
### [ID] Título curto

- **Prioridade**: alta | média | baixa
- **Categoria**: segurança | performance | DX | UX | infraestrutura | produto
- **Contexto**: por que existe e como foi identificado
- **Ação**: o que precisa ser feito
- **Impacto**: o que melhora após a entrega
```
