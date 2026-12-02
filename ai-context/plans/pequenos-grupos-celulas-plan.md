# Plano - Módulo de Grupos de Crescimento / Pequenos Grupos / Células (FT-028)

Status geral: planejado  
Data de criação: 2026-12-01  
Branch sugerida para implementação: `feature/grupos-crescimento-celulas`  

## Planos e Referências Relacionados

- [Backlog FT-028 — Grupos de Crescimento / Pequenos Grupos / Células](../backlog/pequenos-grupos-celulas.md)
- [Plano Unificado Go-To-Market (FT-025 + FT-026 + FT-027)](go-to-market-planos-cadastro-landing-plan.md)
- [Plano Refatoração Contextual da Sidebar (IMP-012)](refatoracao-sidebar-navegacao-plan.md)
- [Plano Exportação Excel `.xlsx` (FT-024)](exportacao-excel-xlsx-plan.md)
- [Plano Auto-Cadastro Público de Membros e Visitantes (FT-018)](novo-membro-auto-cadastro-plan.md)
- [Template Oficial de Plano](PLAN_TEMPLATE.md)

---

## 1. Objetivo da Entrega

Entregar o MVP completo do módulo **Grupos de Crescimento / Pequenos Grupos / Células (`/grupos`)**, exclusivo a partir do plano **Essencial (`BASICO`)** e **Profissional (`PROFISSIONAL`)**, unindo:

1. **Terminologia denominacional configurável (`GroupTerminology`):** preset fechado no `Tenant` (`GRUPOS_CRESCIMENTO`, `PEQUENOS_GRUPOS`, `CELULAS`) refletido dinamicamente em Sidebar, Header, títulos e CTAs nos 3 idiomas (`pt-BR`, `pt-PT`, `en-US`) sem alterar rotas ou contratos de API.
2. **Gestão de grupos, liderança contextual e participantes:** papéis `LEADER`, `CO_LEADER` e `MEMBER` com flag booleana `isHost` (permitindo líder-anfitrião), múltiplos grupos por membro, soft-leave preservando histórico e indicador de *"Membros sem grupo"*.
3. **Chamada mobile-first de 30 segundos:** registro idempotente por `(grupoId, dataEncontro)`, 1 toque por participante (`PRESENTE`/`AUSENTE`/`JUSTIFICADO`), suporte a visitantes (existente, avulso ou salvo em `Membro` `VISITANTE` com deduplicação segura por WhatsApp) e anotações pastorais protegidas por LGPD.
4. **Inteligência pastoral prática + Padrão ODS:** 3 estados de relatório semanal (`ENTREGUE`, `AGUARDANDO_DIA`, `PENDENTE`), alerta de 3+ ausências seguidas via Window Function (1 query, sem N+1), KPIs pastorais no topo de `/grupos`, 1 card leve condicional no `/dashboard` para planos pagos, sub-rotas `/grupos/visualizacao` e `/grupos/exportacao` (CSV + `.xlsx`) e integração no `Painel Pessoal`.

---

## 2. Contexto e Diagnóstico

A auditoria técnica da base de código atual identificou pontos estruturais que precisam ser tratados desde o desenho:

- **Bloqueio pré-existente no Middleware:** `apps/web/src/middleware.ts` (linha 256) lista `'/grupos'` dentro de `blockedBasicPaths`. Se não for removido, nenhum `Role.BASIC` com papel de `LEADER`/`CO_LEADER` conseguirá acessar `/grupos` para lançar a chamada mobile (será redirecionado para `/personal-panel`).
- **Placeholder legado com encoding corrompido:** `apps/web/src/app/(dashboard)/grupos/page.tsx` hoje exibe `<ComingSoon />` com strings UTF-8 corrompidas (`cÃ©lulas`, `frequÃªncia`), e `apps/web/src/components/app/header.tsx` tem `'/grupos': 'Grupos'` hardcoded.
- **Governança de planos (`FT-025`) e Sidebar (`IMP-012`):** `PlanFeatureKey` / `PlanCapabilities` ainda não possuem `gruposCrescimento`; `plans-catalog.ts` ainda agrupa `Grupos/Células e Ministério Kids` sob `comingSoon: true`; `sidebar-navigation.ts` e `sidebar-navigation.spec.ts` atualmente afirmam que `/grupos` não aparece na sidebar.
- **Ciclo de vida de membros:** `apps/api/src/modules/membros/membros.service.ts` (`remove` e `bulkRemove`) limpa vínculos em `ministerioMembro` e `membroTag`, e precisará encerrar vínculos ativos em `GrupoMembro` para evitar membros excluídos/inativos aparecendo na chamada e gerando falsos alertas de falta.
- **Privacidade (LGPD) e Performance:** `anotacoesPastorais` e faltas individuais são dados sensíveis que jamais podem vazar para `BASIC` participante comum ou exportações padrão; alertas de 3+ faltas consecutivas precisam rodar em 1 consulta agregada para não pressionar o pool PgBouncer (Render Free + Supabase).

---

## 3. Decisões de Arquitetura, Riscos e Engenharia

