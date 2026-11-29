# Plano - Refatoração da Arquitetura de Informação e UI da Sidebar (IMP-012)

Status geral: concluido  
Data de criação: 2026-11-29  
Branch sugerida para implementação: refactor/sidebar-navegacao-contextual  

## Planos e Referências Relacionados

- [Template Oficial de Planos](PLAN_TEMPLATE.md)
- [Backlog IMP-012: Refatoração da Sidebar e Navegação](../backlog/refatoracao-sidebar-navegacao.md)
- [Backlog FT-025: Governança de Planos e Preços](../backlog/governanca-planos-precos.md)
- [Regras de Navegação e Sidebar](../frontend/navigation-rules.md)
- [Decisões de RBAC e Autorização](../architecture/rbac-decisions.md)
- [Relatório ODS Fase 8 - Sidebar](ods-phase-8-sidebar-report.md)
- [Ajustes de Empilhamento da Sidebar e Flyouts](dashboard-sidebar-dominio-pwa-ajustes-plan.md)
- [OneElo Design System (ODS)](../../ai-core/skills/oneelo-design-system/README.md)
- [Padrão de Permissões ODS](../../ai-core/skills/oneelo-design-system/PERMISSIONS_STANDARD.md)

---

## 1. Objetivo da Entrega

Reorganizar completamente a arquitetura de informação, ergonomia vertical, consistência por perfil e preparativos para governança de planos (`FT-025`) da navegação lateral (`Sidebar`) do One Elo:

1. **Arquitetura contextual em grupos (`GESTÃO` · `ADMINISTRAÇÃO`/`COMUNICAÇÃO` · `MEU ESPAÇO`):** separar claramente operação da igreja, configurações administrativas e vida pessoal do membro em todos os perfis (`ADMIN`, `STAFF` e todas as variações de `BASIC`), removendo os placeholders `EM BREVE` da sidebar e padronizando o ícone `personalPanel` para `Painel Pessoal` em todos os papéis.
2. **Helper puro testável + contrato pronto para `FT-025`:** extrair a construção dos grupos/itens e a lógica de rota ativa para `apps/web/src/lib/sidebar-navigation.ts`, coberto por testes unitários (`node:test`) em `sidebar-navigation.spec.ts`, já suportando `lockedRoutes` / `lockedByPlan` (link direto com cadeado para `ADMIN` e ocultação para `STAFF`/`BASIC`).
3. **Rodapé compacto (~62px), scrollbar agnóstica de tema e persistência no desktop:** unificar card clicável do usuário (`/meu-perfil`), seletor de idioma compacto e botão icônico de sair em uma única barra inferior (~100px economizados), aplicar scrollbar sutil `.sidebar-scroll`, persistir estado colapsado desktop em `localStorage` e impedir matematicamente o modo colapsado dentro do drawer mobile (`< lg`).
4. **Correções de precisão de perfil e performance:** ocultar `Escalas` para líderes `BASIC` sem ministérios com `usaEscalas = true` (na sidebar e no atalho rápido do Painel Pessoal), rotular `/financeiro` como `Visão geral` na sidebar e `Visão Geral Financeira` no `Header` para `FINANCE_VIEWER`, eliminar requisições desnecessárias nos hooks de escalas da sidebar e internacionalizar 100% dos textos nos 3 locales (`pt-BR`, `pt-PT`, `en-US`).

---

## 2. Contexto e Diagnóstico

A inspeção direta do código atual evidenciou os seguintes pontos:

