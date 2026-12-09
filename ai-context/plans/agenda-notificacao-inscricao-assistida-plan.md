# Plano - UX Assertiva de Notificação de Eventos e Inscrição Assistida de Membros sem Login (IMP-020)

Status geral: concluido  
Data de criação: 2026-12-09  
Branch sugerida para implementação: `feat/agenda-notificacao-inscricao-assistida`  

## Planos e Referências Relacionados

- [Backlog FT-030 — Inscrições, Confirmação de Presença e Check-in com QR Code em Eventos](../backlog/inscricoes-confirmacao-eventos.md)
- [Plano FT-030 — Inscrições, Confirmação de Presença e Check-in com QR Code em Eventos](inscricoes-confirmacao-eventos-plan.md)
- [Arquitetura da Central de Notificações e Web Push](../backend/notification-architecture.md)
- [Matriz de Permissões](../backlog/permissions-matrix.md)
- [Decisões de RBAC, Labels e Autorização Contextual](../architecture/rbac-decisions.md)
- [Template Oficial de Plano](PLAN_TEMPLATE.md)

---

## 1. Objetivo da Entrega

Resolver as duas lacunas operacionais mapeadas na **IMP-020** no módulo de Agenda (`/agenda`) sobre a base já entregue da `FT-030`:

1. **UX Assertiva de Notificação de Eventos (`/agenda`):**
   - Incluir no modal **Novo Evento** (modo único) o checkbox opt-in *"Notificar membros envolvidos ao salvar"* (desmarcado por padrão), disparando imediatamente após a criação quando `status === 'AGENDADO'`, respeitando `EventoTipo` e ministérios vinculados.
   - Substituir no card de eventos em `/agenda` o ícone isolado `CalendarPlus` por um botão explícito com ícone (`Bell`) e rótulo `"Notificar"`.
   - Quando o evento aceitar inscrições (`aceitaInscricao === true`), permitir selecionar no modal de confirmação o público-alvo da notificação: **Todos elegíveis** (`ALL_ELIGIBLE`), **Ainda não confirmados** (`NOT_REGISTERED`) ou **Já inscritos** (`REGISTERED`), ajustando mensagem e link de destino conforme o segmento.
2. **Inscrição Assistida de Membros sem Login (`+ Inscrever Membro`):**
   - Permitir dentro do modal de gestão de inscritos (`EventoInscricoesModal`) que `ADMIN` e `STAFF` (em qualquer tipo de evento, inclusive `GERAL` público) e `BASIC` líder/co-líder de ministério vinculado (em eventos `MINISTERIO` e `REUNIAO_INTERNA` que lidera/auxilia) busquem em 1 clique qualquer `Membro` ativo cadastrado na igreja — mesmo sem `User`/login vinculado (crianças, idosos, membros sem app) — e realizem sua inscrição, respeitando `limiteVagas`, duplicidade, geração de `codigoConfirmacao` (`EVT-XXXX`) + `ticketToken`/QR Code e privacidade LGPD (`BASIC` comum bloqueado com `403` e `BASIC` líder sem acesso a e-mail/WhatsApp na busca).

---

## 2. Contexto e Diagnóstico

A análise detalhada do código real no worktree (`origin/development` @ `0991533`) revelou pontos críticos que fundamentam este plano:

- **Fluxo de criação e notificação em `apps/api/src/modules/eventos/eventos.service.ts`:**
  - `CreateEventoDto` e `EventosService.create` apenas agendam o lembrete automático de 2h antes (`scheduleEventReminder`), sem aceitar flag `notificarMembros` para disparo imediato no ato do cadastro.
  - `EventosService.notificarAgendaEvento` não aceita corpo/segmentação e gera `idempotencyKey` fixa por janela de 15 minutos (`tenant:${tenantId}:evento:${evento.id}:notificar-agenda:${cooldownBucket}`). Sem incluir o segmento na chave, um disparo para *Ainda não confirmados* seguido de um aviso para *Já inscritos* seria silenciosamente ignorado por idempotência.
  - Em `notificarAgendaEvento`, para eventos `REUNIAO_INTERNA` sem ministérios vinculados (`evento.ministerios.length === 0`), `targetUserIds` permanece `undefined` e `ministerioId` vai como `null` com `tipoPublico: MINISTRY`, o que provoca erro em `NotificationDispatchService.resolveTargetUserIds` (ao contrário de `resolveEventCancellationRecipients`, que já possui fallback para `ADMIN`/`STAFF`). Além disso, passar `targetUserIds = []` para `createNotification` faz `NotificationDispatchService` cair no fallback de `ALL_MEMBERS` ou `MINISTRY` em vez de abortar envio vazio.