### 3.1. Modelagem Prisma e Convenção Física (`apps/api/prisma/schema.prisma`)
Seguir estritamente a convenção do repositório (nomes PT-BR no Prisma Client + `@map`/`@@map` em EN no PostgreSQL) e aplicar **`onDelete: Cascade`** em todas as FKs para `Tenant` e `Grupo` (garantindo teardown limpo nos testes E2E da `IMP-014`):

- **Enums novos (reaproveitando `ModalidadeCulto` já existente):**
  - `GroupTerminology` (`GRUPOS_CRESCIMENTO @map("GROWTH_GROUPS")`, `PEQUENOS_GRUPOS @map("SMALL_GROUPS")`, `CELULAS @map("CELLS")`) → campo `groupTerminology` em `Tenant` (`@default(GRUPOS_CRESCIMENTO)`).
  - `PerfilGrupo` (`MISTO`, `CASAIS`, `JOVENS`, `ADOLESCENTES`, `MULHERES`, `HOMENS`, `SENIOR`).
  - `StatusGrupo` (`ATIVO @map("ACTIVE")`, `EM_PAUSA @map("PAUSED")`, `ENCERRADO @map("CLOSED")`).
  - `GrupoMembroRole` (`LEADER`, `CO_LEADER`, `MEMBER`).
  - `StatusEncontroGrupo` (`REALIZADO @map("HELD")`, `CANCELADO @map("CANCELLED")`).
  - `StatusPresencaGrupo` (`PRESENTE @map("PRESENT")`, `AUSENTE @map("ABSENT")`, `JUSTIFICADO @map("EXCUSED")`).
- **Tabelas novas:**
  - `Grupo` (`tb_group`): `id`, `tenantId`, `nome`, `descricao?`, `perfil`, `modalidade` (`ModalidadeCulto`), `diaSemana?` (`0..6`), `horario?` (`"HH:mm"`), `bairro?`, `cidade?`, `estado?`, `endereco?`, `complemento?`, `linkOnline?`, `status`, `createdAt`, `updatedAt`. Índices: `[tenantId]`, `[tenantId, status]`, `[tenantId, diaSemana]`.
  - `GrupoMembro` (`tb_group_member`): `id`, `tenantId`, `grupoId`, `membroId`, `role` (`GrupoMembroRole`), `isHost` (`Boolean @default(false)`), `ativo` (`Boolean @default(true)`), `entrouEm`, `saiuEm?`, timestamps. Constraints: `@@unique([grupoId, membroId])`, `@@index([tenantId, ativo])`, `@@index([membroId, ativo])`.
  - `GrupoEncontro` (`tb_group_meeting`): `id`, `tenantId`, `grupoId`, `dataEncontro` (`DateTime @db.Date`), `status`, `tema?`, `anotacoesPastorais?`, `registradoPorUserId?`, timestamps. Constraints: `@@unique([grupoId, dataEncontro])`, `@@index([tenantId, dataEncontro])`, `@@index([grupoId, status, dataEncontro])`.
  - `GrupoEncontroPresenca` (`tb_group_meeting_attendance`): `id`, `tenantId`, `encontroId`, `membroId?` (null para visitante avulso), `status`, `isVisitor` (`Boolean @default(false)`), `visitanteNome?`, `visitanteWhatsapp?`, `observacao?`, timestamps. Constraints: `@@unique([encontroId, membroId])`, `@@index([tenantId, encontroId])`, `@@index([membroId, status])`.

### 3.2. Governança de Planos (`FT-025`), RBAC Contextual e Privacidade (LGPD)
- **Feature flag oficial `gruposCrescimento`:** `false` no `GRATUITO`, `true` em `BASICO` e `PROFISSIONAL`.
  - Backend: **todos** os endpoints de `/api/grupos/*` (incluindo `/api/grupos/meus`) validam `planEnforcement.assertFeatureEnabled(tenantId, 'gruposCrescimento')`.
  - Frontend: `ADMIN` no `GRATUITO` vê o item com cadeado na Sidebar e `<PlanUpgradeGate feature="gruposCrescimento" />` ao abrir `/grupos`; `STAFF` e `BASIC` não veem o módulo nem no `Painel Pessoal` quando bloqueado/em downgrade.
- **RBAC Contextual (`AuthorizationService`):**
  - `ADMIN` / `STAFF`: gestão completa de todos os grupos do tenant.
  - `BASIC` com `GrupoMembro` ativo (`role IN (LEADER, CO_LEADER)` em `grupo.status !== ENCERRADO`): pode listar seus grupos, gerenciar participantes e registrar/editar encontros **exclusivamente nos grupos que lidera**; não cria nem exclui grupos do tenant.
  - `BASIC` participante comum (`role = MEMBER`): acessa somente `/api/grupos/meus` no `Painel Pessoal` com `select` estrito (**sem `anotacoesPastorais` e sem faltas/presenças de colegas**).
- **Endereço residencial e LGPD:** endereço completo (`endereco`, `complemento`, `linkOnline`) é retornado apenas para `ADMIN`, `STAFF` e participantes/líderes ativos daquele grupo; em `/grupos/visualizacao`, membros de fora do grupo veem apenas bairro/cidade e modalidade; `/grupos/exportacao` não inclui `anotacoesPastorais`.