1. **Acoplamento e fragmentação em `apps/web/src/components/app/sidebar.tsx`:**
   - A lista de itens mistura contexto administrativo (`Notificações`, `Site da Comunidade`, `Configurações`) com itens pessoais (`Minhas Escalas`, `Contribuições`, `Meu Perfil`) sob o mesmo `groupAccount`, enquanto `Painel Pessoal` fica no topo.
   - `Financeiro` ocupa isoladamente `groupModules`, enquanto `groupFuture` (`/grupos`, `/integracoes`) e os 3 subitens `comingSoon` de `Ministérios` (`Louvor`, `Infantil`, `Mídia`) aumentam a altura da lista sem entrega funcional.
   - O uso de `groupStart` em array plano obriga condicionais frágeis (`!basicHasEscalas && !canSeeContributions`) para decidir qual item inicia o cabeçalho.
   - `Painel Pessoal` usa `ICONS.personalPanel` para `ADMIN`/`STAFF` (linha 310), mas `ICONS.dashboard` para `BASIC` (linha 401).
2. **Regras de perfil e requisições desnecessárias:**
   - `/api/auth/me` (`apps/api/src/modules/auth/auth.service.ts`) já filtra `membro` ativo (`deletedAt: null, status: ATIVO`), filtra `ministerios` por `ministerio: { ativo: true }`, expõe `ministerio.usaEscalas`, `tenant.pixEnabled` e calcula `financeCanBootstrap` exclusivamente para `Role.ADMIN`.
   - Porém, na `sidebar.tsx`, líderes `BASIC` sem nenhum ministério com `usaEscalas = true` ainda recebem o submenu administrativo `Escalas`, `useMinhasEscalas` usa `user.memberId` em vez de `hasLinkedMember` (`Boolean(user?.membro?.id)`), `useEscalasVisualizacao` dispara mesmo quando `basicHasScheduleLeadership === true` ou quando o membro não pertence a nenhum ministério ativo, e `openSections[item.href] ?? true` contradiz o padrão de seções fechadas por padrão.
   - Em `apps/web/src/app/(dashboard)/personal-panel/page.tsx` (linha 385), o atalho rápido `Escalas` ainda ignora `hasScheduleLeadership` (embora o StatCard na linha 271 já respeite).
   - Em `apps/web/src/components/app/header.tsx` (linha 28), `/financeiro` sempre exibe `"Gerenciamento Financeiro"`, mesmo para `FINANCE_VIEWER` (somente leitura).
3. **Ergonomia do rodapé, mobile e scrollbar:**
   - O rodapé atual soma ~162px (seletor de idioma `w-full` + card estático do usuário + botão `Sair`), duplicando `/meu-perfil` na lista principal.
   - O popover de idioma atual usa `left-0 right-0` (quebraria se aplicado diretamente a um botão icônico compacto de 32px) e o botão `<<` de recolher continua visível no drawer mobile (`< lg`).
   - Em `apps/web/src/app/globals.css`, a scrollbar global clara (`#d1d5db`) cria contraste gritante sobre o fundo escuro da sidebar (`#09090b` nas igrejas e `#1e1b4b` no tema padrão One Elo).
4. **Padrão de testes no `apps/web`:**
   - O workspace `apps/web` não utiliza Jest/Vitest; os testes unitários existentes em `apps/web/src/lib/*.spec.ts` (`brand-theme.spec.ts`, `auth-redirect.spec.ts`, etc.) adotam módulos TypeScript puros testados com `node:test` + `node:assert/strict` via `npx tsx --test`.

---

## 3. Decisões de Arquitetura, Riscos e Engenharia

1. **Módulo puro `apps/web/src/lib/sidebar-navigation.ts` (zero JSX/React):**
   - Definir contratos tipados: `NavIconKey`, `NavLabelKey`, `NavGroupLabelKey`, `NavChildSpec`, `NavItemSpec`, `NavGroupSpec`, `BuildSidebarInput`.
   - Exportar funções puras:
     - `getBasicLeadershipFlags(user)`: calcula `basicHasLeadership`, `basicHasScheduleLeadership` (ao menos 1 vínculo `LEADER`/`ASSISTANT_LEADER` com `ministerio.usaEscalas === true`) e `hasActiveMinistry`;
     - `buildSidebarGroups(input)`: constrói `NavGroupSpec[]`, remove grupos vazios automaticamente, omite o `labelKey` de `MEU ESPAÇO` quando `user.role === 'BASIC'` e só houver 1 grupo visível, padroniza `iconKey: 'personalPanel'` para `Painel Pessoal` em todos os papéis e seleciona `labelKey: 'overview'` vs `'manage'` no 1º subitem de `/financeiro` conforme `user.financePermission === 'FINANCE_VIEWER'`;
     - `isNavHrefActive(pathname, href)` (preservando `EXACT_ROOTS` para `/configuracoes`, `/financeiro`, etc., e usando `pathname === href || pathname.startsWith(`${href}/`)` nos demais) e `isNavSectionActive(pathname, item)` (validando `children.some(...)` ou match seguro de segmento).
