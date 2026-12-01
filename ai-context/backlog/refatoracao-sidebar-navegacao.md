# Backlog - Refatoração da Arquitetura de Informação e UI da Sidebar

### IMP-012 Reorganização Contextual da Sidebar, Rodapé Compacto e Cobertura Completa de Perfis

- **Prioridade**: alta (usabilidade diária, redução de scroll e preparo direto para os cadeados de plano da `FT-025`)
- **Status**: concluído (implementado, testado ponta a ponta em desktop/colapsado/mobile e por perfil — plano finalizado em [refatoracao-sidebar-navegacao-plan.md](../plans/refatoracao-sidebar-navegacao-plan.md))
- **Fase**: refinamento de UX, navegação e preparo comercial
- **Categoria**: UX / arquitetura de informação / frontend / navegação
- **Esforço estimado**: baixo a médio

---

## 1. Contexto e Problemas Identificados

A sidebar atual em `apps/web/src/components/app/sidebar.tsx` acumulou problemas de arquitetura de informação, aproveitamento vertical e consistência técnica conforme novos módulos foram adicionados:

1. **Grupo `CONTA` misturando contextos opostos:** `Notificações` (central operacional), `Site da Comunidade` (CMS da igreja) e `Configurações` (administração do tenant) dividem o mesmo grupo que `Minhas Escalas`, `Contribuições` e `Meu Perfil` (itens pessoais).
2. **Área pessoal fragmentada e ícone inconsistente:** `Painel Pessoal` fica no topo ao lado de `Dashboard`, enquanto `Minhas Escalas`, `Contribuições` e `Meu Perfil` ficam no fim da lista; além disso, `BASIC` renderiza o ícone de casinha (`dashboard`) para `Painel Pessoal` enquanto `ADMIN`/`STAFF` renderizam `personalPanel`.
3. **Placeholders `EM BREVE` ocupando espaço nobre:** o grupo raiz `EM BREVE` (`Grupo de Crescimento`, `Integrações`) e os 3 subitens `comingSoon` de `Ministérios` (`Louvor`, `Infantil`, `Mídia`) truncam texto (`Grupo de Cre...`) e forçam barra de rolagem desnecessária.
4. **`Financeiro` isolado no grupo `MÓDULOS`:** grupo de 1 único item separado de `Documentos` e dos demais módulos operacionais.
5. **Perfil `BASIC` sem separação contextual:** quando um membro comum acumula liderança ministerial e/ou papel financeiro (tesoureiro, operador, aprovador, conselheiro fiscal), todos os itens aparecem numa lista corrida sem distinguir o que é vida de membro do que é gestão.
6. **Edge cases de permissão e performance na navegação:**
   - Líderes/co-líderes `BASIC` que lideram apenas ministérios com `usaEscalas = false` ainda veem o submenu administrativo `Escalas` na sidebar (e o atalho rápido `/escalas` em `personal-panel/page.tsx`);
   - Usuários com perfil `FINANCE_VIEWER` (somente leitura) veem o 1º subitem de `Financeiro` rotulado como *"Gerenciar"* e o título de `/financeiro` no `Header` como *"Gerenciamento Financeiro"*;
   - `useMinhasEscalas` usa `user.memberId` em vez de `hasLinkedMember` (`Boolean(user?.membro?.id)`), e `useEscalasVisualizacao` dispara para todo `BASIC` mesmo quando `basicHasScheduleLeadership === true` ou quando não há ministério ativo;
   - `openSections[item.href] ?? true` contradiz a regra de seções iniciarem fechadas.
7. **Rodapé alto (~162px), mobile vulnerável a colapso e scrollbar clara padrão:**
   - Idioma, card estático do usuário e botão *Sair* empilhados em 3 blocos desperdiçam ~100px verticais, duplicam o item `Meu Perfil` na lista e exibem a scrollbar clara nativa sobre o fundo escuro da sidebar;
   - O botão `Recolher menu` (`<<`) aparece no drawer mobile (`< lg`), permitindo colapsar o drawer para `64px`, e o estado `collapsed` no desktop não é persistido entre recargas.

