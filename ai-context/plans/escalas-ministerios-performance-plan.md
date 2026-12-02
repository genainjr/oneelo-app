# Plano - Otimização de Performance no Gerenciamento de Escalas e Ministérios (IMP-013)

Status geral: concluido  
Data de criação: 2026-12-01  
Branch sugerida para implementação: feature/escalas-ministerios-performance  

## Planos e Referências Relacionados

- [Template Oficial de Planos](PLAN_TEMPLATE.md)
- [Backlog IMP-013 — Otimização de Performance em Escalas e Ministérios](../backlog/otimizacao-performance-escalas-ministerios.md)
- [Plano de Performance da Exportação de Escalas](escala-export-performance-plan.md)
- [Regras de Navegação e Frontend](../frontend/navigation-rules.md)
- [Padrões de Desenvolvimento Backend](../backend/services.md)

---

## 1. Objetivo da Entrega

Reduzir significativamente a latência percebida nas telas de **Gerenciamento de Escalas** (abertura do detalhe e inserção/remoção de voluntários nas células) e **Gerenciamento de Ministérios** (edição de funções/opções, adição/remoção de membros e configuração de funções por membro), eliminando refetches em cascata no frontend, corrigindo o re-disparo indevido do `useEffect` do modal de Ministérios e reduzindo round-trips sequenciais no banco de dados (Supabase `us-east-2` via API no Render Free).

---

## 2. Contexto e Diagnóstico

Como a API roda em container gratuito (~0,1 vCPU, 512 MB RAM), o banco PostgreSQL fica em região remota (Supabase `us-east-2`) e cada requisição autenticada executa consulta de validação ativa no `JwtAuthGuard` (que **não** será relaxada por segurança), cada round-trip sequencial ao banco e cada requisição HTTP redundante soma latência significativa na interface.

### Gargalos Identificados em Escalas
1. **Waterfall de 3 degraus ao abrir o detalhe (`apps/web/src/app/(dashboard)/escalas/page.tsx` e `escala-grid.tsx`):** `fetchDetail` aguarda `GET /api/escalas/:id`, depois dispara `GET /api/ministerios/:ministerioId`, e só após montar `<EscalaGrid>` o `useEffect` dispara `GET /api/escalas/eventos-elegiveis` — mesmo `escala.ministerioId`, `mes` e `ano` já estando disponíveis no objeto `escala`.
2. **Recomputação por célula e ações redundantes (`escala-grid.tsx` e `escalas/page.tsx`):**
   - `CellMemberSelect` recalcula `.filter(...).sort(...)` sobre `ministryMembers` em cada render de cada célula (ex.: 12 dias × 8 funções = 96 ordenações por clique);
   - O botão `X` de remover voluntário (linha 606) não possui trava contra clique duplo;
   - `handleUpdateStatus` (linha 257) dispara `refetch()` completo mesmo após `updateEscala` já atualizar a lista local.
3. **Round-trips sequenciais em `addMembro` (`apps/api/src/modules/escalas/escalas.service.ts`):** após ler `escalaDia` (obrigatório para validar `tenantId` e descobrir `escala.ministerioId`), o método ainda executa sequencialmente `checkMinistryAccess` (para `BASIC`), depois `Promise.all([funcao, vinculoMinisterial])`, depois `itensExistentesNoDia`, e (se houver conflito) `segmentos + regrasMatriz`.

### Gargalos Identificados em Ministérios
1. **Bug de re-disparo em cascata no `useEffect` do modal (`apps/web/src/app/(dashboard)/ministerios/page.tsx:175-197`):**
   - O `useEffect` que carrega o modal depende de `[isModalOpen, selectedMinisterio, currentUser]`. Toda ação que chama `void refreshUser()` altera a referência de `currentUser`, re-disparando `loadOptions()` + `fetchDetails()` (+4 GETs extras) com o modal aberto e resetando `modalTab` para `'info'`.
