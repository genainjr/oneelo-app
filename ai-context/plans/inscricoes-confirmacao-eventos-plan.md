# Plano - Inscrições, Confirmação de Presença e Check-in com QR Code em Eventos (FT-030)

Status geral: planejado  
Data de criação: 2026-12-08  
Branch sugerida para implementação: `feat/inscricoes-eventos`  

## Planos e Referências Relacionados

- [Backlog FT-030 — Inscrições, Confirmação de Presença e Check-in com QR Code em Eventos](../backlog/inscricoes-confirmacao-eventos.md)
- [Plano Unificado Go-To-Market (FT-025 + FT-026 + FT-027)](go-to-market-planos-cadastro-landing-plan.md)
- [Plano Site Institucional Público do Tenant (FT-019)](site-institucional-tenant-plan.md)
- [Plano Adicionar Escalas e Eventos ao Google Agenda (FT-002)](adicionar-escalas-google-agenda-plan.md)
- [Plano Notificação de Cancelamento de Eventos (IMP-011)](notificacao-cancelamento-evento-ministerios-plan.md)
- [Template Oficial de Plano](PLAN_TEMPLATE.md)

---

## 1. Objetivo da Entrega

Entregar o MVP completo da **FT-030: Inscrições, Confirmação de Presença e Check-in com QR Code em Eventos** (eventos gratuitos), reforçando a escada de planos (`FT-025`) e cobrindo três jornadas integradas:

1. **Configuração na Agenda (`/agenda`):** toggles opcionais (desligados por padrão) para habilitar inscrições/confirmação de presença no app (`BASICO`+), habilitar inscrição pública no site (`PROFISSIONAL` + `tipo === GERAL`), definir capa (`bannerUrl`/`bannerKey` com `og:image`), limite de vagas, data/hora de encerramento e exigência de check-in com código curto + QR Code.
2. **Experiência do Membro (`BASICO` + `PROFISSIONAL`) e Visitante Externo (`PROFISSIONAL`):**
   - Membros confirmam/cancelam presença em 1 clique em `/agenda/visualizacao` e acessam rapidamente o comprovante com QR Code no bloco **"Minhas Inscrições"** do `/personal-panel` (incluindo fallback com dados de `User` quando `ADMIN`/`STAFF` não possuir `Membro` vinculado).
   - Visitantes externos se inscrevem sem login no Site da Igreja (`/[slug]` e `/[slug]/eventos/[id]`, incluindo suporte a domínio próprio), permitem múltiplos familiares no mesmo WhatsApp com nomes distintos, baixam o comprovante (Imagem PNG/PDF), adicionam à agenda com link do ingresso na descrição, resgatam ingressos perdidos e realizam autocancelamento até o início do evento.
3. **Gestão na Portaria, Privacidade (LGPD) e Conversão Pastoral (`/agenda`):** listagem de inscritos com resumo (`StatCard`), filtros, check-in em 1 clique ou leitura de QR Code via câmera (`jsqr` + fallback `EVT-XXXX`) com alerta explícito anti-reuso, mascaramento de contatos para `BASIC` líder/co-líder vinculado (inclusive em eventos `GERAL` como equipe de Recepção), conversão em 1 clique para `Membro VISITANTE` com deduplicação por WhatsApp (`ADMIN`/`STAFF`), exportação `CSV`/`XLSX` e notificações automáticas em alterações/cancelamentos.

---

## 2. Contexto e Diagnóstico

A inspeção da base de código atual (`origin/development`) revelou pontos arquiteturais e casos de borda críticos que orientam este plano:

- **Planos e Capabilities (`apps/api/src/common/utils/tenant-plan.ts`, `apps/web/src/lib/plans-catalog.ts`):** atualmente `PlanFeatureKey` possui 14 chaves (a última sendo `gruposCrescimento`) e tanto `tenant-plan.spec.ts` quanto `plans-catalog.spec.ts` validam o objeto completo de `getPlanCapabilities`. Precisamos adicionar `eventRegistrationInternal` (`BASICO`+) e `eventRegistrationPublic` (`PROFISSIONAL`) de forma sincronizada nos dois pacotes, além de atualizar os destaques/tabela comparativa no catálogo de planos.
- **Lacuna de RBAC para equipe de Recepção em eventos `GERAL` (`apps/api/src/modules/eventos/eventos.service.ts`):** hoje `canManageEvent` e `scope=MANAGE` restringem usuários `BASIC` exclusivamente aos tipos `MINISTERIO` e `REUNIAO_INTERNA`. Porém, a especificação exige que `BASIC` `LEADER`/`ASSISTANT_LEADER` de um ministério vinculado a um evento (ex.: Recepção/Eventos em uma conferência `GERAL`) possa abrir a lista de inscritos e operar o check-in com contatos mascarados. Portanto, é necessário separar **`canManageEvent`** (criar/editar/excluir evento) de **`canManageEventRegistrations`** (visualizar lista mascarada e fazer check-in).
- **Roteamento público e Domínio Próprio (`apps/web/src/middleware.ts`, `reserved-slugs.ts`, `site-host.ts`):** `isPublicWebsitePath` e `isCustomDomainAllowedPath` hoje só liberam `/[slug]`, `/[slug]/cadastro`, `/[slug]/og` e `/[slug]/noticias/[noticiaSlug]`. As novas rotas públicas `/[slug]/eventos/[id]` e `/[slug]/eventos/[id]/ingresso/[token]` precisam ser liberadas em ambos os validadores para funcionar tanto na URL padrão quanto em domínios próprios (rewritten pelo `middleware.ts`), sem conflitar com o slug reservado `'agenda'`.
- **Segurança do ingresso público (`codigoConfirmacao` vs `ticketToken`):** um código curto amigável na portaria (ex.: `EVT-4K9P`) é fácil de ditar, mas vulnerável a enumeração em URL pública. O modelo deve separar `codigoConfirmacao` (único por evento para portaria/QR) de `ticketToken` (aleatório de alta entropia para a URL `/ingresso/[token]`).
- **Leitura de QR Code no iOS Safari / PWA (`apps/web/package.json`):** `qrcode` já está instalado para geração, porém o Safari no iOS não suporta `BarcodeDetector`. É necessário incluir `jsqr` (~45 KB pure-JS) para leitura de câmera confiável multiplataforma via `getUserMedia` + `<canvas>`, mantendo digitação rápida de código e busca por nome/WhatsApp como plano B.
- **Concorrência de vagas e familiares no mesmo WhatsApp:** sem trava na linha do evento em PostgreSQL (`SELECT ... FOR UPDATE`), duas requisições simultâneas poderiam furar `limiteVagas`. Além disso, a unicidade ativa de inscrições públicas deve usar índice parcial único sobre `(event_id, whatsapp, normalized_name)` para permitir inscrições de familiares no mesmo número e bloquear apenas duplicidade real da mesma pessoa.
- **Notificações em edição de evento (`IMP-011`):** hoje `EventosService.update` só notifica quando o evento muda para `CANCELADO`. É necessário estender o gatilho para também notificar membros com inscrição `CONFIRMADA` quando houver alteração de `dataInicio`, `dataFim` ou `local`, além de incluí-los no cancelamento e bloquear novos check-ins/inscrições quando `CANCELADO`.
- **Teardown de E2E (`apps/api/test/helpers/e2e-test-context.ts`) e i18n (`check-i18n.cjs`):** novas tabelas precisam de `onDelete: Cascade` e limpeza no `E2eTestHarness`, e todas as novas chaves de tradução precisam manter 100% de paridade entre `pt-BR.json`, `pt-PT.json` e `en-US.json`.

---

## 3. Decisões de Arquitetura, Riscos e Engenharia

### 3.1. Modelagem Prisma e Convenção Física (`apps/api/prisma/schema.prisma`)
Seguindo `ai-context/database/migration-rules.md` (contratos Prisma em PT-BR com `@map`/`@@map` e DDL 100% em inglês):

- **Novos campos em `Evento` (`tb_event`):**
  - `aceitaInscricao Boolean @default(false) @map("accepts_registration")`
  - `permitirInscricaoPublica Boolean @default(false) @map("allow_public_registration")`
  - `bannerUrl String? @map("banner_url")`
  - `bannerKey String? @map("banner_key")`
  - `limiteVagas Int? @map("capacity_limit")`
  - `inscricoesEncerramEm DateTime? @map("registration_closes_at")`
  - `exigirCheckin Boolean @default(true) @map("require_checkin")`
- **Novos Enums:**
  - `OrigemInscricaoEvento` (`@@map("event_registration_origin")`): `MEMBRO @map("MEMBER")`, `PUBLICO @map("PUBLIC")`
  - `StatusInscricaoEvento` (`@@map("event_registration_status")`): `CONFIRMADA @map("CONFIRMED")`, `PRESENTE @map("PRESENT")`, `CANCELADA @map("CANCELLED")`
- **Novo Modelo `EventoInscricao` (`@@map("tb_event_registration")`):**
  - `id`, `tenantId`, `eventoId`, `membroId?`, `userId?`, `codigoConfirmacao` (`confirmation_code`), `ticketToken` (`@unique`, `ticket_token`), `origem`, `nome`, `nomeNormalizado` (`normalized_name`), `whatsapp?`, `email?`, `observacao?`, `desejaContatoPastoral` (`@default(false)`), `convertidoVisitanteEm?`, `visitanteMembroId?`, `status` (`@default(CONFIRMADA)`), `checkedInAt?`, `checkedInByUserId?`, `cancelledAt?`, `createdAt`, `updatedAt`.
  - Relações com `onDelete: Cascade` em `Tenant` e `Evento`, e `onDelete: SetNull` em `Membro`, `User` e `checkedInByUser`.
  - **Índices parciais únicos na migration SQL:**
    - `tb_event_registration_active_member_unique` em `(event_id, member_id) WHERE member_id IS NOT NULL AND status <> 'CANCELLED'`
    - `tb_event_registration_active_user_unique` em `(event_id, user_id) WHERE user_id IS NOT NULL AND member_id IS NULL AND status <> 'CANCELLED'`
    - `tb_event_registration_active_public_unique` em `(event_id, whatsapp, normalized_name) WHERE origin = 'PUBLIC' AND whatsapp IS NOT NULL AND status <> 'CANCELLED'`