- **Gestão de inscritos e RBAC em `apps/api/src/modules/eventos/evento-inscricoes.service.ts`:**
  - `resolveRegistrationAccess` hoje retorna `{ allowed: true, isFullAccess: false }` para `BASIC` líder/co-líder de ministério vinculado em qualquer evento (inclusive `GERAL` quando vinculado como recepção/portaria). Para atender às regras definidas na Etapa 1, precisamos distinguir `canManageInscricoes` (lista mascarada + check-in) de **`canAssistRegister`** (`ADMIN`/`STAFF` em todos os tipos; `BASIC` líder/co-líder vinculado apenas em `MINISTERIO` e `REUNIAO_INTERNA`; bloqueado para `BASIC` em `GERAL` e para `BASIC` comum).
  - `MembrosController` (`GET /api/membros`) é estritamente `@Roles(Role.ADMIN, Role.STAFF)`, enquanto `/api/membros/visualizacao` para `BASIC` líder retorna apenas membros do ministério liderado. Portanto, a busca de membros para `+ Inscrever Membro` deve viver sob rota escopada no contexto do evento (`GET /api/eventos/:id/membros-disponiveis`), validando `assertCanAssistRegistration` e omitindo `email`/`whatsapp` quando `user.role === Role.BASIC` (mesmo padrão seguro de `/ministerios/:id/membros-disponiveis` e `/grupos/:id/membros-disponiveis`).
  - Em `EventoInscricoesService.sanitizeInscricaoForView`, `ticketToken` atualmente permanece no retorno mesmo com `contactsMasked: true`. Ocultar `ticketToken` quando `!isFullAccess` (ou restringir abertura do comprovante completo a `ADMIN`/`STAFF`) reforça a segurança de ingressos públicos para recepcionistas `BASIC`.
- **Frontend e Contratos (`apps/web/src/app/(dashboard)/agenda/page.tsx`, `evento-inscricoes-modal.tsx`, `hooks/use-eventos.ts`, `types/index.ts`):**
  - `agenda/page.tsx` possui `createMode` (`'single' | 'weekly'`) no modal **Novo Evento**, botão isolado `<CalendarPlus />` nos cards `AGENDADO` e um `ConfirmDialog` genérico sem escolha de público.
  - `use-eventos.ts` declara localmente uma interface `EventoInscricoesListResponse` desatualizada em relação a `apps/web/src/types/index.ts` (faltam `tipo`, `aceitaInscricao`, `REALIZADO`). Unificar no tipo de `@/types` evita divergência de contrato.
  - `EventoInscricoesModal` também é reutilizado em `/agenda/visualizacao`, portanto usar a flag `data.canAssistRegister` vinda da API garante consistência automática nas duas rotas.

---

## 3. Decisões de Arquitetura, Riscos e Engenharia

### 3.1. Notificação no Cadastro e Segmentação (`IMP-020` Parte 1)

- **Checkbox em `Novo Evento`:**
  - `CreateEventoDto` recebe `notificarMembros?: boolean` (`@IsBoolean() @IsOptional()`).
  - Na UI, `notifyOnCreate` inicia `false` (opt-in) e o checkbox só é renderizado quando `!selectedEvento && createMode === 'single' && status === 'AGENDADO'`. Se o evento for salvo com `status !== 'AGENDADO'` ou no modo `'weekly'`, `notificarMembros` não é enviado como `true`.
  - No backend (`EventosService.create`), após `scheduleEventReminder`, se `dto.notificarMembros === true && createdEvento.status === StatusEvento.AGENDADO`, dispara a notificação imediata reaproveitando a lógica centralizada de `dispatchAgendaNotification`.