### 3.3. Regras de Negócio da Chamada 30s, Visitantes e Saúde Pastoral
- **Visitantes rápidos (Opção A):**
  - Na chamada mobile, cada visitante pode ser: (i) `membroId` de `VISITANTE` já existente; (ii) **visitante avulso** (`isVisitor: true`, `membroId: null`, `visitanteNome`, `visitanteWhatsapp?`) salvo apenas no encontro sem poluir `tb_member`; ou (iii) **salvo como visitante da igreja** (`cadastrarComoVisitante: true`).
  - Quando `cadastrarComoVisitante: true`, o backend normaliza o telefone via `member-deduplication.helper.ts`: se já existir `Membro` ativo/inativo/visitante no tenant com o mesmo WhatsApp, **apenas vincula `membroId` sem sobrescrever nome ou status**; se não existir, cria `Membro` com `status: StatusMembro.VISITANTE` (fora da cota de membros ativos).
- **Idempotência de encontro:** salvar encontro na mesma `(grupoId, dataEncontro)` realiza atualização controlada (ou retorna aviso explícito para editar o registro existente), impedindo duplicações por toque duplo em rede móvel instável.
- **Status semanal (3 estados em `America/Sao_Paulo`, semana segunda–domingo):**
  - `ENTREGUE`: existe encontro (`REALIZADO` ou `CANCELADO`) na semana operacional;
  - `AGUARDANDO_DIA`: grupo `ATIVO` cujo `diaSemana`/`horario` habitual na semana ainda não ocorreu;
  - `PENDENTE`: grupo `ATIVO` cujo dia habitual na semana já passou sem relatório (ou sem dia fixo após o fechamento da semana anterior). Grupos `EM_PAUSA` e `ENCERRADO` retornam `NAO_APLICAVEL` e nunca geram alerta.
- **Alerta de 3+ faltas seguidas (1 query SQL com Window Function):**
  - Considera apenas `GrupoMembro.ativo = true` em grupos `ATIVO`, e apenas encontros `REALIZADO` com `dataEncontro >= DATE(grupoMembro.entrouEm)`.
  - `CANCELADO` é ignorado na janela; `JUSTIFICADO` **interrompe/não conta** para a sequência crítica de `AUSENTE` (apenas 3+ `AUSENTE` consecutivos mais recentes disparam o alerta).
- **Card no `/dashboard` (Opção A):**
  - `DashboardService.getIndicadores` só consulta `tb_group` (retornando `gruposAtivos`) quando o tenant tiver `gruposCrescimento === true`, mantendo **zero impacto** no plano `GRATUITO`.

---

## 4. Etapas de Desenvolvimento

> **Regra de Execução:** O desenvolvimento deve avançar estritamente etapa por etapa. Ao concluir uma tarefa ou etapa, atualize imediatamente seu checkbox para `[x]`, apresente o resumo das validações e **aguarde a autorização explícita do usuário antes de iniciar a etapa seguinte**.

### Etapa 0 - Preparação de Branch e Baseline
Status: planejado

- [x] Confirmar sincronização de `development` com `origin/development` e criar a branch `feature/grupos-crescimento-celulas`
- [x] Executar baseline dos testes unitários de planos e sidebar (`npm test -w apps/api -- tenant-plan.spec.ts` e `npx tsx --test apps/web/src/lib/sidebar-navigation.spec.ts apps/web/src/lib/plans-catalog.spec.ts`)
- [x] Critério de validação da etapa: branch `feature/grupos-crescimento-celulas` ativa a partir de `development` e suítes baseline passando sem falhas.

### Etapa 1 - Modelagem Prisma, Migration e Governança de Planos (`FT-025`)
Status: planejado

- [x] Atualizar `apps/api/prisma/schema.prisma`:
  - [x] Adicionar enums `GroupTerminology`, `PerfilGrupo`, `StatusGrupo`, `GrupoMembroRole`, `StatusEncontroGrupo` e `StatusPresencaGrupo` com `@map`/`@@map` em inglês
  - [x] Adicionar campo `groupTerminology GroupTerminology @default(GRUPOS_CRESCIMENTO) @map("group_terminology")` e relações em `Tenant` e `Membro`
  - [x] Criar models `Grupo` (`tb_group`), `GrupoMembro` (`tb_group_member` com `isHost`, `ativo`, `entrouEm`, `saiuEm` e `@@unique([grupoId, membroId])`), `GrupoEncontro` (`tb_group_meeting` com `dataEncontro @db.Date` e `@@unique([grupoId, dataEncontro])`) e `GrupoEncontroPresenca` (`tb_group_meeting_attendance` com suporte a `membroId?`, `isVisitor`, `visitanteNome?`, `visitanteWhatsapp?`), todos com `onDelete: Cascade` para `Tenant`/`Grupo` e índices operacionais