### 3.2. Concorrência, Janelas de Inscrição e Políticas de Plano (`FT-025`)
- **Serialização de lotação sem overbooking:** toda criação/confirmação de inscrição executa dentro de `prisma.$transaction`, executando `SELECT id FROM tb_event WHERE id = $1 AND tenant_id = $2 FOR UPDATE`, contando registros com `status IN ('CONFIRMADA', 'PRESENTE')` e comparando com `limiteVagas`.
- **Regras de janela:**
  - Novas inscrições/confirmações exigem `evento.status === 'AGENDADO'`, `evento.aceitaInscricao === true`, e `now <= (evento.inscricoesEncerramEm ?? evento.dataFim ?? evento.dataInicio)`.
  - Cancelamento pelo próprio inscrito (interno ou público) é permitido enquanto `evento.status === 'AGENDADO'` e `now < evento.dataInicio` (conforme spec).
  - Check-in na portaria é bloqueado apenas quando `evento.status === 'CANCELADO'`.
- **Soft-Lock em downgrade:**
  - `edit`/`update` de evento nunca quebra um evento antigo que já possuía `aceitaInscricao: true` ou `permitirInscricaoPublica: true` (bloqueia apenas habilitar novos recursos restritos ao plano atual).
  - `GET /api/eventos/:id/inscricoes` e exportação `CSV` continuam acessíveis para consulta do histórico em eventual downgrade, enquanto **novas** inscrições internas (`!eventRegistrationInternal`) ou públicas (`!eventRegistrationPublic`) são bloqueadas no backend (`403 PLAN_FEATURE_RESTRICTED` ou `404` nas rotas públicas do site quando `!eventRegistrationPublic`).
  - Na rota pública `/[slug]/eventos/[id]`, novas inscrições e a vitrine do evento exigem `PROFISSIONAL` (`eventRegistrationPublic`), enquanto `/[slug]/eventos/[id]/ingresso/[token]` permanece legível enquanto `siteInstitucional === true` (`BASICO`+).

### 3.3. Segurança, Anti-Abuso e Privacidade (LGPD)
- **Proteção de endpoints públicos (`PublicWebsiteController`):** `@Public()`, `@UseGuards(ThrottlerGuard)`, `@Throttle` restritivo, campo honeypot `website` (retorno silencioso sem criar registro) e validação `TurnstileService.verifyToken` na inscrição pública.
- **Payload do QR Code e proteção contra troca de evento:** o QR Code codifica a URL do ingresso (quando público) ou o identificador estruturado `oneelo:checkin:<eventoId>:<codigoConfirmacao>` (quando interno-only). O endpoint `POST /api/eventos/:id/checkin` sempre filtra por `eventoId` e `tenantId`, rejeitando ingressos de outros eventos/tenants e retornando indicador explícito `alreadyCheckedIn: true` + horário (`checkedInAt`) em tentativa de reuso.
- **LGPD por perfil:**
  - `ADMIN` / `STAFF`: acesso total à lista, WhatsApp/e-mail completos, selo `"Quer contato"`, botão *"Cadastrar como Visitante"* e exportação `CSV`/`XLSX`.
  - `BASIC` `LEADER`/`ASSISTANT_LEADER` de ministério vinculado ao evento (incluindo `GERAL` quando houver ministério vinculado): acessa a lista e o check-in daquele evento com WhatsApp e e-mail mascarados (ex.: `(11) •••••-1234`, `j•••@dom.com`), sem `observacao`, sem botão de conversão para visitante e sem exportação.
  - `BASIC` comum: acessa apenas sua própria confirmação/comprovante e o contador agregado de vagas restantes.

### 3.4. Comprovante Leve (Zero Chromium no Servidor) e Cache Público
- Para evitar consumo de memória no container da API (Render 512 MB), o botão **"Salvar Comprovante (Imagem/PDF)"** gera o cartão em PNG diretamente no cliente via `<canvas>` + `qrcode` (download imediato para a galeria no celular) e oferece impressão/PDF limpa via `@media print` (`window.print()`).
- Páginas públicas de inscrição e ingresso (`/eventos/[id]` e `/ingresso/[token]`) usam `cache: 'no-store'` no server fetch para exibir lotação em tempo real sem risco de overbooking visual, e mutações de eventos públicos na Agenda acionam `/api/site/revalidate` em best-effort.

---

## 4. Etapas de Desenvolvimento