2. **Preparo limpo para cadeados de plano (`FT-025`) sem acoplamento prematuro:**
   - `BuildSidebarInput` aceita `lockedRoutes?: ReadonlySet<string>` (default vazio nesta entrega).
   - A checagem `lockedRoutes.has(href)` prevalece **antes** de `financePermission`/`financeCanBootstrap` (cobrindo cenários de downgrade `BASICO → GRATUITO`), e `financeCanBootstrap` é avaliado exclusivamente para `ADMIN` (além de `SUPER_ADMIN` retornar `[]` defensivamente):
     - para `STAFF` e `BASIC`, o item é omitido mesmo que exista `financePermission` prévia;
     - para `ADMIN`, o item é incluído mesmo sem `financePermission`/`financeCanBootstrap` (e mesmo se houver `financePermission` pós-downgrade), com `lockedByPlan: true` e `children: undefined` (link direto para a rota onde a `FT-025` renderizará `<PlanUpgradeGate />`, evitando abrir accordion/flyout de subitens bloqueados).
3. **Responsividade, persistência e empilhamento (`z-index`) preservados:**
   - Preservar `lg:relative lg:z-40` no `<aside>` e `z-30` no overlay mobile (garantia contra regressão do plano `dashboard-sidebar-dominio-pwa-ajustes-plan.md`).
   - Renderizar o flyout da seção colapsada como **irmão direto do `<nav>` dentro do `<aside>`** (com `flyoutRef` tratado no `clickOutside` e `left: asideRect.width + 8`), eliminando qualquer risco de recorte por `.sidebar-scroll overflow-x-hidden` ou sobreposição ao trilho colapsado de `64px`.
   - Persistir `collapsed` no `localStorage` sob a chave `oneelo.sidebar.collapsed`, sincronizado de forma segura com `useSyncExternalStore` (sem mismatch de hidratação SSR e sem `react-hooks/set-state-in-effect`).
   - Detectar desktop via `window.matchMedia('(min-width: 1024px)')` e computar `effectiveCollapsed = collapsed && isDesktop`; esconder botão `<<` em `< lg` (`hidden lg:inline-flex`) e renderizar botão de fechar `X` (`lg:hidden`) no cabeçalho do drawer mobile.
4. **Rodapé compacto e acessibilidade:**
   - Altura aproximada de `62px` expandido (`relative px-2.5 py-2.5 border-t border-sidebar-border`), contendo `<Link href="/meu-perfil">` flexível (`flex-1 min-w-0`, `text-[13px]` nome / `text-[11px]` papel, `title` completo, estado ativo visual com contraste no avatar e skeleton compacto quando `user === null`), botão de idioma (`h-8 w-8`, `aria-expanded`, `aria-haspopup="menu"`) com popover ancorado na barra do rodapé no modo expandido (`bottom-full right-2 mb-2 w-52`, sem risco de vazar `x < 0`) e à direita no modo colapsado (`bottom-0 left-full ml-2 w-52`), e botão de sair (`id="logout-button"`, `h-8 w-8`, spinner enquanto `loggingOut`).
   - Fechamento via tecla `Escape` tanto para o popover de idioma quanto para o flyout de seção colapsada.