- [x] Gerar e aplicar migration Prisma em `apps/api/prisma/migrations/` e regenerar o Prisma Client (`npm run db:generate -w apps/api`)
- [x] Atualizar `apps/api/src/common/utils/tenant-plan.ts`:
  - [x] Adicionar `gruposCrescimento` em `PlanFeatureKey`, `PlanCapabilities`, `PLAN_CAPABILITIES_MAP` (`GRATUITO: false`, `BASICO: true`, `PROFISSIONAL: true`) e `FEATURE_LABELS`
- [x] Atualizar `apps/api/src/common/utils/tenant-plan.spec.ts`:
  - [x] Adicionar testes cobrindo `gruposCrescimento` nos 3 planos e mensagem de restrição (`BASICO` como plano mínimo)
- [x] Atualizar `apps/web/src/types/index.ts`:
  - [x] Adicionar `gruposCrescimento` em `PlanFeatureKey` e `PlanCapabilities`, `GroupTerminology` em `Tenant`, vínculos `grupos` em `AuthUser['membro']` e interfaces de domínio `Grupo`, `GrupoMembro`, `GrupoEncontro`, `GrupoEncontroPresenca`, `GrupoResumoSaude` e `GrupoAlertaAusencia`
- [x] Atualizar `apps/web/src/lib/plans-catalog.ts`:
  - [x] Incluir `gruposCrescimento` em `getDefaultPlanCapabilities` e entrada completa em `PLAN_FEATURE_GATE_COPY` para `<PlanUpgradeGate />`
  - [x] Separar o highlight e a linha de comparação de `Grupos de Crescimento / Células` (removendo `comingSoon` em `BASICO`/`PROFISSIONAL`) de `Ministério Kids` e `Patrimônio` (mantidos como `comingSoon: true`)
- [x] Atualizar `apps/web/src/lib/plans-catalog.spec.ts` cobrindo `gruposCrescimento` e remoção de `comingSoon` para Grupos
- [x] Critério de validação da etapa: migration aplicada, `npx prisma validate`, `npm test -w apps/api -- tenant-plan.spec.ts` e `npx tsx --test apps/web/src/lib/plans-catalog.spec.ts` passando 100%.

### Etapa 2 - Backend: Autorização Contextual, Terminologia do Tenant e Ciclo de Vida de Membros
Status: planejado

- [x] Atualizar `apps/api/src/common/authorization/authorization.service.ts`:
  - [x] Implementar `isGroupLeader(user, grupoId)`, `canManageGroup(user, grupoId)`, `assertCanManageGroup(user, grupoId)`, `isActiveGroupParticipant(user, grupoId)` e `getManagedGroupIds(user)` considerando apenas `GrupoMembro.ativo = true` e `role IN (LEADER, CO_LEADER)`
- [x] Criar `apps/api/src/modules/auth/dto/update-group-terminology.dto.ts` validando `@IsEnum(GroupTerminology)`
- [x] Atualizar `apps/api/src/modules/auth/auth.controller.ts`:
  - [x] Adicionar endpoint `PATCH /api/auth/tenant/group-terminology` protegido por `@UseGuards(JwtAuthGuard)` e `@Roles(Role.ADMIN)`
- [x] Atualizar `apps/api/src/modules/auth/auth.service.ts`:
  - [x] Expor `groupTerminology` no payload de `tenant` em login e `GET /api/auth/me`
  - [x] Expor `membro.grupos` (vínculos ativos `GrupoMembro` com `grupoId`, `role`, `isHost` e resumo do grupo) no `GET /api/auth/me` quando o tenant possuir `gruposCrescimento`
  - [x] Implementar `updateTenantGroupTerminology(tenantId, dto, userId, ip)` com registro em `AuditLog`
- [x] Atualizar `apps/api/src/modules/auth/auth.service.spec.ts` cobrindo `groupTerminology` e `membro.grupos`
- [x] Atualizar `apps/api/src/modules/membros/membros.service.ts`:
  - [x] Em `remove`, `bulkRemove` e transições de status para `INATIVO`/`TRANSFERIDO`, atualizar `grupoMembro.updateMany({ where: { membroId, ativo: true }, data: { ativo: false, saiuEm: new Date() } })` preservando o histórico de `GrupoEncontroPresenca`
- [x] Atualizar `apps/api/src/common/interceptors/audit.interceptor.ts`:
  - [x] Incluir `'grupos'` na lista `AUDITED_PATHS`
- [x] Critério de validação da etapa: `npm test -w apps/api -- auth.service.spec.ts membros.service.spec.ts` e `npm run build -w apps/api` passando sem erros.

### Etapa 3 - Backend: Módulo `GruposModule` (CRUD, Chamada 30s, Visitantes, Saúde Pastoral e Card no Dashboard)
Status: planejado

- [x] Criar DTOs validados em `apps/api/src/modules/grupos/dto/`:
  - [x] `create-grupo.dto.ts` e `update-grupo.dto.ts` (validação de `PerfilGrupo`, `ModalidadeCulto`, `diaSemana` `0..6`, `horario` `HH:mm`, `StatusGrupo`, endereço/link online)
  - [x] `manage-grupo-membro.dto.ts` (`membroId`, `role: LEADER | CO_LEADER | MEMBER`, `isHost: boolean`)
  - [x] `save-grupo-encontro.dto.ts` (`dataEncontro` ISO date, `status: REALIZADO | CANCELADO`, `tema?`, `anotacoesPastorais?`, array `presencas` e array `visitantes` com suporte a `membroId?`, `nome`, `whatsapp?`, `cadastrarComoVisitante?`)
  - [x] `filter-grupos.dto.ts` (`search?`, `perfil?`, `modalidade?`, `diaSemana?`, `status?`, `bairro?`, `liderMembroId?`, `reportStatus?`)