2. **Refetches redundantes no frontend (`use-ministerios.ts` e `ministerios/page.tsx`):**
   - `useMinisterios` refaz `GET /api/ministerios` completo em `addMembro`, `removeMembro` e `updateMembroRole`;
   - `handleSaveFuncoes` (linha 248) chama `await fetchDetails(selectedMinisterio.id)` (3 GETs) imediatamente antes de fechar o modal (`setIsModalOpen(false)`);
   - `confirmDeleteFuncao` (linha 279) descarta o `Ministerio` atualizado já retornado por `updateMinisterio` e refaz `fetchDetails`;
   - `handleAddMembro` refaz `loadOptions` (`/api/membros?status=ATIVO` para `ADMIN`/`STAFF` ou `/api/ministerios/:id/membros-disponiveis` para `BASIC`) mesmo com os membros já em memória;
   - `fetchDetails` sempre recarrega `/api/escalas/configuracao/segmentos` (dado estático na sessão) e `/api/escalas/configuracao/funcoes` mesmo em alterações de membros que não tocam em funções.
3. **Consultas pesadas e escritas sequenciais no backend (`apps/api/src/modules/ministerios/ministerios.service.ts`):**
   - `update` (linha 305) e `remove` (linha 361) chamam `this.findOne` completo no início apenas para validar existência / `ativo` / `usaEscalas`;
   - `update` executa um loop `for ... await prisma.ministerioFuncao.upsert(...)` um por função; além disso, o `deleteMany` de funções removidas (linhas 336–345) ignora erros de FK via `try/catch` (não pode ficar na mesma `$transaction` dos upserts, sob pena de erro `25P02` abortar todo o salvamento);
   - `updateMembroRole` executa **2 `ministerioMembro.update` separados** (linhas 493 e 504) quando `role` e `podeSerEscalado` são enviados juntos, e tanto `addMembro` quanto `updateMembroRole` chamam `validateFuncoesDisponiveis` duas vezes;
   - `removeMembro` executa 3 consultas independentes sequencialmente.

---

## 3. Decisões de Arquitetura, Riscos e Engenharia

### Decisões Técnicas
1. **Diff em memória no `MinisteriosService.update` (sem pressão no pool nem risco de abort de FK):**
   - Substituir o `findOne` inicial por consulta enxuta selecionando apenas `id`, `ativo`, `usaEscalas` e `funcoes: { select: { id: true, nome: true, ordem: true } }`.
   - Calcular o diff das funções em TypeScript:
     - Se houver funções removidas: executar `deleteMany` **fora** da transação (preservando o `try/catch` de FK para funções já referenciadas em escalas);
     - Para funções novas: executar **1 único `createMany`**;
     - Para funções existentes cuja `ordem` mudou: executar 1 único `prisma.$transaction([...updates])` (evitando rajadas no pool do Supabase/PgBouncer);
     - Se nenhum campo escalar de `ministerioData` mudou (ex.: salvamento apenas da aba Funções), pular o `prisma.ministerio.update` redundante.
    - Deduplicar nomes de `funcoes` antes do diff e usar `skipDuplicates: true` no `createMany`; no frontend (`confirmDeleteFuncao`), usar `setDetailedInfo(updated)` com o retorno do servidor (sem `setFuncoes` otimista cego) caso uma função com FK em escala seja preservada.
2. **Fusão e paralelismo seguro em `MinisteriosService` (`addMembro`, `removeMembro`, `updateMembroRole`, `remove`):**
   - Fundir `role` e `podeSerEscalado` em **1 único `ministerioMembro.update`** dentro de `updateMembroRole`.
   - Eliminar a chamada duplicada de `validateFuncoesDisponiveis` (passando `skipValidation` ou validando somente antes da escrita) e agrupar `deleteMany` + `createMany` em `syncFuncoesDisponiveis`.
   - Paralelizar validações independentes em `addMembro`, `removeMembro` e `updateMembroRole` com `Promise.all` limitado (2 a 4 queries), preservando a precedência `404 NotFoundException` antes de `403 ForbiddenException` via checagem booleana de acesso ministerial.
3. **Corte do bug de `useEffect` e atualização granular em Ministérios (Frontend):**
   - Estabilizar o efeito de abertura do modal usando `isModalOpen`, `selectedMinisterio?.id` e `currentUser?.role` (nunca o objeto inteiro `currentUser`), eliminando re-disparos e resets de aba ao chamar `refreshUser()`.
   - Expor `syncMinisterio(updated)` em `useMinisterios` e tornar o refetch completo opcional em `addMembro`/`removeMembro`/`updateMembroRole` (atualizando o card e `detailedInfo` com 1 único `GET /api/ministerios/:id` quando necessário, ou 0 GETs em `handleSaveFuncoes` / `handleSaveFuncoesMembro` atualizando estado local diretamente).
   - Chamar `refreshUser()` apenas quando a mutação puder alterar liderança/escopo do próprio usuário logado (ex.: `membroId === currentUser?.membro?.id`, criação/arquivamento de ministério ou alteração de `usaEscalas` em ministério liderado pelo próprio usuário).