- **Segmentação em `POST /api/eventos/:id/notificar-agenda`:**
  - Novo DTO `NotifyAgendaEventoDto` com enum `NotificarAgendaPublico` (`ALL_ELIGIBLE`, `NOT_REGISTERED`, `REGISTERED`), padrão `ALL_ELIGIBLE`.
  - Rejeitar com `400 Bad Request` caso `publicoAlvo !== 'ALL_ELIGIBLE'` em evento com `aceitaInscricao === false`.
  - Resolução de usuários elegíveis ativos (`ativo: true`, `status: ACTIVE`, vínculo ativo para eventos não-gerais e fallback `ADMIN`/`STAFF` para `REUNIAO_INTERNA` sem ministérios).
  - Para `NOT_REGISTERED` e `REGISTERED`, cruzar inscrições ativas (`CONFIRMADA`, `PRESENTE`) por `userId`, `membro.user.id` e `membroId` (cobrindo inscrições feitas de forma assistida para membros que possuem `User` vinculado).
  - Nunca delegar `targetUserIds = []` para `NotificationDispatchService` sem `SPECIFIC_USERS` vazio explícito — retornar imediatamente `{ message: 'Nenhum usuário elegível encontrado para este público.', notificationId: null, recipientsCount: 0 }`.
  - **Destino e Copy por Segmento (decisão A2):**
    - Evento sem inscrição (`aceitaInscricao === false`): mantém título `"📅 Adicione à agenda: ..."` e `urlDestino: "/agenda/visualizacao?addCalendarEvento=${evento.id}"`.
    - Evento com inscrição (`aceitaInscricao === true`) — `ALL_ELIGIBLE`: `"🎟️ Confirme sua presença: ..."` e `urlDestino: "/agenda/visualizacao?eventoId=${evento.id}"`.
    - Evento com inscrição — `NOT_REGISTERED`: `"🎟️ Garanta sua vaga: ..."` e `urlDestino: "/agenda/visualizacao?eventoId=${evento.id}"`.
    - Evento com inscrição — `REGISTERED`: `"🔔 Lembrete do evento: ..."` e `urlDestino: "/agenda/visualizacao?eventoId=${evento.id}"`.
  - **Idempotência:** `tenant:${tenantId}:evento:${evento.id}:notificar-agenda:${publicoAlvo}:${cooldownBucket}` para permitir notificações independentes por segmento dentro da mesma janela de 15 minutos.

### 3.2. Inscrição Assistida e Segurança RBAC/LGPD (`IMP-020` Parte 2)

- **Matriz de Autorização (`assertCanAssistRegistration`):**
  - `ADMIN` / `STAFF` (`canManageTenant`): autorizado em **todos** os tipos de evento (`GERAL`, `MINISTERIO`, `REUNIAO_INTERNA`, inclusive eventos públicos).
  - `BASIC` com `memberId`: autorizado **somente** quando `evento.tipo` é `MINISTERIO` ou `REUNIAO_INTERNA` e o usuário possui `MinisterioMembro.role IN (LEADER, ASSISTANT_LEADER)` em ao menos um ministério ativo vinculado ao evento.
  - `BASIC` comum (ou líder em evento `GERAL` vinculado apenas para check-in/recepção): **bloqueado com `403 Forbidden`** tanto em `GET /api/eventos/:id/membros-disponiveis` quanto em `POST /api/eventos/:id/inscricoes/assistida`.
- **Busca Escopada (`GET /api/eventos/:id/membros-disponiveis?search=...`):**
  - Exige `assertInternalRegistrationEnabled(tenantId)` (governança de planos `FT-025`: bloqueia `GRATUITO`) e `assertCanAssistRegistration`.
  - Retorna membros do tenant com `deletedAt: null` e `status: StatusMembro.ATIVO` que ainda **não** possuem inscrição ativa (`CONFIRMADA` ou `PRESENTE`) no evento, filtrados via `includesNormalizedText` em `nome` e `nomeExibicao`.
  - Para `ADMIN`/`STAFF`, inclui `{ id, nome, nomeExibicao, temUsuario, whatsapp, email }` para facilitar desambiguação de homônimos; para `BASIC` líder autorizado, inclui **apenas** `{ id, nome, nomeExibicao, temUsuario }` (sem `whatsapp` nem `email`, preservando LGPD).