- [x] Criar helper puro de saúde pastoral em `apps/api/src/modules/grupos/grupos-health.helper.ts`:
  - [x] Calcular faixa da semana operacional (segunda a domingo em `America/Sao_Paulo`) e classificar cada grupo nos 3 estados `ENTREGUE`, `AGUARDANDO_DIA` ou `PENDENTE` (e `NAO_APLICAVEL` para `EM_PAUSA`/`ENCERRADO`)
  - [x] Implementar utilitário de agrupamento/validação de alertas de 3+ `AUSENTE` consecutivos (ignorando `CANCELADO` e quebrando sequência em `PRESENTE`/`JUSTIFICADO`)
- [x] Criar `apps/api/src/modules/grupos/grupos-health.helper.spec.ts` cobrindo fronteiras de semana, fuso BRT, grupo antes/depois do dia habitual, `EM_PAUSA`/`ENCERRADO` e sequências `AUSENTE`/`JUSTIFICADO`/`CANCELADO`
- [x] Criar `apps/api/src/modules/grupos/grupos.service.ts`:
  - [x] Implementar CRUD de grupos (`create`, `findAll` com filtros + status semanal + contadores, `findOne`, `update`, `updateStatus`, `remove`) com isolamento estrito por `tenantId` e escopo filtrado para `BASIC` líder
  - [x] Implementar gestão de participantes (`addOrReactivateMembro`, `updateMembro`, `removeMembro` via soft-leave `ativo = false, saiuEm = now`) e `listMembrosSemGrupo(tenantId)`
  - [x] Implementar `saveEncontro(tenantId, grupoId, dto, user)` em `$transaction`: normalização de data civil, upsert idempotente do encontro por `(grupoId, dataEncontro)`, validação de `membroId` via `this.prisma.client.membro` (`deletedAt: null`), processamento seguro de visitantes rápidos (avulso vs `Membro VISITANTE` com deduplicação via `member-deduplication.helper.ts` sem sobrescrever membro existente) e atualização atômica das presenças (`deleteMany` + `createMany` para suportar `membroId` anulável)
  - [x] Implementar `getHealthSummary(tenantId, user)` e `getConsecutiveAbsenceAlerts(tenantId, user)` usando **1 query SQL com Window Function (`ROW_NUMBER() OVER (...)`)** filtrando encontros `REALIZADO`, `dataEncontro >= DATE(entrouEm)` e 3+ `AUSENTE` seguidos
  - [x] Implementar `findMyGroups(tenantId, user)` para o `Painel Pessoal` com `select` LGPD estrito (**excluindo `anotacoesPastorais` e faltas individuais** quando o usuário for `MEMBER` comum)
  - [x] Garantir mascaramento de endereço residencial completo em `findAllVisualizacao` para usuários que não são `ADMIN`/`STAFF` nem participantes ativos daquele grupo