4. **Estrutura exata de 2 rodadas em `EscalasService.addMembro`:**
   - **Rodada 1:** `escalaDia.findUnique` (garante existência e isolamento `escala.tenantId === tenantId`).
   - **Rodada 2 (1 único `Promise.all`):** `ministerioFuncao.findFirst` + `ministerioMembro.findUnique` (alvo) + `checkMinistryAccess` (quando `user.role === Role.BASIC`) + `itensExistentesNoDia` (`escalaItem.findMany` para detecção de conflitos), validando `ForbiddenException` de `BASIC` **antes** de `assertEscalaAbertaParaEdicao(escala.status)` (`400`) para preservar 100% da precedência de erros.
   - **Rodada 3 (somente se `itensExistentesNoDia.length > 0`):** `Promise.all([segmentosDoTenant, regrasMatriz])`, preservando integralmente o `validarConflitosEscala` e os códigos `409`.
5. **Feedback ágil por célula no `EscalaGrid` sem chip fantasma:**
   - Pré-calcular `eligibleMembersByFuncao` (`Map<string, MinisterioMembro[]>`) via `useMemo` uma única vez no nível do `EscalaGrid` (ordenado em `pt-BR`), reduzindo o custo por célula para filtragem simples contra `Set(cellAssigned)`.
   - Manter feedback discreto de salvamento apenas no `<select>` da célula em operação (**sem inserir chip otimista falso**), mantendo todo o restante da tabela desbloqueado e eliminando qualquer risco de chip fantasma quando o backend devolver `409` com `requerConfirmacao: true`.
   - Adicionar `removingItemIds` (`Set<string>`) no `EscalaGrid` protegendo ambos os botões `X` de remoção (visão mobile e tabela desktop).
   - Paralelizar `GET /api/escalas/:id`, `GET /api/ministerios/:ministerioId` e `getEventosElegiveis` (somente quando `canManage && escala.status !== 'ENCERRADA'`) no `fetchDetail` de `escalas/page.tsx`, evitando refetch duplicado na montagem inicial do `EscalaGrid`.
6. **Segurança e multitenancy intactos:** Nenhuma alteração em `JwtAuthGuard`, `tenantId`, RBAC ou contratos de resposta HTTP.

### Matriz de Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| **Erro de FK em `deleteMany` de funções abortar transação (`25P02`)** | Alto (Regressão) | Executar `deleteMany` **fora** do `$transaction` (somente quando houver nomes removidos), mantendo o `try/catch` atual antes do `createMany` / `update` de ordens. |
| **Estado local dessincronizado após mutação em Ministérios** | Médio (UX) | Atualizar `detailedInfo` e o item da lista via `syncMinisterio(updated)` a partir do retorno da API ou de 1 único `GET /api/ministerios/:id`, mantendo `refetch()` disponível. |
| **Lista de `membros-disponiveis` desatualizada para líder `BASIC`** | Médio (UX) | Remover localmente o membro adicionado de `allMembros` após `handleAddMembro` e atualizar `allMembros` ao remover membro quando `canManage === false`. |
| **Saturação de pool no Supabase/PgBouncer** | Baixo/Médio | Usar `createMany` + diff mínimo em `update` e limitar `Promise.all` a no máximo 3–4 consultas independentes por requisição. |

---

## 4. Etapas de Desenvolvimento

> **Regra de Execução:** O desenvolvimento deve avançar estritamente etapa por etapa. Ao concluir uma tarefa ou etapa, atualize imediatamente seu checkbox para `[x]`, apresente o resumo das validações e **aguarde a autorização explícita do usuário antes de iniciar a etapa seguinte**.

### Etapa 0 - Preparação, Branch e Baseline de Latência e Requisições
Status: concluido

