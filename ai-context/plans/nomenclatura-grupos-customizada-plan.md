# Plano - Nomenclatura Customizada dos Grupos pelo Administrador (IMP-021)

Status geral: ✅ Concluído  
Data de criação: 2026-12-11  
Branch sugerida para implementação: feat/imp-021-nomenclatura-grupos-customizada  

## Planos e Referências Relacionados

- [Módulo de Grupos de Crescimento / Pequenos Grupos / Células (FT-028)](pequenos-grupos-celulas-plan.md)
- [Backlog de Melhorias — IMP-021](../backlog/improvements.md)
- [Workflow Padrão de Desenvolvimento (WORKFLOW.md)](../workflows/WORKFLOW.md)

---

## 1. Objetivo da Entrega

Permitir que o administrador (`ADMIN`) da igreja selecione a opção **"Personalizado"** na configuração de nomenclatura de grupos, definindo um termo próprio em campo único (ex.: *"GCeM"*, *"Grupo de Relacionamento"*, *"Tribo"*), mantendo os 3 presets padrão (`Grupos de Crescimento`, `Pequenos Grupos`, `Células`) com seleção em 1 clique. O termo customizado deve ser validado, sanitizado, auditado e refletido de forma uniforme em todas as telas internas, menus/sidebar, cabeçalhos, Central de Documentos, exportações (PDF e Excel/CSV) e payloads públicos da igreja, com fallback automático para `Grupos de Crescimento` caso o valor personalizado esteja vazio ou nulo.

---

## 2. Contexto e Diagnóstico

Atualmente, a terminologia de grupos é modelada pelo enum `GroupTerminology` (`GRUPOS_CRESCIMENTO`, `PEQUENOS_GRUPOS`, `CELULAS`) no `Tenant` (`apps/api/prisma/schema.prisma`).

Pontos mapeados na exploração do repositório:
1. **Banco e DTO/Auth (`apps/api`):** `UpdateGroupTerminologyDto` aceita apenas o enum atual. `auth.service.ts` expõe `groupTerminology` em `buildSessionResponse`, `me` e atualiza em `updateTenantGroupTerminology` com `AuditLog` e gate de plano (`gruposCrescimento`).
2. **Exportações PDF e Central de Documentos (`apps/api`):** `grupos-document-renderer.service.ts` usa um dicionário fixo `TERMINOLOGY_LABELS` indexado por `GroupTerminology`. `document-jobs.service.ts` também usa um mapa fixo para gerar o título `"Saúde — ..."`.
3. **Endpoints Públicos (`apps/api`):** `website.service.ts` (`getPublicSiteData`) e `solicitacoes-cadastro.service.ts` (`getPublicTenantInfo`) não retornam `groupTerminology` nem termo customizado. As páginas públicas atuais (`/[slug]` e `/[slug]/cadastro`) não exibem blocos de grupos no layout atual, mas os contratos públicos devem expor os campos de terminologia de forma consistente para uso futuro.
4. **Frontend (`apps/web`):** `group-terminology.ts` concentra os labels consumidos por `sidebar.tsx`, `header.tsx`, `dashboard/page.tsx`, `personal-panel/page.tsx`, `grupos/page.tsx`, `grupos/visualizacao/page.tsx` e `grupos/exportacao/page.tsx` (incluindo `sheetName` do `.xlsx`). Em `documentos/page.tsx`, a aba `'GRUPOS'` e o label `'Saúde de Grupos (PDF)'` ainda estão fixos como `"Grupos"`.

---

## 3. Decisões de Arquitetura, Riscos e Engenharia

1. **Modelo de Dados (Campo Único):**
   - Adicionar `PERSONALIZADO @map("CUSTOM")` ao enum `GroupTerminology` no Prisma.
   - Adicionar `groupTerminologyCustom String? @map("group_terminology_custom") @db.VarChar(40)` no modelo `Tenant`.
   - Como definido no alinhamento de produto, será usado **campo único** tanto para singular quanto para plural, com rótulos auxiliares neutros em gênero (ex.: `Criar <Termo>`, `Sem <Termo>`, `<Termo> — Ativos`, `Nome (<Termo>)`).