> **Regra de Execução:** O desenvolvimento deve avançar estritamente etapa por etapa. Ao concluir uma etapa, execute seu critério de validação, atualize imediatamente os checkboxes para `[x]` e o `Status` para `concluido`. Com o plano aprovado, o agente avança automaticamente para a etapa seguinte após o critério de validação passar, parando apenas em caso de falha, bloqueio ou mudança de escopo.

### Etapa 0 - Preparação, Baseline no Worktree e Dependência de Scanner QR
Status: concluido

- [x] Validar que o trabalho está isolado no worktree `../oneelo-feat-inscricoes-eventos` na branch `feat/inscricoes-eventos` (a partir de `origin/development`), com `node_modules` e variáveis `.env` operacionais para testes/Prisma
- [x] Instalar a dependência `jsqr` (e `@types/jsqr` se aplicável) em `apps/web/package.json` para leitura de QR Code via câmera em iOS Safari, Android e Desktop
- [x] Executar baseline dos testes unitários existentes relacionados (`npm test -w apps/api -- tenant-plan.spec.ts eventos.service.spec.ts eventos.controller.spec.ts website.service.spec.ts` e `npm run test:unit -w apps/web`) e `npm run test:i18n`
- [x] Critério de validação da etapa: dependência `jsqr` instalada no workspace `apps/web` e suítes baseline + `test:i18n` passando 100%.

### Etapa 1 - Modelagem Prisma, Migration e Governança de Planos (`FT-025`)
Status: concluido

- [x] Atualizar `apps/api/prisma/schema.prisma`:
  - [x] Adicionar em `Evento` os campos `aceitaInscricao`, `permitirInscricaoPublica`, `bannerUrl`, `bannerKey`, `limiteVagas`, `inscricoesEncerramEm` e `exigirCheckin` com `@map(...)` em inglês
  - [x] Criar os enums `OrigemInscricaoEvento` (`@@map("event_registration_origin")`) e `StatusInscricaoEvento` (`@@map("event_registration_status")`)
  - [x] Criar o model `EventoInscricao` (`@@map("tb_event_registration")`) com `ticketToken @unique`, `nomeNormalizado`, `visitanteMembroId`, relações em `Tenant`, `Evento`, `Membro` e `User` (`checkedInByUser`) e constraints `@@unique([eventoId, codigoConfirmacao])` e índices de consulta
- [x] Gerar e ajustar a migration SQL em `apps/api/prisma/migrations/<timestamp>_add_event_registrations/migration.sql` seguindo `migration-rules.md` (identificadores físicos em inglês + 3 índices parciais únicos para inscrição ativa por membro, usuário sem membro e participante público `(event_id, whatsapp, normalized_name)`), aplicar no banco local e executar `npm run db:generate -w apps/api`
- [x] Atualizar `apps/api/prisma/seed.ts` para limpar `eventoInscricao` antes de `evento` no reset destrutivo local
- [x] Atualizar `apps/api/test/helpers/e2e-test-context.ts` para limpar `eventoInscricao` antes de `evento` em `cleanupTenant`
- [x] Atualizar `apps/api/src/common/utils/tenant-plan.ts`:
  - [x] Adicionar `eventRegistrationInternal` (`GRATUITO: false`, `BASICO: true`, `PROFISSIONAL: true`) e `eventRegistrationPublic` (`GRATUITO: false`, `BASICO: false`, `PROFISSIONAL: true`) em `PlanFeatureKey`, `PlanCapabilities`, `PLAN_CAPABILITIES_MAP` e `FEATURE_LABELS`
- [x] Atualizar `apps/api/src/common/utils/tenant-plan.spec.ts` cobrindo `eventRegistrationInternal` e `eventRegistrationPublic` nos 3 planos e em `getMinimumPlanForFeature`
- [x] Atualizar `apps/web/src/types/index.ts` com as novas `PlanFeatureKey`/`PlanCapabilities`, novos campos em `Evento`, tipos `OrigemInscricaoEvento`, `StatusInscricaoEvento`, `EventoInscricao`, `EventoInscricoesResumo` e `MinhaInscricaoEvento`
- [x] Atualizar `apps/web/src/lib/plans-catalog.ts` incluindo `eventRegistrationInternal` e `eventRegistrationPublic` em `getDefaultPlanCapabilities`, `PLAN_FEATURE_GATE_COPY`, `PLAN_CATALOG` highlights e `PLAN_COMPARISON_SECTIONS`
- [x] Atualizar `apps/web/src/lib/plans-catalog.spec.ts` validando as novas capacidades nos planos Gratuito, Essencial e Profissional
- [x] Critério de validação da etapa: `npx prisma validate`, migration aplicada, `npm test -w apps/api -- tenant-plan.spec.ts` e `npx tsx --test apps/web/src/lib/plans-catalog.spec.ts` passando 100%.

### Etapa 2 - Backend Interno: Banner, Inscrições, Check-in, Conversão em Visitante e Notificações (`EventosModule`)
Status: concluido