---

## 2. Arquitetura de Informação Aprovada

Os itens passam a ser construídos por um **helper puro e tipado em `apps/web/src/lib/sidebar-navigation.ts`** (sem JSX/React, retornando `NavGroup[]` com `iconKey` e `labelKey` tipados — eliminando o padrão frágil de `groupStart` em array plano), **exibindo cada grupo somente quando possuir ao menos 1 item visível** e omitindo o cabeçalho redundante no topo quando um usuário `BASIC` possuir apenas o bloco pessoal.

### 2.1. Estrutura para `ADMIN` e `STAFF` (Colaborador / Equipe)

1. **Topo (sem cabeçalho):**
   - `Dashboard` (`/dashboard`)
2. **Grupo `GESTÃO`:**
   - `Membros` (`/membros` → `Gerenciar`, `Visualização`, `Exportação`)
   - `Ministérios` (`/ministerios` → `Gerenciar`, `Visualização`, `Exportação` — **sem os 3 subitens `comingSoon`**)
   - `Escalas` (`/escalas` → `Gerenciar`, `Visualização`, `Exportação`)
   - `Agenda` (`/agenda` → `Gerenciar`, `Visualização`, `Exportação`)
   - `Financeiro` (`/financeiro` — exibido se `user.financePermission || user.financeCanBootstrap`, ou como item `lockedByPlan` para `ADMIN` quando sinalizado pela `FT-025`, unificado dentro de `GESTÃO`, eliminando o grupo `MÓDULOS`):
     - 1º subitem (`/financeiro`): rotulado **`Visão geral`** quando `user.financePermission === 'FINANCE_VIEWER'` (pois a rota abre em modo somente leitura para consultar Lançamentos, Contas, Categorias e Telão PIX) e **`Gerenciar`** para `FINANCE_OPERATOR`, `FINANCE_APPROVER`, `FINANCE_MANAGER` ou `financeCanBootstrap`;
     - 2º subitem: `Visualização` (`/financeiro/visualizacao`);
     - 3º subitem: `Exportação` (`/financeiro/exportacao`).
   - `Documentos` (`/documentos`)
3. **Grupo `ADMINISTRAÇÃO`:**
   - `Notificações` (`/configuracoes/notificacoes`)
   - `Site da Comunidade` (`/configuracoes/site` — sujeito a `lockedByPlan` futuro na `FT-025`)
   - `Configurações` (`/configuracoes` — **exclusivo `ADMIN`**, oculto para `STAFF`)
4. **Grupo `MEU ESPAÇO` *(exibido apenas quando `hasLinkedMember === true`, ou seja, `Boolean(user?.membro?.id)`)*:**
   - `Painel Pessoal` (`/personal-panel` — ícone padronizado `personalPanel`)
   - `Minhas Escalas` (`/minhas-escalas` — somente se `minhasEscalas.length > 0`)
   - `Contribuições` (`/minhas-contribuicoes` — somente se `hasLinkedMember && user?.tenant?.pixEnabled`)
   - *(Contas administrativas institucionais sem membro vinculado ocultam todo o grupo automaticamente.)*

### 2.2. Estrutura para `BASIC` (todas as variações)

1. **Grupo `MEU ESPAÇO` *(cabeçalho exibido apenas se o usuário também tiver itens em `GESTÃO` ou `COMUNICAÇÃO`; omitido quando for o único bloco)*:**
   - `Painel Pessoal` (`/personal-panel` — **ícone padronizado `personalPanel` para todos os perfis**)
   - `Minhas Escalas` (`/minhas-escalas` — somente se `minhasEscalas.length > 0`)
   - `Escalas` (`/escalas/visualizacao` — exibido quando `!basicHasScheduleLeadership && basicHasEscalasVisualizacao`, cobrindo tanto voluntários de ministérios com escalas quanto líderes de ministérios sem escalas que também servem em outro ministério escalado)
   - `Agenda` (`/agenda/visualizacao` — exibido quando `!basicHasLeadership`)
   - `Contribuições` (`/minhas-contribuicoes` — somente se `hasLinkedMember && user?.tenant?.pixEnabled`)