2. **Validação, Sanitização e Fallback:**
   - Sanitização no backend e frontend: `trim()`, colapso de espaços internos múltiplos, remoção de caracteres de controle e tags HTML (`< >`), limite máximo de 40 caracteres e mínimo de 2 caracteres quando `groupTerminology === 'PERSONALIZADO'`.
   - Ao selecionar um dos 3 presets (`GRUPOS_CRESCIMENTO`, `PEQUENOS_GRUPOS`, `CELULAS`), `groupTerminologyCustom` é limpo (`null`) no banco ou mantido? Limpar para `null` ao salvar um preset garante estado consistente; na UI, caso o usuário alterne para "Personalizado", ele digita e confirma no botão "Salvar".
   - **Fallback seguro:** Qualquer helper (backend e frontend) que receber `PERSONALIZADO` com `groupTerminologyCustom` nulo, vazio ou inválido deve resolver automaticamente para `GRUPOS_CRESCIMENTO` (`Grupo de Crescimento` / `Grupos de Crescimento`).
3. **Exportação XLSX e PDF:**
   - `xlsx-export.service.ts` já possui `sanitizeSheetName` (limite de 31 caracteres e remoção de `\ / ? * [ ] :`).
   - `grupos-document-renderer.service.ts` usa `escapeHtml` em todos os campos renderizados no HTML do PDF e gera `fileName` sanitizado (slug ASCII).
4. **Isolamento Multi-tenant e Segurança:**
   - Endpoint `PATCH /api/auth/tenant/group-terminology` continua protegido por `JwtAuthGuard`, `@Roles(Role.ADMIN)` e `getPlanCapabilities(...).gruposCrescimento`, gravando `AuditLog` com `payloadBefore` e `payloadAfter` incluindo `groupTerminologyCustom`.

---

## 4. Etapas de Desenvolvimento

> **Regra de Execução:** O desenvolvimento deve avançar estritamente etapa por etapa. Ao concluir uma etapa, execute seu critério de validação, atualize imediatamente os checkboxes para `[x]` e o `Status` para `concluido`. Com o plano aprovado, o agente avança automaticamente para a etapa seguinte após o critério de validação passar, parando apenas em caso de falha, bloqueio ou mudança de escopo.

### Etapa 0 - Banco de Dados e Contratos Compartilhados (Prisma + Helper Backend)
Status: concluido

- [x] Atualizar `apps/api/prisma/schema.prisma`:
  - [x] Adicionar `PERSONALIZADO @map("CUSTOM")` no enum `GroupTerminology`
  - [x] Adicionar `groupTerminologyCustom String? @map("group_terminology_custom") @db.VarChar(40)` no model `Tenant`
- [x] Criar migration Prisma para adicionar `'CUSTOM'` ao enum `"GroupTerminology"` e a coluna `group_terminology_custom` em `tb_tenant` (`apps/api/prisma/migrations/.../migration.sql`)
- [x] Gerar Prisma Client atualizado (`npx prisma generate`)
- [x] Criar helper compartilhado de terminologia e sanitização no backend (`apps/api/src/common/utils/group-terminology.ts`):
  - [x] Função de sanitização/normalização do termo customizado (trim, colapso de espaços, remoção de HTML/caracteres de controle, limite 40 chars)
  - [x] Função `resolveGroupTerminologyLabels(terminology, customName)` com suporte a `PERSONALIZADO` e fallback seguro para `GRUPOS_CRESCIMENTO`
- [x] Criar testes unitários do helper (`apps/api/src/common/utils/group-terminology.spec.ts`)
- [x] Critério de validação da etapa: `npx prisma validate` e `npm test -- group-terminology.spec.ts` em `apps/api` passando sem erros.

### Etapa 1 - API de Autenticação, Grupos, Documentos e Endpoints Públicos
Status: concluido