5. **Scrollbar agnóstica de tema (`.sidebar-scroll`):**
   - Usar `rgba(255, 255, 255, 0.16)` (hover `0.28`) com track transparente e propriedades padrão Firefox (`scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.18) transparent`), garantindo leitura elegante sobre o tema Obsidiana (`#09090b`), todas as 7 paletas + HEX custom e o tema padrão One Elo Índigo (`#1e1b4b`).
6. **Fronteira explícita de escopo (não-regressão):**
   - Nenhuma alteração de backend, schema Prisma ou `middleware.ts`.
   - As 5 páginas placeholder `ComingSoon` existentes em disco (`/grupos`, `/integracoes`, `/ministerios/louvor`, `/ministerios/infantil`, `/ministerios/midia`) e `apps/web/src/components/app/coming-soon.tsx` permanecem intactas (apenas seus links saem da sidebar).
   - Grafia oficial **`One Elo`** (com espaço) preservada em `nav.poweredBy` nos 3 locales.

---

## 4. Etapas de Desenvolvimento

> **Regra de Execução:** O desenvolvimento deve avançar etapa por etapa, atualizando os checkboxes imediatamente ao concluir cada item. *(Execução contínua de todas as etapas com validação completa autorizada explicitamente pelo usuário.)*

### Etapa 0 - Preparação, Branch e Baseline
Status: concluido

- [x] Confirmar branch `development` atualizada preservando arquivos não relacionados no working tree
- [x] Criar branch dedicada `refactor/sidebar-navegacao-contextual` a partir de `development`
- [x] Incorporar os ajustes da validação crítica neste plano oficial
- [x] Validar baseline atual de tipos e testes unitários existentes em `apps/web` (`npx -w apps/web tsc --noEmit` e `npx tsx --test apps/web/src/lib/brand-theme.spec.ts apps/web/src/lib/auth-redirect.spec.ts`)
- [x] Critério de validação da etapa: Branch criada a partir de `development` e baseline compilando e passando sem erros.

### Etapa 1 - Helper Puro de Arquitetura de Navegação e Testes Unitários
Status: concluido

- [x] Criar `apps/web/src/lib/sidebar-navigation.ts`:
  - [x] Definir tipos puros (`NavIconKey`, `NavLabelKey`, `NavGroupLabelKey`, `NavChildSpec`, `NavItemSpec`, `NavGroupSpec`, `BuildSidebarInput`) sem dependência de React/JSX
  - [x] Implementar `getBasicLeadershipFlags(user)` distinguindo `basicHasLeadership`, `basicHasScheduleLeadership` (`ministerio.usaEscalas === true`) e `hasActiveMinistry`
  - [x] Implementar `buildSidebarGroups(input)` para `ADMIN`/`STAFF` (topo `Dashboard` + `GESTÃO` com `Financeiro` unificado e sem subitens `comingSoon` + `ADMINISTRAÇÃO` + `MEU ESPAÇO` condicional a `hasLinkedMember`), com guarda defensiva para `SUPER_ADMIN` retornar `[]` e `financeCanBootstrap` restrito a `ADMIN`
  - [x] Implementar construção para `BASIC` (`MEU ESPAÇO` com cabeçalho condicional, `GESTÃO` para liderança ministerial e/ou acesso financeiro, `COMUNICAÇÃO` para liderança ministerial), padronizando `iconKey: 'personalPanel'` em todos os papéis
  - [x] Implementar rótulo `overview` para `FINANCE_VIEWER` e `manage` para demais papéis financeiros (e `financeCanBootstrap`) no 1º subitem de `/financeiro`
  - [x] Implementar suporte a `lockedRoutes?: ReadonlySet<string>` (`FT-025`) com precedência antes de `financePermission`/`financeCanBootstrap`: omitir para `STAFF`/`BASIC` (mesmo com permissão prévia); renderizar para `ADMIN` como link direto com `lockedByPlan: true` e sem `children` (com ou sem `financePermission`/`financeCanBootstrap`)
  - [x] Implementar `isNavHrefActive(pathname, href)` (preservando `EXACT_ROOTS` e usando match seguro por segmento) e `isNavSectionActive(pathname, item)`
