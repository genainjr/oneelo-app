# Backlog - Otimização de Performance no Gerenciamento de Escalas e Ministérios

### IMP-013 Otimização de Latência, Consultas e Refetches em Escalas e Ministérios

- **Prioridade**: alta (impacto direto no núcleo operacional diário e no consumo de recursos no Render Free + Supabase `us-east-2` com a entrada de novas igrejas via `/comecar`)
- **Status**: concluído (implementado, testado e validado E2E em [escalas-ministerios-performance-plan.md](../plans/escalas-ministerios-performance-plan.md))
- **Plano de execução**: [escalas-ministerios-performance-plan.md](../plans/escalas-ministerios-performance-plan.md)
- **Fase**: performance, estabilidade operacional e experiência de uso diário
- **Categoria**: performance / UX / backend / frontend
- **Esforço estimado**: baixo a médio

---

## 1. Contexto e Diagnóstico

Como a API opera em container gratuito (~0,1 vCPU, 512 MB RAM) com PostgreSQL remoto no Supabase (`us-east-2`) e cada requisição autenticada executa consulta de sessão no `JwtAuthGuard`, cada round-trip sequencial ao banco e cada refetch redundante no frontend se convertem em lentidão perceptível nas duas telas mais usadas no dia a dia das igrejas:

1. **Gerenciamento de Escalas (`/escalas` e `EscalaGrid`):**
   - **Waterfall de 3 degraus ao abrir o detalhe:** `fetchDetail` aguarda `GET /api/escalas/:id`, depois dispara `GET /api/ministerios/:ministerioId`, e só após montar `<EscalaGrid>` o `useEffect` dispara `GET /api/escalas/eventos-elegiveis`;
   - **Recomputação por célula e ações redundantes:** `CellMemberSelect` recalcula `.filter(...).sort(...)` em todo render de cada célula (em vez de memoizar uma única vez por `funcaoId` no nível do grid), o botão `X` de remover não tem trava contra clique duplo e `handleUpdateStatus` ainda chama `refetch()` após `updateEscala` já atualizar a lista local;
   - **Round-trips sequenciais em `addMembro` (`apps/api/src/modules/escalas/escalas.service.ts`):** após ler `escalaDia` (necessário para validar `tenantId` e descobrir `escala.ministerioId`), o fluxo ainda dispara sequencialmente `checkMinistryAccess` (para `BASIC`), depois `Promise.all([funcao, vinculoMinisterial])`, depois `itensExistentesNoDia`, e depois `segmentos + regrasMatriz`.
2. **Gerenciamento de Ministérios (`/ministerios` e `useMinisterios`):**
   - **Bug de re-disparo em cascata no `useEffect` do modal (`ministerios/page.tsx:175-197`):** o efeito depende de `[isModalOpen, selectedMinisterio, currentUser]`; toda mutação que chama `void refreshUser()` gera nova referência de `currentUser`, re-disparando `loadOptions()` + `fetchDetails()` (+4 GETs extras) com o modal aberto e resetando `modalTab` para `'info'`;
   - **Refetches redundantes nas mutações:** `useMinisterios` refaz `GET /api/ministerios` completo em toda mutação; `handleSaveFuncoes` chama `await fetchDetails(...)` (3 GETs) imediatamente antes de fechar o modal; `confirmDeleteFuncao` descarta o `Ministerio` já retornado por `updateMinisterio`; `handleAddMembro` refaz `loadOptions` mesmo com os membros já em memória;
   - **Round-trips excessivos no backend (`apps/api/src/modules/ministerios/ministerios.service.ts`):** `update` e `remove` chamam `this.findOne` completo no início; `update` faz loop `for ... await ministerioFuncao.upsert(...)` por função (com `deleteMany` protegido por `try/catch` de FK que **não pode** abortar a transação); `updateMembroRole` executa 2 `ministerioMembro.update` separados quando `role` e `podeSerEscalado` são enviados juntos e chama `validateFuncoesDisponiveis` duas vezes; `addMembro` e `removeMembro` executam leituras independentes de forma sequencial.