2. **Grupo `GESTÃO` *(exibido se `basicHasLeadership || hasFinanceAccess`)*:**
   - Se `basicHasLeadership` (`LEADER` ou `ASSISTANT_LEADER` em ao menos 1 ministério ativo):
     - `Membros` (`/membros/visualizacao` — link direto)
     - `Ministérios` (`/ministerios` → `Gerenciar`, `Visualização`)
     - `Escalas` (`/escalas` → `Gerenciar`, `Visualização` — **somente se `basicHasScheduleLeadership`**, ou seja, lidera/co-lidera ao menos 1 ministério ativo com `ministerio.usaEscalas === true`, campo já retornado por `/api/auth/me`)
     - `Agenda` (`/agenda` → `Gerenciar`, `Visualização`)
   - Se `hasFinanceAccess` (`Boolean(user.financePermission)`):
     - `Financeiro` (`/financeiro` → `Visão geral` se `FINANCE_VIEWER` ou `Gerenciar` nos demais + `Visualização` + `Exportação`) — garantindo separação clara entre `MEU ESPAÇO` e `GESTÃO` inclusive para `BASIC` tesoureiro/conselheiro fiscal sem liderança ministerial.
3. **Grupo `COMUNICAÇÃO` *(exibido apenas se `basicHasLeadership`)*:**
   - `Notificações` (`/configuracoes/notificacoes`)

### 2.3. Limpeza de Placeholders, Escopo de Rotas e Contrato de Preparo para `FT-025`
- **Remover apenas da sidebar** o grupo raiz **`EM BREVE`** (`Grupo de Crescimento` `/grupos` e `Integrações` `/integracoes`) e os 3 subitens `comingSoon` de `Ministérios` (`Louvor`, `Infantil`, `Mídia`). As 5 rotas `page.tsx` existentes em disco, o componente `ComingSoon` do ODS e o `middleware.ts` **permanecem intactos** nesta entrega para evitar quebra de URLs/bookmarks.
- **Contrato de preparo para `FT-025` (`lockedByPlan` / `lockedRoutes`):**
  - O helper puro aceita um parâmetro opcional `lockedRoutes?: ReadonlySet<string>` (default vazio nesta entrega) e marca `lockedByPlan: true` nos itens correspondentes sem acoplar `<PlanUpgradeGate />` nesta entrega;
  - Quando uma rota estiver em `lockedRoutes`:
    - Para `STAFF` e `BASIC`, o item é **omitido** da sidebar;
    - Para `ADMIN`, o item é exibido mesmo quando não houver `financePermission`/`financeCanBootstrap` (caso do `Financeiro` no plano `GRATUITO`), renderizando como **link direto (`<Link href={item.href}>`, omitindo `children`/accordion/flyout)** com ícone de cadeado (`Lock`), estilo discreto (`text-sidebar-muted`) e `title`/`aria-label` traduzido (`nav.planLocked`), navegando para a rota onde a `FT-025` renderizará `<PlanUpgradeGate />`.

---

## 3. Rodapé Compacto, Scrollbar, Responsividade e Alinhamentos