- [x] Criar `apps/api/src/modules/grupos/grupos.controller.ts`:
  - [x] Aplicar `planEnforcement.assertFeatureEnabled(tenantId, 'gruposCrescimento')` em todos os endpoints
  - [x] Expor endpoints REST sob `@Controller('grupos')`: `GET /`, `GET /resumo-saude`, `GET /membros-sem-grupo`, `GET /meus`, `GET /visualizacao`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id`, `POST /:id/membros`, `PATCH /:id/membros/:membroId`, `DELETE /:id/membros/:membroId`, `GET /:id/encontros`, `POST /:id/encontros`, `PATCH /:id/encontros/:encontroId` com `@Roles` e `AuthorizationService.assertCanManageGroup`
- [x] Criar `apps/api/src/modules/grupos/grupos.module.ts` e registrar `GruposModule` em `apps/api/src/app.module.ts`
- [x] Criar `apps/api/src/modules/grupos/grupos.service.spec.ts` e `apps/api/test/grupos.e2e-spec.ts` (conectado em `scripts/branch-test-map.json`) cobrindo RBAC (`ADMIN`/`STAFF`/`BASIC LEADER`/`BASIC MEMBER`), trava de plano `GRATUITO` (`403`), deduplicação de visitante sem sobrescrever membro `ATIVO`, idempotência de encontro, isolamento LGPD de `anotacoesPastorais` e validação da Window Function de 3+ faltas no PostgreSQL real
- [x] Atualizar `apps/api/src/modules/dashboard/dashboard.service.ts` e `dashboard.service.spec.ts`:
  - [x] Retornar `gruposAtivos?: number` no `getIndicadores` **somente** quando o tenant tiver `gruposCrescimento === true` (zero query extra para plano `GRATUITO`), mantendo retrocompatibilidade total
- [x] Critério de validação da etapa: `npm test -w apps/api -- grupos-health.helper.spec.ts grupos.service.spec.ts dashboard.service.spec.ts` e `npm run build -w apps/api` passando 100%.

### Etapa 4 - Frontend: Middleware, Terminologia Dinâmica, Sidebar/Header e i18n (`pt-BR`, `pt-PT`, `en-US`)
Status: planejado

- [x] Atualizar `apps/web/src/middleware.ts`:
  - [x] Remover `'/grupos'` de `blockedBasicPaths` (mantendo o mesmo padrão de `/ministerios` e `/agenda` para liberar líderes `Role.BASIC` sem comprometer a autorização da API)
- [x] Criar `apps/web/src/lib/group-terminology.ts`:
  - [x] Mapear `GRUPOS_CRESCIMENTO`, `PEQUENOS_GRUPOS` e `CELULAS` nos 3 idiomas (`pt-BR`, `pt-PT`, `en-US`) retornando `plural`, `singular`, `createCta`, `manageTitle`, `viewTitle`, `exportTitle` e `myGroupsTitle` com concordância gramatical correta
- [x] Criar `apps/web/src/lib/group-terminology.spec.ts` cobrindo os 3 presets × 3 locales e fallback seguro
- [x] Atualizar `apps/web/src/lib/sidebar-navigation.ts`:
  - [x] Adicionar `'groups'` em `NavIconKey` e `NavLabelKey`, e incluir `'/grupos'` em `SIDEBAR_EXACT_ROOTS`
  - [x] Estender `BasicLeadershipFlags` com `basicHasGroupLeadership` (a partir de `user.membro.grupos` ativos com `LEADER`/`CO_LEADER`)
  - [x] Adicionar item `/grupos` em `managementItems` para `ADMIN`/`STAFF` (`Gerenciar`, `Visualização`, `Exportação`) e para `BASIC` com `basicHasGroupLeadership` (`Gerenciar`, `Visualização`), respeitando `lockedRoutes` (`ADMIN` no `GRATUITO` vê cadeado; `STAFF`/`BASIC` não veem quando bloqueado)
- [x] Atualizar `apps/web/src/lib/sidebar-navigation.spec.ts`:
  - [x] Substituir a asserção antiga que excluía `/grupos` por cobertura completa: `ADMIN` pago vs `GRATUITO` (`lockedByPlan`), `STAFF` pago vs `GRATUITO` (oculto), `BASIC` líder de grupo vs `BASIC` comum
- [x] Atualizar `apps/web/src/components/app/sidebar.tsx`:
  - [x] Adicionar ícone `groups` em `ICONS`, incluir `if (!planCaps.gruposCrescimento) lockedRoutes.add('/grupos')` e renderizar o rótulo dinâmico via `getGroupTerminology(user?.tenant?.groupTerminology, activeLocale)`
- [x] Atualizar `apps/web/src/components/app/header.tsx`:
  - [x] Substituir o título fixo `'/grupos': 'Grupos'` por resolução dinâmica baseada em `user?.tenant?.groupTerminology` para `/grupos`, `/grupos/visualizacao` e `/grupos/exportacao`
- [x] Atualizar `apps/web/messages/pt-BR.json`:
  - [x] Adicionar chaves de navegação, configuração de nomenclatura, módulo `groups.*` (KPIs, filtros, formulários, papéis, chamada mobile 30s, visitantes, alertas de 3+ faltas, status semanal, visualização, exportação e Painel Pessoal)
- [x] Atualizar `apps/web/messages/pt-PT.json`:
  - [x] Adicionar paridade integral de todas as novas chaves em português europeu
- [x] Atualizar `apps/web/messages/en-US.json`:
  - [x] Adicionar paridade integral de todas as novas chaves em inglês
- [x] Critério de validação da etapa: `npx tsx --test apps/web/src/lib/group-terminology.spec.ts apps/web/src/lib/sidebar-navigation.spec.ts` e validação de paridade dos 3 arquivos de tradução passando 100%.

### Etapa 5 - Frontend: Configuração de Nomenclatura, Gerenciamento `/grupos` e Chamada Mobile 30s
Status: planejado

- [x] Criar `apps/web/src/hooks/use-grupos.ts`:
  - [x] Implementar hooks e mutations para listagem filtrada, resumo de saúde, detalhes, CRUD de grupos, gestão de participantes, `membrosSemGrupo`, listagem/registro de encontros e `meusGrupos` (com tratamento explícito de `isPlanRestrictionError`)
- [x] Criar `apps/web/src/components/app/tenant-group-terminology-settings.tsx` e integrar em `apps/web/src/app/(dashboard)/configuracoes/page.tsx`:
  - [x] Permitir ao `ADMIN` alternar entre *Grupos de Crescimento*, *Pequenos Grupos* e *Células* (com preview imediato dos rótulos e atualização instantânea do `AuthUserContext` via `setShellUser` sem F5)
- [x] Criar `apps/web/src/components/app/grupo-form-modal.tsx`:
  - [x] Formulário ODS em `ModalShell` para criar/editar grupo (nome, perfil, modalidade, dia da semana, horário, bairro/cidade/UF, endereço interno ou link online e status)
- [x] Criar `apps/web/src/components/app/grupo-members-modal.tsx`:
  - [x] Gestão de participantes com `MembroSearchCombobox`, seleção de papel (`LEADER`, `CO_LEADER`, `MEMBER`), toggle `Anfitrião (isHost)`, saída preservando histórico e visão rápida de *"Membros sem grupo"*
- [x] Criar `apps/web/src/components/app/grupo-meeting-attendance-modal.tsx`:
  - [x] Fluxo mobile-first de 30 segundos: seletor de data (default hoje BRT), status (`REALIZADO`/`CANCELADO`), tema opcional, lista de chamada com botões grandes 1-toque (`Presente` / `Ausente` / `Justificado`), seção `+ Adicionar Visitante` (selecionar visitante existente, lançar avulso ou marcar *"Salvar como visitante da igreja"*), campo `anotacoesPastorais`, proteção contra double-submit e carregamento automático caso já exista encontro salvo na data selecionada
- [x] Substituir `apps/web/src/app/(dashboard)/grupos/page.tsx`:
  - [x] Remover `<ComingSoon />` legado e renderizar `<PlanUpgradeGate feature="gruposCrescimento" />` quando `!planCapabilities.gruposCrescimento` (para `ADMIN`) ou bloqueio limpo para perfis sem permissão
  - [x] Renderizar cabeçalho dinâmico (`PageHeader`), faixa de KPIs pastorais (grupos ativos, presença média da semana, visitantes da semana, relatórios pendentes, membros sem grupo e alertas de 3+ faltas)
  - [x] Renderizar painel acionável de **Alertas de 3+ Faltas Seguidas** com botão direto de WhatsApp (`https://wa.me/...`) para o membro ou líder
  - [x] Renderizar `FilterShell` autoaplicável (busca, perfil, dia da semana, bairro, líder, status do grupo e status de relatório semanal `ENTREGUE`/`AGUARDANDO_DIA`/`PENDENTE`)
  - [x] Renderizar listagem responsiva ODS com badges de status semanal, CTA de 1 clique **"Registrar Encontro"** e ações condicionais (`ADMIN`/`STAFF` gerenciam tudo; `BASIC` líder gerencia participantes e encontros apenas dos seus grupos)