- [x] Atualizar `apps/api/src/common/storage/image-upload.ts` adicionando `getEventBannerPath(tenantId, eventoId, file)`
- [x] Criar `apps/api/src/modules/eventos/dto/checkin-inscricao.dto.ts` (`inscricaoId?`, `codigoConfirmacao?`, `token?`)
- [x] Criar `apps/api/src/modules/eventos/dto/filter-inscricoes.dto.ts` (`search?`, `origem?`, `status?`)
- [x] Atualizar `apps/api/src/modules/eventos/dto/create-evento.dto.ts` e `apps/api/src/modules/eventos/dto/update-evento.dto.ts` com validação para `aceitaInscricao`, `permitirInscricaoPublica`, `limiteVagas` (`@IsInt`, `@Min(1)`), `inscricoesEncerramEm` (`@IsDateString`) e `exigirCheckin`
- [x] Criar `apps/api/src/modules/eventos/evento-inscricao.helper.ts` com geração de `codigoConfirmacao` (`EVT-XXXX`), geração de `ticketToken`, parser de QR/URL (`extractCheckinIdentifier`), verificação de janelas e mascaramento LGPD de telefone/e-mail
- [x] Criar `apps/api/src/modules/eventos/evento-inscricao.helper.spec.ts` testando geração/parsing de códigos, janelas de inscrição/cancelamento e mascaramento LGPD
- [x] Criar `apps/api/src/modules/eventos/evento-inscricoes.service.ts`:
  - [x] Implementar `confirmarPresencaInterna` (validação de plano `eventRegistrationInternal`, matriz `REUNIAO_INTERNA`/`MINISTERIO`/`GERAL`, trava `FOR UPDATE` em `$transaction` contra `limiteVagas`, reativação/prevenção de duplicidade, preenchimento automático de `Membro` ou fallback `User`)
  - [x] Implementar `cancelarInscricaoInterna` (antes de `dataInicio` em evento `AGENDADO`) e `listarMinhasInscricoes` (para `/personal-panel` e `/agenda/visualizacao`)
  - [x] Implementar `listarInscritosEvento` com suporte a `ADMIN`/`STAFF` (visão completa) e `BASIC` líder/co-líder de ministério vinculado ao evento inclusive `GERAL` (contatos mascarados LGPD, sem exposição de `desejaContatoPastoral`/observação sensível)
  - [x] Implementar `realizarCheckin` com suporte a `inscricaoId`, `codigoConfirmacao` ou `ticketToken` (via QR URL), bloqueio de evento `CANCELADO`, isolamento por evento/tenant e resposta explícita anti-reuso quando já estiver `PRESENTE`
  - [x] Implementar `converterEmVisitante` (exclusivo `ADMIN`/`STAFF`, deduplicação por WhatsApp E.164 em `Membro` `deletedAt: null` sem sobrescrever membro existente, criação de `VISITANTE` fora da cota quando novo e registro em `AuditLog`)
- [x] Atualizar `apps/api/src/modules/eventos/eventos.service.ts`:
  - [x] Validar capacidades de plano (`eventRegistrationInternal`, `eventRegistrationPublic`) e regra `tipo === GERAL` ao criar/atualizar evento, mantendo soft-lock seguro para edições de eventos legados pós-downgrade
  - [x] Implementar `uploadBanner` e `removeBanner` (bucket público `'tenant-logos'`) e excluir `bannerKey` no `remove()`
  - [x] Enriquecer `findAll` e `findOne` com agregação `vagasOcupadas`, `vagasRestantes`, `minhaInscricao` e `canManageInscricoes` sem N+1 queries
  - [x] Estender `update()` e `remove()` para notificar membros com inscrição `CONFIRMADA` (In-App/Push) em alterações de `dataInicio`, `dataFim` ou `local`, além de incluí-los na notificação de cancelamento (`IMP-011`)
- [x] Atualizar `apps/api/src/modules/eventos/eventos.controller.ts` e `apps/api/src/modules/eventos/eventos.module.ts` expondo rotas de banner, minha inscrição, lista de inscritos, check-in e conversão em visitante (com `StorageModule` e `PlanModule` se aplicável)
- [x] Criar `apps/api/src/modules/eventos/evento-inscricoes.service.spec.ts` e atualizar `eventos.service.spec.ts` e `eventos.controller.spec.ts` cobrindo toda a matriz de regras e notificações
- [x] Critério de validação da etapa: `npm test -w apps/api -- evento-inscricao.helper.spec.ts evento-inscricoes.service.spec.ts eventos.service.spec.ts eventos.controller.spec.ts` e `npm run build -w apps/api` passando 100%.

### Etapa 3 - Backend Público: Site da Igreja (`WebsiteModule`) e E2E da API
Status: concluido

- [x] Criar DTOs em `apps/api/src/modules/website/dto/`:
  - [x] `create-public-event-registration.dto.ts` (`nome`, `whatsapp`, `email?`, `observacao?`, `desejaContatoPastoral?`, `website?` honeypot, `turnstileToken?`)
  - [x] `lookup-public-event-tickets.dto.ts` (`whatsapp`, `identificador`)
  - [x] `cancel-public-event-ticket.dto.ts` (`whatsapp`)