- [x] Criar `apps/web/src/lib/sidebar-navigation.spec.ts` usando `node:test` + `node:assert/strict`:
  - [x] Cobrir `ADMIN` completo (com membro, escalas, financeiro e PIX), `ADMIN` sem membro vinculado (`MEU ESPAÇO` ausente) e guarda `SUPER_ADMIN` (`[]`)
  - [x] Cobrir `STAFF` sem financeiro e `STAFF` com financeiro (`Configurações` sempre ausente e `financeCanBootstrap` ignorado fora de `ADMIN`)
  - [x] Cobrir `BASIC` líder/co-líder com escalas (com e sem financeiro)
  - [x] Cobrir `BASIC` líder/co-líder apenas de ministério sem escalas (`usaEscalas = false`), com e sem participação em outro ministério com escalas (incluindo `isNavHrefActive` em `/escalas/visualizacao` e ausência de `/escalas` em `GESTÃO`)
  - [x] Cobrir `BASIC` comum apenas com acesso financeiro (`FINANCE_VIEWER` → `overview` vs. `FINANCE_OPERATOR`/`APPROVER`/`MANAGER` → `manage`, com separação `MEU ESPAÇO` × `GESTÃO`)
  - [x] Cobrir `BASIC` voluntário em ministério com escalas, `BASIC` em ministério sem escalas e `BASIC` sem ministério (verificando ausência de cabeçalho redundante e ícone `personalPanel`)
  - [x] Cobrir contrato `lockedRoutes` (`FT-025`) para `ADMIN` (com e sem `financePermission`/`financeCanBootstrap`, sem `children`, `lockedByPlan: true`), `STAFF` e `BASIC` (omitido mesmo com `financePermission` pós-downgrade)
  - [x] Cobrir `isNavHrefActive` e `isNavSectionActive` incluindo `/configuracoes`, `/configuracoes/site`, `/configuracoes/notificacoes`, `/financeiro` e `/financeiro/visualizacao`
- [x] Critério de validação da etapa: `npx tsx --test apps/web/src/lib/sidebar-navigation.spec.ts` e `npx -w apps/web tsc --noEmit` passando com código 0.

### Etapa 2 - Internacionalização (3 Locales) e Scrollbar Escura Agnóstica de Tema
Status: concluido

- [x] Atualizar `apps/web/messages/pt-BR.json`:
  - [x] Adicionar em `nav`: `groupAdmin` (`"Administração"`), `groupCommunication` (`"Comunicação"`), `groupPersonal` (`"Meu espaço"`), `overview` (`"Visão geral"`), `documents` (`"Documentos"`), `mySchedules` (`"Minhas Escalas"`), `notifications` (`"Notificações"`), `poweredBy` (`"por One Elo"`), `planLocked` (`"Disponível em plano superior"`)
  - [x] Remover chaves obsoletas de grupos de `nav` sem uso na base (`groupModules`, `groupFuture`, `groupAccount`)
- [x] Atualizar `apps/web/messages/pt-PT.json`:
  - [x] Adicionar em `nav`: `groupAdmin` (`"Administração"`), `groupCommunication` (`"Comunicação"`), `groupPersonal` (`"O meu espaço"`), `overview` (`"Visão geral"`), `documents` (`"Documentos"`), `mySchedules` (`"Minhas Escalas"`), `notifications` (`"Notificações"`), `poweredBy` (`"por One Elo"`), `planLocked` (`"Disponível em plano superior"`)
  - [x] Remover chaves obsoletas de grupos de `nav` sem uso na base (`groupModules`, `groupFuture`, `groupAccount`)