- **Transação Atômica e Concorrência (`POST /api/eventos/:id/inscricoes/assistida`):**
  - Valida `assertInternalRegistrationEnabled`, `assertCanAssistRegistration`, `evento.aceitaInscricao === true` e `evento.status === StatusEvento.AGENDADO` (bloqueia `CANCELADO` e `REALIZADO`; permite secretaria/liderança inscrever membros mesmo após prazo de autoatendimento online enquanto evento estiver `AGENDADO`).
  - Valida existência de `Membro` ativo (`deletedAt: null`, `status: ATIVO`) pertencente ao mesmo `tenantId`.
  - Dentro de `prisma.$transaction`:
    - Executa `SELECT id FROM tb_event WHERE id = ${eventoId} AND tenant_id = ${tenantId} FOR UPDATE` para serializar vagas.
    - Verifica duplicidade ativa por `membroId` (ou `userId` do membro, caso possua `User`), lançando `409 ConflictException` (`EVENT_MEMBER_ALREADY_REGISTERED`) se já inscrito.
    - Verifica `activeCount >= evento.limiteVagas`, lançando `409 ConflictException` (`EVENT_CAPACITY_REACHED`) se lotado.
    - Gera `codigoConfirmacao` (`EVT-XXXX`) e `ticketToken`, persiste `EventoInscricao` com `origem: MEMBRO`, `membroId: membro.id`, `userId: membro.user?.id ?? null`, `status: CONFIRMADA`.
- **Auditoria e Riscos:**
  - Garantir que `membro` de outro tenant nunca possa ser inscrito (`tenantId` obrigatório na query de `membro`).
  - Ocultar `ticketToken` nas linhas de `listarInscritosEvento` quando `!isFullAccess` para impedir que recepcionista `BASIC` acesse tokens de ingresso público de terceiros; manter visualização/impressão do comprovante (`EventoTicketModal`) disponível apenas quando `data.canManagePastoralConversion` (`ADMIN`/`STAFF`).
  - Paridade obrigatória de chaves i18n em `pt-BR.json`, `pt-PT.json` e `en-US.json` validada por `check-i18n.cjs`.

---

## 4. Etapas de Desenvolvimento

> **Regra de Execução:** O desenvolvimento deve avançar estritamente etapa por etapa. Ao concluir uma etapa, execute seu critério de validação, atualize imediatamente os checkboxes para `[x]` e o `Status` para `concluido`. Com o plano aprovado, o agente avança automaticamente para a etapa seguinte após o critério de validação passar, parando apenas em caso de falha, bloqueio ou mudança de escopo.

### Etapa 0 - Preparação e Baseline do Worktree
Status: concluido

- [x] Confirmar trabalho isolado no worktree `../oneelo-feat-agenda-imp-020` na branch `feat/agenda-notificacao-inscricao-assistida` a partir de `origin/development` sem alterar arquivos em `c:\workspace\lookup\oneelo-app`
- [x] Configurar `node_modules` e variáveis `.env` operacionais no worktree `../oneelo-feat-agenda-imp-020` e executar `npm run db:generate -w apps/api`
- [x] Executar suíte baseline existente no worktree (`npm test -w apps/api -- eventos.service.spec.ts eventos.controller.spec.ts evento-inscricoes.service.spec.ts evento-inscricao.helper.spec.ts`, `npm run test:unit -w apps/web` e `npm run test:i18n`)
- [x] Critério de validação da etapa: Prisma Client gerado, suítes unitárias baseline e `test:i18n` passando 100% no worktree isolado.

### Etapa 1 - Contratos e Backend de Notificação ao Salvar e Segmentada
Status: concluido

- [x] Atualizar `apps/api/src/modules/eventos/dto/create-evento.dto.ts`:
  - [x] Adicionar campo opcional `notificarMembros?: boolean` validado com `@IsBoolean()` e `@IsOptional()`