- [x] Atualizar `apps/api/src/modules/website/website.service.ts`:
  - [x] Incluir `events` públicos próximos em `getPublicSiteData(slug)` somente quando `capabilities.eventRegistrationPublic === true`
  - [x] Implementar `getPublicEventDetail(slug, eventoId)` exigindo plano `PROFISSIONAL` + `tipo === GERAL` + `aceitaInscricao` + `permitirInscricaoPublica`
  - [x] Implementar `registerPublicForEvent(slug, eventoId, dto, ip)`: honeypot silencioso, `TurnstileService.verifyToken`, normalização WhatsApp E.164, trava `FOR UPDATE` de lotação, suporte a familiares no mesmo WhatsApp com `nomeNormalizado` distinto e erro `409` amigável com comprovante existente para mesma pessoa
  - [x] Implementar `lookupPublicTickets(slug, eventoId, dto)` (WhatsApp E.164 + primeiro nome ou código curto)
  - [x] Implementar `getPublicTicket(slug, eventoId, token)` e `cancelPublicTicket(slug, eventoId, token, dto)` validando WhatsApp E.164 informado antes de `dataInicio`
- [x] Atualizar `apps/api/src/modules/website/public-website.controller.ts` e `apps/api/src/modules/website/website.module.ts` expondo os endpoints públicos com `@Public()`, `@UseGuards(ThrottlerGuard)` e `@Throttle` adequado
- [x] Atualizar `apps/api/src/modules/website/website.service.spec.ts` cobrindo visibilidade pública por plano/tipo, inscrição pública, familiares no mesmo WhatsApp, resgate e autocancelamento
- [x] Criar `apps/api/test/eventos-inscricoes.e2e-spec.ts` e registrar em `scripts/branch-test-map.json` cobrindo:
  - [x] Trava de planos (`GRATUITO`, `BASICO`, `PROFISSIONAL`) e soft-lock após downgrade
  - [x] Matriz RBAC (`ADMIN`/`STAFF`, `BASIC` líder de Recepção em evento `GERAL` com contatos mascarados, `BASIC` comum bloqueado da lista, isolamento multi-tenant)
  - [x] Concorrência (`Promise.all` contra `limiteVagas: 1`) garantindo zero *overbooking* e reabertura automática ao cancelar
  - [x] Fluxo público completo: inscrição, familiares mesmo WhatsApp, duplicado `409`, resgate, autocancelamento, check-in idempotente/anti-reuso e conversão para visitante sem duplicar `Membro`
- [x] Critério de validação da etapa: `npm test -w apps/api -- website.service.spec.ts`, `npm run test:e2e -w apps/api -- test/eventos-inscricoes.e2e-spec.ts` (ou suíte E2E configurada) e `npm run build -w apps/api` passando 100%.

### Etapa 4 - Frontend Infra: Roteamento Público, Calendário, Comprovante PNG, Hooks e i18n
Status: concluido

- [x] Atualizar `apps/web/src/lib/reserved-slugs.ts` em `isPublicWebsitePath` para liberar `/{slug}/eventos/{id}` e `/{slug}/eventos/{id}/ingresso/{token}`
- [x] Atualizar `apps/web/src/lib/site-host.ts` em `isCustomDomainAllowedPath` para liberar `/eventos/{id}` e `/eventos/{id}/ingresso/{token}` em domínios próprios
- [x] Atualizar `apps/web/src/app/api/site/revalidate/route.ts` para aceitar `eventoId` opcional na revalidação de caminhos públicos de eventos
- [x] Atualizar `apps/web/src/lib/api-website.ts` com os tipos públicos e funções `getPublicEventDetail`, `getPublicEventTicket`, `registerPublicEvent`, `lookupPublicEventTickets` e `cancelPublicEventTicket` (`cache: 'no-store'` nas consultas com lotação/ingresso)
- [x] Atualizar `apps/web/src/lib/calendar-url-builder.ts` e `apps/web/src/lib/calendar-url-builder.spec.ts` para suportar `ticketUrl`/`publicEventUrl` opcionais em `mapEventoToCalendarEvent` incluindo o link do ingresso na descrição (Google, Apple `.ics` e Outlook)
- [x] Criar `apps/web/src/lib/event-ticket-export.ts` para gerar imagem PNG do comprovante de inscrição via `<canvas>` + `qrcode` (sem depender de backend/Chromium) e helpers de parsing/formatação de código curto
- [x] Atualizar `apps/web/src/hooks/use-eventos.ts` com os novos campos de inscrição, funções de confirmação/cancelamento interno, upload/remoção de banner e novo hook `useEventoInscricoes`
- [x] Atualizar `apps/web/messages/pt-BR.json`, `apps/web/messages/pt-PT.json` e `apps/web/messages/en-US.json` com todas as novas chaves da feature mantendo 100% de paridade e placeholders validados por `check-i18n.cjs`
- [x] Critério de validação da etapa: `npm run test:i18n`, `npm run test:unit -w apps/web` e `npm run typecheck -w apps/web` passando 100%.