- [x] Confirmar working tree limpo e sincronizado com `development`
- [x] Criar branch dedicada `feature/escalas-ministerios-performance` a partir de `development`
- [x] Validar baseline de compilação e testes (`npm.cmd test -w apps/api -- ministerios escalas` e `npx -w apps/web tsc --noEmit`)
- [x] Medir e registrar (via DevTools Network e/ou logs locais) a quantidade de requisições e o tempo total de:
  - [x] Abrir o detalhe de uma escala em `/escalas`
  - [x] Inserir e remover um membro em uma célula do `EscalaGrid`
  - [x] Abrir o modal de edição de um ministério em `/ministerios`
  - [x] Adicionar um membro e salvar funções de um membro em `/ministerios`
  - [x] Adicionar/remover uma função (opção) em `/ministerios`
- [x] Critério de validação da etapa: Branch criada a partir de `development`, baseline de testes verde e tabela de baseline registrada com tempos e contagem de requisições por fluxo antes de alterar código.

### Etapa 1 - Otimização do Backend de Ministérios
Status: concluido

- [x] Otimizar `update` e `remove` em `apps/api/src/modules/ministerios/ministerios.service.ts`:
  - [x] Substituir `this.findOne` inicial em `update` por consulta enxuta (`select: { id, ativo, usaEscalas, funcoes: { select: { id, nome, ordem } } }`) e em `remove` por `findFirst({ select: { id: true } })`
  - [x] Pular `prisma.ministerio.update` quando `ministerioData` estiver vazio (ex.: edição apenas da lista de `funcoes`)
  - [x] Substituir o loop `for ... await prisma.ministerioFuncao.upsert(...)` por diff em memória: `deleteMany` fora da transação (preservando `try/catch` de FK e rodando apenas se houver removidas), `createMany` único para funções novas e `$transaction` apenas para funções existentes cuja `ordem` mudou
- [x] Otimizar `addMembro`, `removeMembro` e `updateMembroRole` em `apps/api/src/modules/ministerios/ministerios.service.ts`:
  - [x] Paralelizar consultas independentes em `addMembro` (`ministerio`, `assertCanManageMinistry`, `membro`, `validateFuncoesDisponiveis`) com `Promise.all`
  - [x] Paralelizar consultas independentes em `removeMembro` (`ministerio`, `assertCanManageMinistry`, `targetMember` quando `!canManageTenant`) com `Promise.all`
  - [x] Paralelizar consultas independentes em `updateMembroRole` (`ministerio`, `assertCanManageMinistry`, `membership`, `validateFuncoesDisponiveis`) e fundir `role` + `podeSerEscalado` em **1 único `prisma.ministerioMembro.update`**
  - [x] Eliminar a chamada duplicada de `validateFuncoesDisponiveis` dentro de `syncFuncoesDisponiveis` e agrupar `deleteMany` + `createMany` de forma eficiente
- [x] Atualizar e expandir `apps/api/src/modules/ministerios/ministerios.service.spec.ts`:
  - [x] Cobrir `update` com diff de funções (novas via `createMany`, reordenação, remoção com FK protegida sem abortar demais funções)
  - [x] Cobrir `addMembro`, `removeMembro` e `updateMembroRole` (validando única chamada a `validateFuncoesDisponiveis`, único `update` para `role + podeSerEscalado` e preservação de RBAC)
- [x] Critério de validação da etapa: `npm.cmd test -w apps/api -- ministerios` e `npm.cmd run build -w apps/api` passando com código 0.

### Etapa 2 - Corte de Refetches em Cascata e Correção do Modal no Frontend de Ministérios
Status: concluido

- [x] Refatorar `apps/web/src/hooks/use-ministerios.ts`:
  - [x] Adicionar helper `syncMinisterio(updated: Ministerio)` para atualizar um único ministério na lista local sem refazer `GET /api/ministerios`
  - [x] Permitir controle opcional de refetch (`{ refetch?: boolean }`) em `addMembro`, `removeMembro` e `updateMembroRole` para evitar `GET /api/ministerios` completo durante operações dentro do modal