1. **Rodapé compacto (~62px expandido vs. ~162px atual):**
   - Barra única com `border-t border-sidebar-border` contendo:
     - **Card clicável do usuário** (`<Link href="/meu-perfil">`, fechando drawer no mobile via `onClose`) com `SidebarUserAvatar`, nome truncado (`text-[13px] font-medium`), subtítulo do papel traduzido (`text-[11px]`) e `title` completo (`"${user.nome} — ${t('profile')}"`) — **eliminando o item duplicado `Meu Perfil` da lista de navegação** e destacando estado ativo quando `pathname === '/meu-perfil'`; durante o carregamento inicial (`user === null`), renderizar placeholder skeleton compacto no slot para evitar salto visual;
     - **Botão compacto de idioma** (`32×32px`, `FlagIcon` com `aria-label`, `title`, `aria-expanded` e `aria-haspopup="menu"`) abrindo popover com **largura explícita (`w-52`)** para cima alinhado à direita (`bottom-full right-0 mb-2`) no modo expandido e à direita (`bottom-0 left-full ml-2 w-52`) no modo colapsado, fechando ao clicar fora, pressionar `Escape` ou trocar de rota;
     - **Botão icônico de Sair** (`32×32px`) preservando `id="logout-button"`, `aria-label`, `title` dinâmico (`t('loggingOut')` / `t('logout')`), `disabled={loggingOut}` e **troca do ícone por spinner durante `loggingOut`**.
2. **Modo Colapsado Persistente no Desktop (`w-16` / 64px) e Drawer Mobile (`< lg`):**
   - **Desktop (`>= lg`):** persistir a preferência de colapso em `localStorage` (`oneelo.sidebar.collapsed`), hidratando via `useEffect` (sem mismatch de SSR). No modo colapsado: divisores sutis (`border-t border-sidebar-border`) entre grupos no lugar de títulos; popovers laterais flutuantes preservados com `lg:relative lg:z-40` e fechamento via `Escape`/scroll/resize/troca de rota; rodapé empilha os 3 ícones compactos (Avatar → `/meu-perfil`, Bandeira abrindo à direita, Sair).
   - **Mobile (`< lg`):** derivar `effectiveCollapsed = collapsed && isDesktop` (via `matchMedia('(min-width: 1024px)')`) para garantir que o drawer mobile **nunca** renderize colapsado; ocultar o botão `<<` (`hidden lg:inline-flex`) e exibir botão discreto de fechar (`X`, `lg:hidden`) no cabeçalho do drawer.
3. **Scrollbar escura agnóstica de tema (`.sidebar-scroll` em `apps/web/src/app/globals.css`):**
   - Scrollbar fina (`5px`), track transparente e thumb branca translúcida (`rgba(255, 255, 255, 0.16)` / hover `0.28`, além de `scrollbar-width: thin` e `scrollbar-color: rgba(255, 255, 255, 0.18) transparent` no Firefox) aplicada ao `<nav>` junto com `overflow-x-hidden`, harmonizando sobre todos os temas (One Elo Índigo `#1e1b4b`, Obsidiana `#09090b`, 7 paletas curadas e HEX custom).
4. **Otimizações e alinhamentos técnicos complementares:**
   - Alinhar `useMinhasEscalas` para `enabled: Boolean(user && (user.role === 'BASIC' || hasLinkedMember))` e restringir `useEscalasVisualizacao` para `enabled: Boolean(user?.role === 'BASIC' && !basicHasScheduleLeadership && hasActiveMinistry)`;
   - Corrigir fallback de `openSections[item.href]` de `?? true` para `?? false`;
   - Corrigir detecção de item/seção ativa (`pathname === href || pathname.startsWith(`${href}/`)`, preservando `EXACT_ROOTS` em `isActive` e checando `children.some(...)` em `isSectionActive`);
   - Ajustar `apps/web/src/components/app/header.tsx` para exibir `"Visão Geral Financeira"` na rota `/financeiro` quando `user?.financePermission === 'FINANCE_VIEWER'`;
   - Ajustar o atalho rápido `/escalas` em `apps/web/src/app/(dashboard)/personal-panel/page.tsx` para respeitar `hasScheduleLeadership` (coerente com o StatCard já existente);
   - Internacionalizar chaves novas e textos hardcoded nos 3 locales (`pt-BR.json`, `pt-PT.json`, `en-US.json`): `groupAdmin`, `groupCommunication`, `groupPersonal`, `overview`, `documents`, `mySchedules`, `notifications`, `poweredBy` (preservando grafia oficial **`One Elo`** com espaço), `planLocked`, limpando as chaves obsoletas de grupo (`groupModules`, `groupFuture`, `groupAccount`);
   - Atualizar `ai-context/frontend/navigation-rules.md` refletindo a nova estrutura de grupos, o atalho de `/meu-perfil` no rodapé, a regra de `BASIC` líder sem escalas e o rótulo `Visão geral` para `FINANCE_VIEWER`.