- [x] Critério de validação da etapa: compilação limpa de `apps/web` (`tsc --noEmit`) e validação funcional do fluxo completo de criação de grupo, participantes (`isHost`), chamada mobile em 30s e alertas pastorais.

### Etapa 6 - Frontend: Sub-rotas ODS (`/grupos/visualizacao`, `/grupos/exportacao`), `Painel Pessoal` e Card no `/dashboard`
Status: planejado

- [x] Criar `apps/web/src/app/(dashboard)/grupos/visualizacao/page.tsx`:
  - [x] Consulta limpa e responsiva da rede de grupos no padrão ODS com filtros rápidos, respeitando privacidade de endereço/notas e `<PlanUpgradeGate />` no `GRATUITO`
- [x] Criar `apps/web/src/app/(dashboard)/grupos/exportacao/page.tsx`:
  - [x] Integrar com `ExportShell` e `useExport` (`CSV` e `Excel .xlsx` da `FT-024`), exportando dados estruturados do grupo (nome, perfil, modalidade, dia/horário, bairro/cidade, status, líderes, total de participantes, status semanal e média de presença — **nunca exportando `anotacoesPastorais`**)
- [x] Atualizar `apps/web/src/app/(dashboard)/personal-panel/page.tsx`:
  - [x] Exibir seção/card *"Meus Grupos"* (usando terminologia do tenant) somente quando `planCapabilities.gruposCrescimento === true` e o membro possuir vínculos ativos
  - [x] Para `MEMBER` comum: exibir dia/horário, modalidade, endereço/link, líderes e participantes (sem notas pastorais/faltas)
  - [x] Para `LEADER`/`CO_LEADER`: incluir botão de 1 toque **"Registrar Encontro"** abrindo direto a chamada mobile 30s do grupo
- [x] Atualizar `apps/web/src/hooks/use-dashboard.ts` e `apps/web/src/app/(dashboard)/dashboard/page.tsx`:
  - [x] Mapear `gruposAtivos` opcional no `useDashboard`
  - [x] Exibir 1 `StatCard` leve de Grupos Ativos (com rótulo dinâmico da terminologia e link para `/grupos/visualizacao`) **exclusivamente quando `user?.tenant?.planCapabilities?.gruposCrescimento === true`**
- [x] Critério de validação da etapa: `npm run build -w apps/web` passando sem erros e navegação verificada entre `/grupos`, `/grupos/visualizacao`, `/grupos/exportacao`, `/personal-panel` e `/dashboard`.

### Etapa 7 - Validação Integrada, Testes Automatizados, Documentação e Build Final
Status: planejado