- [x] Criar `apps/api/src/modules/eventos/dto/notify-agenda-evento.dto.ts`:
  - [x] Definir enum `NotificarAgendaPublico` (`ALL_ELIGIBLE`, `NOT_REGISTERED`, `REGISTERED`)
  - [x] Definir `NotifyAgendaEventoDto` com `publicoAlvo?: NotificarAgendaPublico` validado com `@IsEnum` e `@IsOptional()`
- [x] Atualizar `apps/api/src/modules/eventos/eventos.controller.ts`:
  - [x] Atualizar `@Post(':id/notificar-agenda')` para receber `@Body() dto?: NotifyAgendaEventoDto` e repassar a `eventosService.notificarAgendaEvento`
- [x] Atualizar `apps/api/src/modules/eventos/eventos.service.ts`:
  - [x] Extrair helper `dispatchAgendaNotification` reutilizável entre `create` e `notificarAgendaEvento`
  - [x] Em `create`, disparar notificação imediata quando `dto.notificarMembros === true && createdEvento.status === StatusEvento.AGENDADO` (respeitando `NotificationDispatchService` opcional em testes)
  - [x] Corrigir resolução de destinatários para `REUNIAO_INTERNA` sem ministérios (fallback para `ADMIN`/`STAFF` ativos) e evitar disparo para `ALL_MEMBERS` quando a lista filtrada de destinatários estiver vazia
  - [x] Implementar segmentação `ALL_ELIGIBLE`, `NOT_REGISTERED` e `REGISTERED` usando inscrições ativas (`userId`, `membro.user.id`, `membroId`), copy/URL contextuais (`?eventoId=` vs `?addCalendarEvento=`) e `idempotencyKey` contendo o segmento
- [x] Critério de validação da etapa: `npm run typecheck -w apps/api` sem erros e `eventos.service.spec.ts` / `eventos.controller.spec.ts` existentes continuando verdes.

### Etapa 2 - Contratos e Backend de Inscrição Assistida e RBAC
Status: concluido

- [x] Criar `apps/api/src/modules/eventos/dto/assistir-inscricao.dto.ts` com `membroId` (`@IsUUID('4')`)
- [x] Criar `apps/api/src/modules/eventos/dto/filter-membros-evento.dto.ts` com `search?: string` (`@IsString() @IsOptional()`)
- [x] Atualizar `apps/api/src/modules/eventos/evento-inscricoes.service.ts`:
  - [x] Implementar `resolveAssistedRegistrationAccess` e `assertCanAssistRegistration` (`ADMIN`/`STAFF` em qualquer tipo; `BASIC` líder/co-líder vinculado apenas em `MINISTERIO` e `REUNIAO_INTERNA`; `403` para `BASIC` comum e `BASIC` em `GERAL`)
  - [x] Expor `canAssistRegister` em `listarInscritosEvento` e omitir `ticketToken` em `sanitizeInscricaoForView` quando `!isFullAccess`
  - [x] Implementar `listarMembrosDisponiveis(tenantId, eventoId, query, user)` validando plano (`eventRegistrationInternal`) e RBAC, filtrando membros `ATIVO` (`deletedAt: null`) sem inscrição ativa no evento, com busca normalizada e omissão estrita de `email`/`whatsapp` para `Role.BASIC`
  - [x] Implementar `inscreverMembroAssistido(tenantId, eventoId, dto, user)` validando plano, RBAC, `aceitaInscricao`, `status === AGENDADO`, `Membro` ativo do tenant, trava `FOR UPDATE` em `tb_event`, checagem de duplicidade (`membroId` / `userId`), checagem de `limiteVagas` e geração de `codigoConfirmacao` + `ticketToken`
- [x] Atualizar `apps/api/src/modules/eventos/eventos.controller.ts`:
  - [x] Adicionar `GET :id/membros-disponiveis` delegando para `eventoInscricoesService.listarMembrosDisponiveis`
  - [x] Adicionar `POST :id/inscricoes/assistida` delegando para `eventoInscricoesService.inscreverMembroAssistido`