- [x] Refatorar `apps/web/src/app/(dashboard)/ministerios/page.tsx`:
  - [x] Corrigir o `useEffect` de inicialização do modal removendo dependência do objeto `currentUser` (usar `isModalOpen`, `selectedMinisterio?.id` e `currentUser?.role`), impedindo re-disparo de requisições e reset de `modalTab` quando `refreshUser()` concluir
  - [x] Separar o carregamento de `churchSegments` (`/api/escalas/configuracao/segmentos`, carregado 1 única vez por sessão da página) e carregar `funcoesConfig` somente na abertura ou quando funções forem alteradas
  - [x] Cachear `allMembros` (`/api/membros?status=ATIVO`) 1 vez para `ADMIN`/`STAFF`, remover chamada redundante de `loadOptions` após `handleAddMembro` e atualizar `allMembros` localmente para líder `BASIC` (`membros-disponiveis`)
  - [x] Remover o `await fetchDetails(selectedMinisterio.id)` desperdiçado antes de fechar o modal em `handleSaveFuncoes` e reaproveitar diretamente o `Ministerio` retornado por `updateMinisterio` em `confirmDeleteFuncao`
  - [x] Em `handleAddMembro`, `handleRemoveMembro` e `handleChangeRole`, fazer 1 único `GET /api/ministerios/:id` (com `await`) atualizando `detailedInfo` e `syncMinisterio(updated)` simultaneamente; em `handleSaveFuncoesMembro`, atualizar `detailedInfo.membros` localmente sem refetch extra
  - [x] Chamar `refreshUser()` apenas quando a mutação afetar liderança/escopo do próprio usuário logado (`membroId === currentUser?.membro?.id`, criação/arquivamento ou mudança de `usaEscalas` em ministério liderado pelo próprio usuário)
- [x] Critério de validação da etapa: Fluxos de adicionar membro, salvar funções de membro e salvar/excluir funções do ministério reduzem de 5–10 requisições para 1–2 requisições sem reset de aba; `npx -w apps/web tsc --noEmit` e `npm.cmd run build -w apps/web` passando sem erros.

### Etapa 3 - Otimização do Backend de Escalas (`addMembro`)
Status: concluido

- [x] Otimizar `addMembro` em `apps/api/src/modules/escalas/escalas.service.ts`:
  - [x] Manter Rodada 1 enxuta (`escalaDia.findUnique`) validando existência, `escala.tenantId === tenantId` e `assertEscalaAbertaParaEdicao(escala.status)`
  - [x] Unificar a Rodada 2 em 1 único `Promise.all` executando em paralelo `ministerioFuncao.findFirst`, `ministerioMembro.findUnique` (alvo), `checkMinistryAccess` (quando `user.role === Role.BASIC`) e `itensExistentesNoDia` (`escalaItem.findMany`), preservando integralmente ordem de validação de erro (`ForbiddenException` de RBAC antes de `BadRequestException`/`ConflictException`)
  - [x] Enxugar seleções desnecessárias em `include` onde não forem utilizadas no cálculo de conflitos ou no payload retornado
- [x] Verificar e expandir testes em `apps/api/src/modules/escalas/escalas.service.spec.ts`:
  - [x] Cobrir inserção normal sem conflito, bloqueio `409` (`requerConfirmacao: false`), aviso `409` (`requerConfirmacao: true`), confirmação com `confirmarAvisos: true` e bloqueio RBAC `403` para `BASIC` sem liderança
- [x] Critério de validação da etapa: `npm.cmd test -w apps/api -- escalas` e `npm.cmd run build -w apps/api` passando com código 0.

### Etapa 4 - Otimização do Frontend de Escalas (`fetchDetail` e `EscalaGrid`)
Status: concluido

- [x] Otimizar `apps/web/src/app/(dashboard)/escalas/page.tsx`:
  - [x] Paralelizar `fetchDetail` usando `Promise.all` para disparar `GET /api/escalas/:id`, `GET /api/ministerios/:ministerioId` (usando `escala.ministerioId`) e, quando editável (`escala.status !== 'ENCERRADA'`), `getEventosElegiveis` simultaneamente — eliminando o waterfall de 3 degraus
  - [x] Eliminar o `refetch()` redundante em `handleUpdateStatus` (reaproveitando o retorno de `updateEscala` já sincronizado na lista local e atualizando `detailedEscala` sem chamadas duplicadas)