- [x] Atualizar `apps/web/messages/en-US.json`:
  - [x] Adicionar em `nav`: `groupAdmin` (`"Administration"`), `groupCommunication` (`"Communication"`), `groupPersonal` (`"My Space"`), `overview` (`"Overview"`), `documents` (`"Documents"`), `mySchedules` (`"My Schedules"`), `notifications` (`"Notifications"`), `poweredBy` (`"by One Elo"`), `planLocked` (`"Available on a higher plan"`)
  - [x] Remover chaves obsoletas de grupos de `nav` sem uso na base (`groupModules`, `groupFuture`, `groupAccount`)
- [x] Atualizar `apps/web/src/app/globals.css`:
  - [x] Adicionar classe utilitária `.sidebar-scroll` com scrollbar fina (`5px`), track transparente, thumb translúcida (`rgba(255, 255, 255, 0.16)` e `:hover` `0.28`) e suporte Firefox (`scrollbar-width: thin`, `scrollbar-color: rgba(255, 255, 255, 0.18) transparent`)
- [x] Critério de validação da etapa: Paridade completa das chaves de `nav` nos 3 arquivos JSON validada (sem JSON inválido ou chave ausente) e `npx -w apps/web tsc --noEmit` sem erros.

### Etapa 3 - Refatoração da Sidebar (`sidebar.tsx`): Grupos Contextuais, Rodapé Compacto e Responsividade
Status: concluido

- [x] Refatorar `apps/web/src/components/app/sidebar.tsx`:
  - [x] Substituir a montagem inline de `navItems`/`basicNavItems` e `groupStart` pelo consumo de `buildSidebarGroups`, `getBasicLeadershipFlags`, `isNavHrefActive` e `isNavSectionActive` de `@/lib/sidebar-navigation`
  - [x] Remover ícones e estilos órfãos de placeholders removidos (`louvor`, `infantil`, `midia`, `groups`, `integrations`, `SOON_BADGE_CLASS`, `StatusBadge` se não mais usado) e incluir ícone de cadeado (`Lock`) e spinner de carregamento (`Loader2`) de `lucide-react`
  - [x] Otimizar hooks de escalas: `useMinhasEscalas` habilitado por `Boolean(user && hasLinkedMember)` e `useEscalasVisualizacao` habilitado apenas por `Boolean(user?.role === 'BASIC' && !basicHasScheduleLeadership && hasActiveMinistry)`
  - [x] Corrigir fallback de `openSections[item.href]` de `?? true` para `?? false`
  - [x] Implementar persistência do estado `collapsed` no `localStorage` (`oneelo.sidebar.collapsed`) com leitura segura SSR via `useSyncExternalStore` e derivação `effectiveCollapsed = collapsed && isDesktop` via `matchMedia('(min-width: 1024px)')`
  - [x] Atualizar cabeçalho da sidebar: traduzir `por One Elo` via `t('poweredBy')`, ocultar botão `<<` em mobile (`hidden lg:inline-flex`) e adicionar botão de fechar (`X`, `lg:hidden`, `aria-label={tCommon('close')}`) no drawer mobile
  - [x] Renderizar `NavGroupSpec[]` no `<nav>` com classes `.sidebar-scroll overflow-y-auto overflow-x-hidden overscroll-contain`: cabeçalhos discretos no modo expandido, divisores sutis (`border-t border-sidebar-border`) entre grupos no modo colapsado, flyout da seção colapsada renderizado como irmão do `<nav>` dentro do `<aside>` (preservando `lg:relative lg:z-40` e alinhado a `asideRect.width + 8`) e suporte visual a `item.lockedByPlan` (link direto com ícone `Lock` e `title`/`aria-label={t('planLocked')}`)
  - [x] Implementar fechamento por tecla `Escape` para `collapsedSectionOpen` e `localeOpen`
  - [x] Implementar o novo rodapé compacto (`relative`, ~62px expandido / pilha compacta de 3 ícones no colapsado):
    - [x] Card clicável `<Link href="/meu-perfil">` com `onClose`, destaque ativo quando `pathname === '/meu-perfil'`, `SidebarUserAvatar`, nome (`text-[13px] truncate`), subtítulo do papel (`text-[11px] truncate`), `title` completo e skeleton compacto quando `user === null`
    - [x] Botão compacto de idioma (`h-8 w-8`, `FlagIcon`, `aria-label`, `title`, `aria-expanded`, `aria-haspopup="menu"`) abrindo popover `w-52` ancorado no rodapé para cima (`bottom-full right-2 mb-2`) no expandido e à direita (`bottom-0 left-full ml-2 w-52`) no colapsado
    - [x] Botão icônico de Sair (`h-8 w-8`) preservando `id="logout-button"`, `disabled={loggingOut}`, `aria-label`/`title` dinâmico e troca do ícone por spinner durante `loggingOut`