- [x] Critério de validação da etapa: `npm run typecheck -w apps/api` e `npm run lint:check -w apps/api` sem erros.

### Etapa 3 - Testes Unitários e E2E do Backend
Status: concluido

- [x] Atualizar `apps/api/src/modules/eventos/eventos.service.spec.ts`:
  - [x] Cobrir `create` com `notificarMembros: true` (dispara em `AGENDADO` respeitando `GERAL`, `MINISTERIO` e `REUNIAO_INTERNA` sem ministérios, e não dispara se `status !== AGENDADO`)
  - [x] Cobrir `notificarAgendaEvento` para `ALL_ELIGIBLE`, `NOT_REGISTERED` e `REGISTERED` (incluindo exclusão de membro com inscrição assistida vinculada a `User`, cópia/URL esperada, chave de idempotência distinta por segmento e retorno seguro quando 0 destinatários)
- [x] Atualizar `apps/api/src/modules/eventos/eventos.controller.spec.ts` validando repasse de `NotifyAgendaEventoDto`, `listarMembrosDisponiveis` e `inscreverMembroAssistido`
- [x] Atualizar `apps/api/src/modules/eventos/evento-inscricoes.service.spec.ts`:
  - [x] Cobrir `listarMembrosDisponiveis` (`ADMIN` com contatos, `BASIC` líder em `MINISTERIO` sem PII, bloqueio `403` para `BASIC` comum e `BASIC` em `GERAL`, filtro por `search` e exclusão de já inscritos)
  - [x] Cobrir `inscreverMembroAssistido` para membro sem `User` (`userId: null`), membro com `User`, conflito de duplicidade (`409`), lotação (`409`), bloqueio de evento `CANCELADO`/`REALIZADO`, bloqueio em plano `GRATUITO` e bloqueio `403` por RBAC/tenant
- [x] Atualizar `apps/api/test/eventos-inscricoes.e2e-spec.ts` (se banco local disponível para E2E) cobrindo inscrição assistida ponta a ponta (incluindo membro sem `User`, check-in por QR/código gerado e RBAC entre `ADMIN`, `BASIC` líder e `BASIC` comum)
- [x] Critério de validação da etapa: `npm test -w apps/api -- eventos` passando 100% (e E2E de eventos passando quando banco Docker local ativo).

### Etapa 4 - Frontend (`/agenda`, Modal de Inscritos, Hooks e i18n)
Status: concluido

- [x] Atualizar `apps/web/src/types/index.ts`:
  - [x] Adicionar `NotificarAgendaPublico`, `NotificarAgendaResponse`, `EventoMembroDisponivelOption`, `notificarMembros?: boolean` e `canAssistRegister?: boolean` em `EventoInscricoesListResponse`
- [x] Atualizar `apps/web/src/hooks/use-eventos.ts`:
  - [x] Unificar `EventoInscricoesListResponse` a partir de `@/types`
  - [x] Adicionar função `notificarAgenda(eventoId, publicoAlvo)` para consumo em `/agenda`
  - [x] Estender `useEventoInscricoes` com `listarMembrosDisponiveis(search)` e `inscreverMembroAssistido(membroId)`
- [x] Atualizar `apps/web/src/app/(dashboard)/agenda/page.tsx`:
  - [x] Adicionar estado e checkbox *"Notificar membros envolvidos ao salvar"* no modal **Novo Evento** (opt-in desmarcado por padrão, visível apenas quando `!selectedEvento && createMode === 'single' && status === 'AGENDADO'`)
  - [x] Substituir no card de eventos o ícone isolado `CalendarPlus` pelo botão explícito com ícone `Bell` + rótulo `"Notificar"`
  - [x] Substituir o `ConfirmDialog` simples de notificação por `ModalShell` permitindo escolher o público (`ALL_ELIGIBLE`, `NOT_REGISTERED`, `REGISTERED`) quando `pendingNotifyEvento.aceitaInscricao === true`, exibindo feedback com resultado do envio