- [x] Executar bateria completa de testes unitários da API (`npm test -w apps/api`)
- [x] Executar bateria de testes unitários do Web (`group-terminology.spec.ts`, `sidebar-navigation.spec.ts`, `plans-catalog.spec.ts`)
- [x] Validar paridade dos 3 arquivos de tradução (`pt-BR.json`, `pt-PT.json`, `en-US.json`)
- [x] Executar builds de produção da API (`npm run build -w apps/api`) e do Web (`npm run build -w apps/web`)
- [x] Validar matriz completa de cenários em desktop e mobile PWA:
  - [x] Plano `GRATUITO`: `ADMIN` vê cadeado na Sidebar e `<PlanUpgradeGate />` em `/grupos`, zero card/query de grupos no `/dashboard`, e chamadas diretas a `/api/grupos/*` retornam `403 PLAN_FEATURE_RESTRICTED`
  - [x] Plano `BASICO` / `PROFISSIONAL`: troca de terminologia em `/configuracoes` atualiza Sidebar/Header/CTAs imediatamente sem F5 nos 3 idiomas
  - [x] `BASIC` líder (`LEADER`/`CO_LEADER`): acessa `/grupos` sem ser bloqueado pelo middleware, lança chamada mobile em <30s, resiste a toque duplo na mesma data e recebe `403` ao tentar editar grupo de outro líder
  - [x] Visitante na chamada: avulso não suja `tb_member`; salvar como visitante cria `VISITANTE` ilimitado e deduplica por WhatsApp sem sobrescrever membro `ATIVO` existente
  - [x] `BASIC` participante comum: vê seu grupo em `/personal-panel` e **não recebe `anotacoesPastorais` nem faltas** na resposta JSON da API
  - [x] Saúde pastoral: grupo antes do dia habitual mostra `AGUARDANDO_DIA`, depois sem envio mostra `PENDENTE`, `EM_PAUSA`/`ENCERRADO` não alertam; 3 `AUSENTE` seguidos disparam alerta, enquanto `CANCELADO` e `JUSTIFICADO` não geram falso positivo
  - [x] Exclusão/inativação de `Membro`: encerra vínculo em `GrupoMembro` automaticamente preservando o histórico de encontros anteriores
  - [x] Exportação em `/grupos/exportacao` gera `CSV` e `.xlsx` válidos sem `anotacoesPastorais`
- [x] Atualizar status em `ai-context/backlog/pequenos-grupos-celulas.md` e `ai-context/backlog/README.md` para `Implementado`
- [x] Atualizar status em `ai-context/plans/pequenos-grupos-celulas-plan.md` e `ai-context/plans/README.md` para `Concluído`
- [x] Critério de validação da etapa: testes automatizados e builds de produção (`apps/api` e `apps/web`) 100% verdes, matriz de validação aprovada em desktop/mobile e documentação sincronizada.

---

## 5. Critérios de Aceite Gerais

- [x] A capability `gruposCrescimento` está ativa exclusivamente em `BASICO` e `PROFISSIONAL` (com enforcement no backend em todos os endpoints `/api/grupos/*`, `<PlanUpgradeGate />` para `ADMIN` no `GRATUITO` e ocultação total para `STAFF`/`BASIC` em caso de downgrade)
- [x] A terminologia configurável (`GRUPOS_CRESCIMENTO`, `PEQUENOS_GRUPOS`, `CELULAS`) reflete dinamicamente em Sidebar, Header, títulos e CTAs nos 3 locales (`pt-BR`, `pt-PT`, `en-US`) sem alterar rotas (`/grupos`) e sincroniza imediatamente no `AuthUserContext`
- [x] `Role.BASIC` líder (`LEADER`/`CO_LEADER`) consegue acessar `/grupos` sem bloqueio no middleware, gerenciar participantes (com `isHost` e múltiplos grupos por membro) e registrar encontros exclusivamente nos grupos que lidera
- [x] A chamada mobile em 30s é idempotente por `(grupoId, dataEncontro)`, suporta visitantes existentes, avulsos e salvos em `Membro` (`VISITANTE`) com deduplicação segura sem sobrescrever membros existentes
- [x] O cálculo de status semanal (`ENTREGUE`, `AGUARDANDO_DIA`, `PENDENTE`) e o alerta de 3+ ausências seguidas (`AUSENTE` em encontros `REALIZADO`, ignorando `CANCELADO` e `JUSTIFICADO`, via 1 query com Window Function) operam sem falsos alarmes e sem N+1
- [x] Privacidade e LGPD são respeitadas estritamente: `anotacoesPastorais` e histórico de faltas nunca vazam para `BASIC` participante comum nem para `/grupos/exportacao`, e endereço completo fica restrito a liderança e participantes ativos do grupo
- [x] Excluir ou inativar um `Membro` encerra automaticamente seus vínculos ativos em `GrupoMembro` preservando o histórico de presenças anteriores, e todas as FKs das novas tabelas possuem `onDelete: Cascade` para `Tenant`/`Grupo`
- [x] `plans-catalog.ts` remove `comingSoon` de Grupos/Células (mantendo Kids/Patrimônio em separado), o `/dashboard` exibe o card de Grupos apenas para planos pagos sem custo extra no `GRATUITO`, e todos os testes e builds passam sem erros