- [x] Critério de validação da etapa: `npx -w apps/web tsc --noEmit` e `eslint` nos arquivos modificados passando com 0 erros.

### Etapa 4 - Alinhamentos Complementares (`Header` e `Painel Pessoal`)
Status: concluido

- [x] Atualizar `apps/web/src/components/app/header.tsx`:
  - [x] Exibir o título `"Visão Geral Financeira"` quando `pathname === '/financeiro'` e `user?.financePermission === 'FINANCE_VIEWER'`, mantendo `"Gerenciamento Financeiro"` para os demais papéis financeiros e `financeCanBootstrap`
- [x] Atualizar `apps/web/src/app/(dashboard)/personal-panel/page.tsx`:
  - [x] Condicionar o atalho rápido `/escalas` em `quickAccessItems` a `hasScheduleLeadership` (alinhando com o StatCard já existente e com a nova regra da sidebar para líderes `BASIC` sem escalas)
- [x] Confirmar que as 5 páginas `ComingSoon` em disco (`/grupos`, `/integracoes`, `/ministerios/{louvor,infantil,midia}`), `coming-soon.tsx` e `middleware.ts` permanecem intactas (sem regressão de rotas diretas)
- [x] Critério de validação da etapa: `npx -w apps/web tsc --noEmit` e `npm.cmd run build -w apps/web` passando sem erros.

### Etapa 5 - Validação Integrada, Testes, Documentação e Fechamento
Status: concluido

- [x] Executar bateria de testes unitários do frontend (`npx tsx --test apps/web/src/lib/sidebar-navigation.spec.ts apps/web/src/lib/brand-theme.spec.ts apps/web/src/lib/auth-redirect.spec.ts apps/web/src/lib/calendar-url-builder.spec.ts apps/web/src/lib/pwa-branding.spec.ts apps/web/src/lib/tenant-brand-cookie.spec.ts`)
- [x] Executar verificação de tipos, lint e build de produção (`npx -w apps/web tsc --noEmit`, `eslint` nos arquivos alterados, `npm.cmd run build -w apps/web`)
- [x] Realizar validação visual e funcional ponta a ponta:
  - [x] Desktop expandido (`1440×900`): grupos contextuais, ausência de `EM BREVE`, ausência de `Meu Perfil` duplicado na lista, rodapé compacto (`65px`), popover de idioma abrindo para cima sem corte (`x: 40..248`), troca de idioma `en-US`/`pt-BR`, fechamento via `Escape` e scrollbar `.sidebar-scroll`
  - [x] Desktop colapsado (`64px`): divisores entre grupos, flyout em `/membros` alinhado em `x = 72` acima do `FilterShell`, persistência em `localStorage` após reload e rodapé vertical com os 3 ícones (Avatar → `/meu-perfil`, Bandeira à direita em `x = 72`, Sair)
  - [x] Mobile (`390×844`): drawer sempre expandido (`256px`, mesmo após colapsar no desktop), botão `X` no cabeçalho (sem `<<`), clique no card do rodapé fechando o drawer e navegando para `/meu-perfil`, e popover de idioma sem corte (`scrollWidth = 390`)
  - [x] Perfis críticos: `ADMIN` com e sem membro (sem chamada a `/api/escalas/minhas`), `STAFF` sem financeiro, `BASIC` líder sem `usaEscalas` (sem `Escalas` na sidebar nem no Acesso Rápido), `BASIC` `FINANCE_VIEWER` (`Visão geral` + `Visão Geral Financeira` no Header) e `BASIC` sem ministério (sem cabeçalho redundante, ícone `personalPanel` e sem chamada a `/api/escalas/visualizacao`)