- [x] Atualizar `apps/api/src/modules/auth/dto/update-group-terminology.dto.ts`:
  - [x] Aceitar `GroupTerminology.PERSONALIZADO` no `@IsEnum`
  - [x] Adicionar campo opcional `groupTerminologyCustom?: string | null` com validação condicional quando `groupTerminology === PERSONALIZADO` (não vazio, 2..40 chars após sanitização)
- [x] Atualizar `apps/api/src/modules/auth/auth.service.ts`:
  - [x] Selecionar e retornar `groupTerminologyCustom` em `buildSessionResponse` e `me`
  - [x] Validar, sanitizar e persistir `groupTerminology` e `groupTerminologyCustom` em `updateTenantGroupTerminology`, registrando ambos em `AuditLog` (`payloadBefore` e `payloadAfter`)
- [x] Atualizar testes de `apps/api/src/modules/auth/auth.service.spec.ts` cobrindo `PERSONALIZADO`, validação de vazio/XSS/tamanho e retorno em `me`
- [x] Atualizar `apps/api/src/modules/grupos/export/grupos-document.types.ts` para incluir `groupTerminologyCustom?: string | null`
- [x] Atualizar `apps/api/src/modules/grupos/grupos.service.ts` (`preparePdfExportData`) para selecionar e repassar `groupTerminologyCustom`
- [x] Atualizar `apps/api/src/modules/grupos/export/grupos-document-renderer.service.ts`:
  - [x] Resolver labels via `resolveGroupTerminologyLabels` para título (`Saúde — <Termo>`), KPIs, filename slug e textos com fallback seguro
  - [x] Incluir `groupTerminologyCustom` no `computeEtag`
- [x] Atualizar `apps/api/src/modules/grupos/export/grupos-document-renderer.service.spec.ts` testando renderização PDF e ETag com `PERSONALIZADO` e fallback quando `groupTerminologyCustom` é vazio/nulo
- [x] Atualizar `apps/api/src/modules/grupos/grupos.controller.ts` e `apps/api/src/modules/documents/document-jobs.service.ts` + `document-jobs.service.spec.ts` para persistir e exibir `groupTerminologyCustom` no título do relatório na Central de Documentos
- [x] Atualizar endpoints públicos (`apps/api/src/modules/website/website.service.ts` e `apps/api/src/modules/membros/solicitacoes-cadastro.service.ts` + seus specs) para expor `groupTerminology` e `groupTerminologyCustom` no objeto `tenant`
- [x] Critério de validação da etapa: Testes unitários direcionados em `apps/api` (`auth.service.spec.ts`, `grupos-document-renderer.service.spec.ts`, `grupos.service.spec.ts`, `document-jobs.service.spec.ts`, `website.service.spec.ts`, `solicitacoes-cadastro.service.spec.ts`) e `npm run build` em `apps/api` passando sem erros.

### Etapa 2 - Helper, Tipos e Telas de Configuração no Frontend (`apps/web`)
Status: concluido

- [x] Atualizar `apps/web/src/types/index.ts`:
  - [x] Incluir `'PERSONALIZADO'` em `GroupTerminology`
  - [x] Adicionar `groupTerminologyCustom?: string | null` em `AuthUser['tenant']`
- [x] Atualizar `apps/web/src/lib/api-website.ts` (`PublicSiteTenant`) e `apps/web/src/components/public-site/join/tenant-public.ts` (`PublicTenantInfo`) para incluir `groupTerminology` e `groupTerminologyCustom`
- [x] Atualizar `apps/web/src/lib/group-terminology.ts`:
  - [x] Aceitar `customName?: string | null` em `getGroupTerminologyLabels(terminology, locale, customName)`
  - [x] Implementar sanitização leve, geração de labels para `PERSONALIZADO` (pt-BR/pt-PT/en-US) com concordância neutra e fallback automático para `GRUPOS_CRESCIMENTO` quando vazio/nulo