- [x] Otimizar `EscalaGrid` e `CellMemberSelect` em `apps/web/src/components/app/escala-grid.tsx`:
  - [x] Receber `initialEventosElegiveis` opcional pré-carregado pelo `fetchDetail` (evitando requisição duplicada na montagem inicial do grid, mantendo reload apenas ao trocar vínculo de evento ou retry)
  - [x] Pré-calcular e memoizar com `useMemo` o mapa `eligibleMembersByFuncao` (`Map<string, MinisterioMembro[]>`) já filtrado (`podeSerEscalado` + `funcoesDisponiveis`) e ordenado em `pt-BR` uma única vez no nível do `EscalaGrid`, repassando a lista pronta para cada `CellMemberSelect`
  - [x] Manter feedback visual ágil e discreto de salvamento apenas na célula ativa (sem inserir chip otimista falso, preservando todo o restante da tabela interativo e evitando chip fantasma no aviso `409`)
  - [x] Adicionar estado de carregamento/trava (`removingItemIds`) no botão `X` de remover voluntário para evitar cliques duplos em `DELETE`
- [x] Critério de validação da etapa: `npx -w apps/web tsc --noEmit`, `npm.cmd run lint -w apps/web` e `npm.cmd run build -w apps/web` passando sem erros.

### Etapa 5 - Validação Integrada, Comparativo Antes × Depois e Sincronização Documental
Status: concluido

- [x] Executar bateria completa de testes backend (`npm.cmd test -w apps/api`) e builds de produção (`npm.cmd run build -w apps/api` e `npm.cmd run build -w apps/web`)
- [x] Repetir as medições da Etapa 0 nos fluxos de `/escalas` e `/ministerios` e registrar a tabela comparativa **Antes × Depois** neste plano
- [x] Validar ponta a ponta em desktop e mobile (`390×844`), tanto como `ADMIN`/`STAFF` quanto como `BASIC` líder:
  - [x] Abrir detalhe de escala, inserir/remover voluntários rapidamente, testar aviso `409` (confirmar e cancelar sem chip fantasma) e bloqueio `409`
  - [x] Abrir modal de ministério, editar funções (inclusive tentar remover função em uso em escala para validar preservação de FK), adicionar/remover membro, alterar papel e salvar funções por membro sem reset de aba
- [x] Atualizar `ai-context/backlog/otimizacao-performance-escalas-ministerios.md` marcando `IMP-013` como concluída
- [x] Atualizar `ai-context/backlog/README.md` marcando `IMP-013` como implementada
- [x] Atualizar `ai-context/plans/escalas-ministerios-performance-plan.md` marcando todos os checkboxes `[x]` e `Status geral: concluido`
- [x] Atualizar `ai-context/plans/README.md` refletindo a conclusão da `IMP-013`
- [x] Critério de validação da etapa: Builds e testes de `apps/api` e `apps/web` aprovados, ganho de requisições/latência documentado e toda a documentação sincronizada.

---

## 5. Critérios de Aceite Gerais

- [x] Abertura do detalhe de escala dispara `GET /api/escalas/:id`, `GET /api/ministerios/:ministerioId` e `getEventosElegiveis` (quando editável) em paralelo, eliminando o waterfall de 3 degraus.
- [x] `EscalasService.addMembro` reduz as leituras no caminho comum para 2 round-trips (`escalaDia` na Rodada 1; `funcao` + `vinculoMinisterial` + `checkMinistryAccess` + `itensExistentesNoDia` em `Promise.all` na Rodada 2), preservando 100% do isolamento `tenantId`, RBAC e conflitos `409`.
- [x] `EscalaGrid` memoiza membros elegíveis ordenados 1 vez por `funcaoId`, exibe feedback ágil por célula sem chip fantasma no aviso `409` e impede duplo clique na remoção de voluntários.
- [x] O modal de Ministérios não re-dispara `loadOptions`/`fetchDetails` nem reseta a aba após mutações, e reduz ações de adicionar membro / salvar funções de 5–10 requisições para 1–2 requisições.
- [x] `MinisteriosService.update` utiliza consulta inicial enxuta e diff em memória (`deleteMany` fora da transação preservando FK + `createMany` + `$transaction` apenas para ordens alteradas), e `updateMembroRole`/`addMembro`/`removeMembro` eliminam consultas duplicadas e fundem atualizações sequenciais.
- [x] Builds (`apps/api` e `apps/web`) e suíte de testes unitários passam sem erros e sem regressões funcionais ou de segurança.