---

## 4. Critérios de Validação Previstos para a Entrega

- Extração de helper puro em `apps/web/src/lib/sidebar-navigation.ts` coberto por **testes unitários em `apps/web/src/lib/sidebar-navigation.spec.ts` (`node:test` + `node:assert/strict` via `npx tsx --test`)** validando todas as combinações de perfis e utilitários de rota ativa:
  1. `ADMIN` completo (com membro, escalas, financeiro e PIX);
  2. `ADMIN` sem membro vinculado (`MEU ESPAÇO` ausente);
  3. `STAFF` sem financeiro (`Configurações` e `Financeiro` ausentes);
  4. `STAFF` com financeiro (`Financeiro` dentro de `GESTÃO`, `Configurações` ausente);
  5. `BASIC` líder/co-líder de ministério com escalas (com e sem financeiro);
  6. `BASIC` líder/co-líder apenas de ministério sem escalas (`usaEscalas = false`), com e sem participação em outro ministério com escalas;
  7. `BASIC` comum apenas com acesso financeiro (`FINANCE_VIEWER` exibindo `Visão geral` vs. `FINANCE_OPERATOR`/`APPROVER`/`MANAGER` exibindo `Gerenciar`, com separação `MEU ESPAÇO` × `GESTÃO`);
  8. `BASIC` voluntário em ministério com escalas (exibindo `Minhas Escalas` + `Escalas` `/escalas/visualizacao`, ícone `personalPanel` e sem cabeçalho redundante);
  9. `BASIC` em ministério sem escalas e `BASIC` sem ministério (sem itens de escalas e sem cabeçalho redundante);
  10. Contrato `lockedRoutes` (`FT-025`): `ADMIN` recebe link direto sem `children` e `lockedByPlan: true` (inclusive para `/financeiro` sem `financePermission`/`financeCanBootstrap`), enquanto `STAFF` e `BASIC` têm o item omitido;
  11. `isNavHrefActive` e `isNavSectionActive` sem falsos positivos por prefixo (`/configuracoes` × `/configuracoes/site` × `/configuracoes/notificacoes`).
- Validação visual e funcional em desktop expandido, desktop colapsado (64px com persistência em `localStorage` e z-index de flyout), drawer mobile (`390×844` sempre expandido + botão fechar + popover para cima), temas escuro/Índigo, além de `tsc --noEmit`, `lint` e `build` do `apps/web`.

---

## Referências Relacionadas

- **Plano de desenvolvimento oficial:** [refatoracao-sidebar-navegacao-plan.md](../plans/refatoracao-sidebar-navegacao-plan.md)
- **Componente alvo:** `apps/web/src/components/app/sidebar.tsx`
- **Helper puro e testes:** `apps/web/src/lib/sidebar-navigation.ts`, `apps/web/src/lib/sidebar-navigation.spec.ts`
- **Alinhamentos complementares:** `apps/web/src/components/app/header.tsx`, `apps/web/src/app/(dashboard)/personal-panel/page.tsx`
- **Estilos globais:** `apps/web/src/app/globals.css`
- **Regras de navegação:** `ai-context/frontend/navigation-rules.md`
- **Mensagens i18n:** `apps/web/messages/pt-BR.json`, `pt-PT.json`, `en-US.json`
- **Governança de planos (cadeados de upgrade):** [governanca-planos-precos.md](governanca-planos-precos.md) (`FT-025`)