### Etapa 5 - Frontend Dashboard: Gestão (`/agenda`), Check-in QR Code, `/agenda/visualizacao` e `/personal-panel`
Status: concluido

- [x] Criar `apps/web/src/components/app/evento-ticket-modal.tsx` (modal de comprovante do membro com código curto `EVT-XXXX`, QR Code via `qrcode`, botões *"Salvar Comprovante (Imagem/PDF)"*, *"Adicionar à Agenda"* com link e *"Cancelar confirmação"*)
- [x] Criar `apps/web/src/components/app/evento-qr-scanner-modal.tsx` (câmera via `getUserMedia` + `jsqr`, fallback de código manual `EVT-XXXX`, feedback visual imediato de sucesso, erro e alerta explícito anti-reuso *"Check-in já realizado às HH:mm"*)
- [x] Criar `apps/web/src/components/app/evento-inscricoes-modal.tsx`:
  - [x] Topo com `StatCard`s (Confirmados, Vagas restantes, Presentes e Interessados em contato pastoral para `ADMIN`/`STAFF`)
  - [x] Barra de busca/filtros reativos (nome, código, origem `MEMBRO`/`PUBLICO`, status)
  - [x] Lista responsiva com mascaramento LGPD para `BASIC` líder, check-in 1-clique (`Marcar presença`), abertura do scanner QR, selo `"Quer contato"` + botão `"Cadastrar como Visitante"` (`ADMIN`/`STAFF`) e exportação `CSV` / `Excel (.xlsx)` (`ADMIN`/`STAFF` respeitando `exportXlsx`)
- [x] Atualizar `apps/web/src/app/(dashboard)/agenda/page.tsx`:
  - [x] Seção de inscrições no modal de criar/editar evento: toggle *"Habilitar confirmação de presença / inscrições"* (`PlanUpgradeGate` no `GRATUITO`), toggle *"Permitir inscrição pública no site"* (`PROFISSIONAL` + `tipo === GERAL`, `PlanUpgradeGate` nos planos inferiores, link `/[slug]/eventos/[id]` + *"Copiar Link"*), upload/remoção de banner (`bannerUrl`), `limiteVagas`, `inscricoesEncerramEm` e `exigirCheckin`
  - [x] Botão **"Inscritos (X)"** nos cards de eventos elegíveis abrindo `<EventoInscricoesModal />`
  - [x] Revalidação best-effort do site público (`/api/site/revalidate`) ao criar/editar/excluir evento público
- [x] Atualizar `apps/web/src/app/(dashboard)/agenda/visualizacao/page.tsx`:
  - [x] Exibir badge de vagas restantes / *"Vagas esgotadas"* e status de confirmação do usuário
  - [x] Botões 1-clique **"Confirmar presença"**, **"Cancelar confirmação"** e **"Ver Comprovante (QR Code)"** (abrindo `<EventoTicketModal />`)
  - [x] Exibir botão **"Inscritos / Check-in"** quando `evento.canManageInscricoes === true` (permitindo a um `BASIC` líder de Recepção gerenciar check-in mesmo em eventos `GERAL` vinculados ao seu ministério)
- [x] Atualizar `apps/web/src/app/(dashboard)/personal-panel/page.tsx`:
  - [x] Adicionar bloco dedicado **"Minhas Inscrições"** exibindo confirmações futuras do usuário com 1 toque para abrir o `<EventoTicketModal />` na porta do evento
- [x] Critério de validação da etapa: `npm run typecheck -w apps/web` e `npm run lint:changed` (ou `npm run lint:check -w apps/web` nos arquivos alterados) passando sem erros.

### Etapa 6 - Frontend Site Público: Vitrine em `/[slug]`, Página `/[slug]/eventos/[id]` e Ingresso `/ingresso/[token]`
Status: concluido

- [x] Criar `apps/web/src/components/public-site/site-events-section.tsx` exibindo próximos eventos públicos abertos para inscrição com vagas, data, local, banner e CTA para inscrição
- [x] Atualizar `apps/web/src/components/public-site/site-header.tsx`, `site-hero.tsx` e `apps/web/src/app/[slug]/page.tsx` para exibir a seção de Eventos / Programação quando `site.events.length > 0` (`PROFISSIONAL`)
- [x] Criar `apps/web/src/components/public-site/public-event-registration-client.tsx`:
  - [x] Formulário enxuto: Nome completo, WhatsApp (`InternationalPhoneInput`), E-mail opcional, Observação opcional, checkbox `desejaContatoPastoral`, honeypot oculto e `TurnstileWidget`
  - [x] Comprovante imediato pós-inscrição com QR Code, código `EVT-XXXX`, *"Salvar Comprovante (Imagem/PDF)"*, *"Adicionar à Agenda"* (link direto do ingresso na descrição) e link permanente
  - [x] Bloco *"Já se inscreveu? Ver meu ingresso"* com resgate por WhatsApp + Primeiro nome/código exibindo múltiplos familiares