- [x] Atualizar `ai-context/frontend/navigation-rules.md` documentando os novos grupos contextuais, o rodapé clicável para `/meu-perfil`, a regra de `usaEscalas` para líderes `BASIC`, o rótulo `Visão geral` para `FINANCE_VIEWER` e a preparação `lockedByPlan` para `FT-025`
- [x] Atualizar `ai-context/backlog/refatoracao-sidebar-navegacao.md` marcando `IMP-012` como concluída
- [x] Atualizar `ai-context/backlog/README.md` refletindo a conclusão da `IMP-012`
- [x] Atualizar `ai-context/plans/refatoracao-sidebar-navegacao-plan.md` com todos os checkboxes `[x]` e `Status geral: concluido`
- [x] Atualizar `ai-context/plans/README.md` refletindo a conclusão do plano
- [x] Critério de validação da etapa: Testes unitários, lint nos arquivos modificados, typecheck e build de produção do `apps/web` aprovados, validação visual desktop/mobile concluída e documentação 100% sincronizada.

---

## 5. Critérios de Aceite Gerais

- [x] A sidebar organiza os itens em grupos contextuais (`GESTÃO`, `ADMINISTRAÇÃO`/`COMUNICAÇÃO`, `MEU ESPAÇO`), omitindo grupos vazios e omitindo o cabeçalho superior redundante para `BASIC` que só possui o bloco pessoal.
- [x] O grupo `EM BREVE` e os 3 subitens `comingSoon` de `Ministérios` não aparecem mais na sidebar, mantendo intactas as rotas legadas e o componente `ComingSoon` do ODS.
- [x] `Painel Pessoal` utiliza o ícone padronizado `personalPanel` em todos os perfis (`ADMIN`, `STAFF` e `BASIC`).
- [x] Líderes `BASIC` exclusivamente de ministérios com `usaEscalas = false` não veem o submenu administrativo `Escalas` na sidebar nem o atalho `/escalas` no Painel Pessoal, mas continuam vendo `Escalas` (`/escalas/visualizacao`) em `MEU ESPAÇO` caso participem de outro ministério com escalas.
- [x] Usuários `FINANCE_VIEWER` veem o 1º subitem de `Financeiro` como `Visão geral` e o título de `/financeiro` no `Header` como `Visão Geral Financeira`, enquanto `FINANCE_OPERATOR`, `FINANCE_APPROVER`, `FINANCE_MANAGER` e `financeCanBootstrap` mantêm `Gerenciar` / `Gerenciamento Financeiro`.
- [x] O helper puro `apps/web/src/lib/sidebar-navigation.ts` está coberto por testes unitários (`node:test`) para todos os perfis, detecção segura de rota ativa e contrato `lockedRoutes` / `lockedByPlan` pronto para a `FT-025`.
- [x] O rodapé compacto (~62px expandido) concentra card clicável para `/meu-perfil`, botão compacto de idioma (popover `w-52` para cima sem corte e fechável via `Escape`) e botão icônico de sair (`id="logout-button"`, spinner durante `loggingOut`), sem duplicar `Meu Perfil` na lista.
- [x] O modo colapsado desktop persiste em `localStorage`, mantém os flyouts acima do conteúdo da página (`lg:relative lg:z-40`), e o drawer mobile (`< lg`) sempre renderiza expandido com botão de fechamento `X`.
- [x] A scrollbar `.sidebar-scroll` apresenta visual escuro/translúcido discreto em todos os temas suportados e todas as novas chaves de navegação estão traduzidas em `pt-BR`, `pt-PT` e `en-US` preservando a grafia oficial `One Elo`.