---

## 2. Ação Prevista

Executar o plano revisado em [escalas-ministerios-performance-plan.md](../plans/escalas-ministerios-performance-plan.md) sem alterar contratos HTTP, isolamento multitenant (`tenantId`), validação do `JwtAuthGuard` nem regras de RBAC/conflitos `409`:

1. **Etapa 0:** Confirmar branch `feature/escalas-ministerios-performance` a partir de `development` e registrar baseline real de quantidade de requisições e latência nos fluxos críticos de `/escalas` e `/ministerios`.
2. **Etapa 1 (Backend Ministérios):** Substituir `findOne` inicial pesado em `update`/`remove` por consulta enxuta; trocar o loop sequencial de `upsert` em `update` por **diff em memória** (`deleteMany` fora da transação quando houver removidas + `createMany` para novas + `$transaction` apenas para funções cuja `ordem` mudou); fundir os 2 `update` em `updateMembroRole`; paralelizar leituras independentes em `addMembro`, `removeMembro` e `updateMembroRole`; eliminar dupla chamada de `validateFuncoesDisponiveis`.
3. **Etapa 2 (Frontend Ministérios):** Corrigir o `useEffect` do modal removendo dependência da referência de `currentUser`; adicionar `syncMinisterio` em `use-ministerios.ts` evitando refetch completo da listagem; remover `fetchDetails` descartado em `handleSaveFuncoes` e reaproveitar o retorno de `updateMinisterio` em `confirmDeleteFuncao`; cachear `allMembros` (`ADMIN`/`STAFF`) e atualizar lista local (`BASIC`), isolar carregamento estático de `segmentos` e chamar `refreshUser()` somente quando afetar o próprio usuário logado.
4. **Etapa 3 (Backend Escalas):** Em `addMembro`, manter Rodada 1 (`escalaDia.findUnique` + validações de `tenantId` e status) e unificar a Rodada 2 em 1 único `Promise.all` (`ministerioFuncao` + `ministerioMembro` + `checkMinistryAccess` para `BASIC` + `itensExistentesNoDia`), preservando integralmente checagens de conflito (`409`).
5. **Etapa 4 (Frontend Escalas):** Paralelizar `fetchDetail` (`GET /api/escalas/:id`, `GET /api/ministerios/:ministerioId` e `getEventosElegiveis` quando editável) em `Promise.all`; memoizar elegibilidade/ordenação 1 vez por `funcaoId` no nível do `EscalaGrid` (`Map<funcaoId, MinisterioMembro[]>`); exibir feedback ágil de salvamento por célula **sem chip falso** (evitando chip fantasma no aviso `409`), adicionar trava contra duplo clique na remoção e cortar `refetch()` redundante em `handleUpdateStatus`.
6. **Etapa 5:** Medir comparativo Antes × Depois, validar desktop/mobile, builds, testes unitários e sincronizar documentação/índices.

---

## 3. Impacto Esperado

- Reduz drasticamente a latência percebida nos dois módulos mais acessados tanto no plano Gratuito quanto nos planos pagos.
- Corta o volume de requisições redundantes na API (até ~70–85% menos chamadas em ações do modal de Ministérios, multiplicado pela economia de consultas no `JwtAuthGuard`), aumentando o fôlego do Render Free à medida que novas igrejas entram pelo auto-cadastro (`/comecar`).
- Sem migrations de banco e com baixo risco de regressão, preservando 100% do comportamento funcional e de segurança.

---

## Referências Relacionadas

- **Plano de execução detalhado:** [escalas-ministerios-performance-plan.md](../plans/escalas-ministerios-performance-plan.md)
- **Plano anterior de exportação de escalas:** [escala-export-performance-plan.md](escala-export-performance-plan.md)