- [x] Criar `apps/web/src/app/[slug]/eventos/[id]/page.tsx` com `generateMetadata` completo (`bannerUrl` ou fallback `/${slug}/og` para WhatsApp/Instagram), suporte a custom domain e retorno `404` quando inelegível
- [x] Criar `apps/web/src/components/public-site/public-ticket-client.tsx` e `apps/web/src/app/[slug]/eventos/[id]/ingresso/[token]/page.tsx` com comprovante QR, *"Salvar Comprovante (Imagem/PDF)"*, *"Adicionar à Agenda"* e autocancelamento mediante confirmação do WhatsApp até o início do evento
- [x] Critério de validação da etapa: `npm run typecheck -w apps/web` e `npm run build -w apps/web` passando 100% sem erros de SSR/rotas dinâmicas.

### Etapa 7 - Validação Integrada, Regressão Completa, Documentação e Fechamento
Status: em andamento (aguardando UAT)

- [x] Executar suíte de checagem completa da Trilha C / `IMP-014`:
  - [x] `npm run test:i18n`
  - [x] `npm run test:typecheck`
  - [x] `npm run test:lint:changed`
  - [x] `npm run test:unit`
  - [x] `npm run test:branch` e `apps/api` E2E (`test/eventos-inscricoes.e2e-spec.ts` + `test/eventos-ministerios.e2e-spec.ts` + `test/public-plans-triagem.e2e-spec.ts`)
  - [x] `npm run build -w apps/api` e `npm run build -w apps/web`
- [x] Atualizar documentação de contexto em `ai-context/`:
  - [x] `ai-context/database/models.md` (novos campos em `Event` e nova entidade `EventoInscricao` / `tb_event_registration`)
  - [x] `ai-context/backlog/permissions-matrix.md` (matriz de inscrições, check-in, mascaramento LGPD para `BASIC` líder e conversão de visitante)
  - [x] `ai-context/business-rules/validation-rules.md` (regras de lotação atômica, familiares no mesmo WhatsApp, cancelamento e notificações)
  - [ ] `ai-context/backlog/inscricoes-confirmacao-eventos.md` e `ai-context/backlog/README.md` (marcar `FT-030` como concluído após aprovação do UAT)
  - [ ] `ai-context/plans/inscricoes-confirmacao-eventos-plan.md` e `ai-context/plans/README.md` (marcar como `✅ Concluído` após aprovação do UAT)
- [ ] Apresentar roteiro curto de homologação humana (UAT em 3–5 passos desktop/mobile) ao usuário e aguardar `"Aprovado"` antes do merge/push para `development` e limpeza do worktree
- [ ] Critério de validação da etapa: todos os testes, lint, typecheck, i18n e builds de produção (`apps/api` e `apps/web`) 100% verdes, UAT aprovado e `development` sincronizada sem pendências.

---

## 5. Critérios de Aceite Gerais

- [ ] Planos respeitam estritamente `FT-025`: `GRATUITO` bloqueado (`PlanUpgradeGate`), `BASICO` (*Essencial*) com confirmação interna de membros + check-in, e `PROFISSIONAL` com inscrição pública aberta no site + link compartilhável `/[slug]/eventos/[id]` (e `plans-catalog.ts` atualizado)
- [ ] Eventos `MINISTERIO` e `REUNIAO_INTERNA` (ou `GERAL` sem `permitirInscricaoPublica`) nunca são expostos em rotas ou listagens públicas; downgrade preserva histórico em soft-lock sem permitir novas inscrições acima da capacidade atual
- [ ] Concorrência em `limiteVagas` é serializada via transação + lock `FOR UPDATE`, garantindo zero *overbooking* e reabertura automática imediata em caso de cancelamento antes do início do evento
- [ ] Inscrições públicas aceitam familiares com o mesmo WhatsApp e nomes normalizados distintos, bloqueiam duplicidade da mesma pessoa (`409` amigável), permitem resgate sem login, autocancelamento por confirmação do WhatsApp, download PNG/PDF do comprovante, *"Adicionar à Agenda"* com link do ingresso e proteção anti-abuso (`@Throttle`, honeypot e Turnstile)
- [ ] Portaria/check-in garante privacidade LGPD (contatos completos/exportação/conversão para `VISITANTE` apenas `ADMIN`/`STAFF`; `BASIC` líder de ministério vinculado vê contatos mascarados), leitura por câmera QR Code + código manual `EVT-XXXX` com alerta explícito anti-reuso e bloqueio para eventos cancelados
- [ ] Alterações de data/horário/local ou cancelamento notificam automaticamente os membros confirmados (In-App/Push)
- [ ] `typecheck`, `lint:changed`, `test:i18n`, testes unitários, suíte E2E e builds de produção (`apps/api` e `apps/web`) passam integralmente sem erros