- [x] Atualizar `apps/web/src/lib/group-terminology.spec.ts` cobrindo `PERSONALIZADO`, espaços em branco, fallback quando nulo/vazio e locales `pt-BR` / `en-US`
- [x] Atualizar `apps/web/src/hooks/use-grupos.ts` (`updateGroupTerminology`) para enviar `{ groupTerminology, groupTerminologyCustom }`
- [x] Atualizar `apps/web/src/components/settings/tenant-group-terminology-settings.tsx`:
  - [x] Manter os 3 cards de presets com salvamento direto em 1 clique
  - [x] Adicionar o 4º card **"Personalizado"** que, ao ser selecionado, libera campo de texto aberto (máx. 40 chars, placeholder ex.: `"Ex.: GCeM ou Grupo de Relacionamento"`) + prévia dos termos + botão explícito **"Salvar"** com validação inline
- [x] Critério de validação da etapa: `npm test -- group-terminology.spec.ts` (ou `node --test`) e typecheck (`npx tsc --noEmit`) em `apps/web` passando sem erros.

### Etapa 3 - Consumo Uniforme nas Telas Internas, Menus, Exportações e Documentos
Status: concluido

- [x] Atualizar chamada `getGroupTerminologyLabels(user?.tenant?.groupTerminology, ..., user?.tenant?.groupTerminologyCustom)` em:
  - [x] `apps/web/src/components/app/sidebar.tsx`
  - [x] `apps/web/src/components/app/header.tsx`
  - [x] `apps/web/src/app/(dashboard)/dashboard/page.tsx`
  - [x] `apps/web/src/app/(dashboard)/personal-panel/page.tsx`
  - [x] `apps/web/src/app/(dashboard)/grupos/page.tsx`
  - [x] `apps/web/src/app/(dashboard)/grupos/visualizacao/page.tsx`
  - [x] `apps/web/src/app/(dashboard)/grupos/exportacao/page.tsx` (incluindo `sheetName` e `filenamePrefix` / títulos)
  - [x] `apps/web/src/app/(dashboard)/documentos/page.tsx` (aba `GRUPOS` e label do relatório `Saúde — <Termo> (PDF)`)
- [x] Revisar `apps/web/src/components/grupos/grupo-form-modal.tsx` para garantir uso de `singularLabel` sem strings rígidas conflitantes
- [x] Critério de validação da etapa: `npx tsc --noEmit` e `npm run build` em `apps/web` passando sem erros.

### Etapa 4 - Verificação Final, Documentação e Fechamento
Status: concluido

- [x] Executar bateria de testes relevantes em `apps/api` (unitários + `test/grupos.e2e-spec.ts` se aplicável) e `apps/web`
- [x] Executar `npm run build` em `apps/api` e `apps/web`
- [x] Atualizar documentação de contexto em `ai-context/` (modelo `Tenant` em `ai-context/database/models.md` se aplicável, status do plano e baixa em `ai-context/backlog/improvements.md` após UAT)
- [x] Entregar roteiro de homologação (UAT) para o usuário e aguardar aprovação antes do merge em `development`
- [x] Critério de validação da etapa: Builds e testes passando sem erros + aprovação do UAT pelo usuário.

---

## 5. Critérios de Aceite Gerais

- [x] Os 3 presets padrão (`Grupos de Crescimento`, `Pequenos Grupos`, `Células`) continuam funcionando com seleção em 1 clique.
- [x] A opção `Personalizado` libera campo de texto aberto com validação (mín. 2, máx. 40 caracteres), sanitização contra HTML/caracteres de controle e salvamento persistido no `Tenant` com registro em `AuditLog`.
- [x] Caso `groupTerminology` seja `PERSONALIZADO` e `groupTerminologyCustom` esteja vazio ou nulo, todo o sistema (API, PDF, XLSX e UI) aplica fallback automático para `Grupo de Crescimento` / `Grupos de Crescimento`.
- [x] O termo customizado é refletido na sidebar, header, dashboard, painel pessoal, telas de `/grupos`, exportações PDF e Excel (`.xlsx`), Central de Documentos e payloads públicos (`/api/public/site/:slug` e `/api/public/tenants/:slug`).
- [x] Builds (`apps/api` e `apps/web`) e testes automatizados passam sem regressões.