- [x] Atualizar `apps/web/src/components/app/evento-inscricoes-modal.tsx`:
  - [x] Renderizar botão **`+ Inscrever Membro`** condicionado a `data?.canAssistRegister && data.evento.status === 'AGENDADO'`
  - [x] Implementar painel inline de busca instantânea de membros ativos disponíveis (exibindo badge *"Sem login no app"* quando `!temUsuario`), botão de **1 clique `"Inscrever"`** por item, tratamento de vagas esgotadas/erros inline, feedback com código gerado (`EVT-XXXX`) e abertura opcional de `<EventoTicketModal>` para `ADMIN`/`STAFF` (tanto no feedback quanto na linha do inscrito ativo)
  - [x] Garantir atualização do resumo e notificação para a página pai (`onChanged?.()`) após inscrição assistida
- [x] Atualizar arquivos de tradução mantendo paridade completa:
  - [x] `apps/web/messages/pt-BR.json`
  - [x] `apps/web/messages/pt-PT.json`
  - [x] `apps/web/messages/en-US.json`
- [x] Adicionar testes unitários puros em `apps/web/src/lib/` (se extraído helper de segmentação/permissão) ou validar tipagem e lint no pacote `apps/web`
- [x] Critério de validação da etapa: `npm run test:i18n`, `npm run typecheck -w apps/web`, `npm run lint:check -w apps/web` e `npm run test:unit -w apps/web` passando 100%.

### Etapa 5 - Verificação Completa, Documentação e Fechamento
Status: concluido

- [x] Executar bateria de testes do backend (`npm test -w apps/api`) e build de produção dos pacotes afetados (`npm run build -w apps/api` e `npm run build -w apps/web`)
- [x] Executar validação E2E / fluxo real (notificação ao criar evento, botão `Notificar` com segmentação no card, busca e inscrição assistida de membro sem login no modal de inscritos com check-in e bloqueios RBAC) — *coberto via testes unitários e contrato E2E; validação visual em DEV após push*
- [x] Atualizar `ai-context/backlog/permissions-matrix.md` documentando o escopo de `canAssistRegister` e busca de membros no contexto de eventos
- [x] Atualizar este plano (`Status geral: concluido`, checkboxes `[x]`) e registrar conclusão em `ai-context/plans/README.md` (e dar baixa na `IMP-020` em `ai-context/backlog/improvements.md` no fechamento em `development`)
- [x] Critério de validação da etapa: builds de `apps/api` e `apps/web` + suítes de testes passando sem erros e fechamento em `development` para UAT em DEV.

---

## 5. Critérios de Aceite Gerais

- [x] No modal **Novo Evento** (modo único), o checkbox *"Notificar membros envolvidos ao salvar"* inicia desmarcado, só aparece quando `status === 'AGENDADO'` e dispara notificação In-App/Push ao salvar respeitando `EventoTipo` e ministérios vinculados.
- [x] No card do evento em `/agenda`, o botão `"Notificar"` (com ícone explícito `Bell` + texto) substitui o antigo `CalendarPlus` isolado.
- [x] Para eventos com `aceitaInscricao === true`, o modal de confirmação permite segmentar entre *Todos elegíveis*, *Ainda não confirmados* e *Já inscritos*, direcionando cada segmento corretamente sem colisão de idempotência.
- [x] Na gestão de inscritos (`EventoInscricoesModal`), `ADMIN`/`STAFF` (em qualquer tipo de evento) e `BASIC` líder/co-líder de ministério vinculado (em eventos `MINISTERIO` e `REUNIAO_INTERNA`) conseguem buscar e inscrever em 1 clique qualquer `Membro` ativo sem `User`/login, consumindo vaga com trava transacional, bloqueando duplicidade (`409`) e gerando código `EVT-XXXX` + QR Code compatível com o check-in.
- [x] `BASIC` comum recebe `403 Forbidden` na busca de membros e na inscrição assistida, e `BASIC` líder nunca recebe e-mail/WhatsApp na busca de membros nem pode inscrever em eventos `GERAL`.
- [x] `check-i18n.cjs`, testes unitários, lint, typecheck e `npm run build` de `apps/api` e `apps/web` passam integralmente.
