# Regras de Navegacao e Sidebar

Este documento define o comportamento esperado de navegacao por perfil no frontend.

---

## Principios

- O backend continua sendo a fonte de verdade de autorizacao.
- O frontend deve esconder rotas e acoes que o usuario nao pode executar.
- Rotas bloqueadas por perfil devem redirecionar antes de renderizar conteudo sensivel.
- A sidebar deve iniciar com secoes internas recolhidas por padrao.

---

## Rotas por Perfil

### Rotas públicas comerciais e primeiro acesso

- `/` (Landing Page comercial SEO com âncoras `#features`, `#pricing`, `#faq`, `#contact`), `/signup` (auto-cadastro self-service no plano `GRATUITO`), `/terms` e `/privacy` (conformidade LGPD), além dos redirecionamentos permanentes legados (`/comecar` → `/signup`, `/termos` → `/terms`, `/privacidade` → `/privacy`), `/robots.txt` e `/sitemap.xml`, são públicos em `PUBLIC_PATHS` do `middleware.ts` e aplicam a identidade institucional clara + Azul oficial **One Elo** (`#0f2f73`).
- `/login` (quando acessado direto pelo One Elo, sem `?igreja=`), `/login/social-link` e o fallback sem tenant de `/activate/:token` seguem o mesmo layout claro institucional (`bg-slate-50` + card branco + Azul `#0f2f73`), enquanto o login/ativação identificados por igreja preservam o portal escuro do tenant (`public-site-root`).
- `/join/:slug`, `/:slug/cadastro` e `/validar-carteirinha/:id` permanecem públicos em todos os planos; quando `hasPublicSite === false` (`GRATUITO`), `/[slug]` retorna `404` e tanto `PublicJoinClient` (`/[slug]/cadastro`) quanto `LoginClient` (`/login?igreja=[slug]`) ocultam o link *"Voltar para o site"*.
- `/activate/:token` e publico e oferece ativacao por senha ou Google.
- `/login/social-link` e publico e concentra confirmacao de vinculo e mensagens de erro do OAuth.
- `/login` permite escolher e-mail ou telefone e preserva o login Google. No telefone, o idioma define o pais inicial, o usuario pode selecionar outro pais e a interface envia E.164 sem exigir digitacao manual do DDI.
- Com `NEXT_PUBLIC_ONBOARDING_ENABLED=true`, qualquer usuario do tenant com `onboardingCompletedAt = null` deve ir para `/onboarding` depois da ativacao ou login e antes do destino do perfil.
- Com a flag ausente ou igual a `false`, todos seguem diretamente para o destino normal do perfil e o acesso direto a `/onboarding` tambem redireciona para esse destino.
- `/onboarding` e autenticado, isolado do layout do dashboard e nao exibe sidebar ou header global.
- A conclusao grava `onboardingCompletedAt` e direciona obrigatoriamente para `/meu-perfil` para revisao cadastral.
- Instalacao PWA e notificacoes sao opcionais fora do iOS. No Safari do iOS, a abertura pelo atalho instalado e obrigatoria para continuar.

### ADMIN

Pode acessar a experiencia administrativa e pessoal do tenant (destino padrao pos-login e abertura do PWA: sempre `/dashboard`, salvo `?redirect=` explicito; acesso a `/personal-panel` permitido apenas quando possuir `Membro` vinculado):

- Topo: `/dashboard` (1º item em qualquer caso, com KPIs institucionais da igreja)
- Grupo `GESTÃO`: `/membros`, `/ministerios` (sem placeholders `comingSoon`), `/escalas`, `/agenda`, `/financeiro` (quando `financePermission || financeCanBootstrap`, ou link direto com cadeado `lockedByPlan` na futura `FT-025`), `/documentos`
- Grupo `ADMINISTRAÇÃO`: `/configuracoes/notificacoes`, `/configuracoes/site`, `/configuracoes`
- Grupo `MEU ESPAÇO` (exibido somente quando `Boolean(user?.membro?.id)`): `/personal-panel` (com dados pessoais e de lideranca escopados via `?scope=personal`; contas sem membro vinculado sao redirecionadas para `/dashboard`), `/minhas-escalas` (quando `minhasEscalas.length > 0`), `/minhas-contribuicoes` (sempre que o modulo financeiro estiver liberado no plano, independente de o PIX estar ativo ou nao)
- Rodape clicavel: `/meu-perfil` (card do usuario com avatar, nome e papel traduzido — nao duplicado na lista de navegacao).

### STAFF

Pode acessar a operacao global e pessoal do tenant (destino padrao pos-login e abertura do PWA: sempre `/dashboard`, salvo `?redirect=` explicito; acesso a `/personal-panel` permitido apenas quando possuir `Membro` vinculado):

- Topo: `/dashboard`
- Grupo `GESTÃO`: `/membros`, `/ministerios`, `/escalas`, `/agenda`, `/financeiro` (somente se possuir `financePermission` ativa e nao bloqueado pelo plano; `financeCanBootstrap` e exclusivo de `ADMIN`), `/documentos`
- Grupo `ADMINISTRAÇÃO`: `/configuracoes/notificacoes`, `/configuracoes/site` (`Configurações` `/configuracoes` sempre oculto)
- Grupo `MEU ESPAÇO` (exibido somente quando `Boolean(user?.membro?.id)`): `/personal-panel`, `/minhas-escalas` (quando `minhasEscalas.length > 0`), `/minhas-contribuicoes` (quando `/financeiro` nao bloqueado pelo plano, independente de `pixEnabled`)
- Rodape clicavel: `/meu-perfil`.

Nao deve acessar areas exclusivas de `ADMIN`, como configuracoes sensiveis quando assim definido.

### BASIC comum

Fluxo principal:

- depois do onboarding, login deve cair em `/personal-panel`;
- pode acessar `/personal-panel` (icone padronizado `personalPanel` em todos os perfis);
- pode acessar `/minhas-escalas` (quando possuir escalas atribuidas) e `/escalas/visualizacao` (quando participar de ministerio com escalas);
- pode acessar `/agenda/visualizacao`;
- pode acessar `/minhas-contribuicoes` (quando `/financeiro` nao bloqueado pelo plano, mesmo que a igreja nao utilize PIX);
- pode acessar `/meu-perfil` (pelo card clicavel do rodape) e alterar a propria senha;
- quando possuir apenas o bloco pessoal (sem lideranca ministerial nem `financePermission`), o cabecalho redundante `MEU ESPAÇO` e omitido no topo da sidebar;
- quando possuir `financePermission` ativa, recebe o grupo `GESTÃO` separado com `Financeiro` (rotulando `/financeiro` como `Visão geral` na sidebar e `Visão Geral Financeira` no `Header` para `FINANCE_VIEWER`, ou `Gerenciar` / `Gerenciamento Financeiro` nos demais papeis financeiros).

Nao deve acessar:

- `/dashboard`
- `/membros`
- `/ministerios`
- `/escalas` administrativa
- `/configuracoes`
- `/financeiro` (exceto quando possuir `financePermission` ativa)
- `/grupos`
- `/integracoes`

### BASIC lider/co-lider

Recebe separacao contextual clara em `MEU ESPAÇO` + `GESTÃO` + `COMUNICAÇÃO`:

- `MEU ESPAÇO`: `/personal-panel`, `/minhas-escalas` (se houver), `/escalas/visualizacao` (se `!basicHasScheduleLeadership && hasSchedulesView`, isto e, lidera apenas ministerio sem escalas mas participa de outro ministerio com escalas), `/minhas-contribuicoes` (se `pixEnabled`);
- `GESTÃO`: `/membros/visualizacao`, `/ministerios` (`/ministerios` e `/ministerios/visualizacao`), `/escalas` (`/escalas` e `/escalas/visualizacao` — **somente quando `basicHasScheduleLeadership === true`**, ou seja, lidera/co-lidera ao menos 1 ministerio ativo com `ministerio.usaEscalas === true`; a mesma regra condiciona o atalho `/escalas` em `personal-panel/page.tsx`), `/agenda` (`/agenda` e `/agenda/visualizacao`), e `/financeiro` (se possuir `financePermission`);
- `COMUNICAÇÃO`: `/configuracoes/notificacoes`.

Ele nao deve ver dados de ministerios que nao lidera/co-lidera.

### SUPER_ADMIN

Usa a area `/admin`.

- `/admin/login`
- `/admin`
- rotas administrativas de tenants.

Nao deve ser direcionado para o dashboard operacional do tenant.

---

## Sidebar

Regras (implementadas em `apps/web/src/lib/sidebar-navigation.ts` e `apps/web/src/components/app/sidebar.tsx` — `IMP-012`):

- Construcao da arvore de grupos e deteccao de rota ativa centralizadas no helper puro `buildSidebarGroups` / `isNavHrefActive` / `isNavSectionActive` (testado em `sidebar-navigation.spec.ts`).
- Secoes com filhos iniciam fechadas por padrao (`openSections[item.href] ?? false`); o usuario pode expandir/recolher manualmente.
- No desktop (`>= 1024px`), o modo colapsado (`w-16`) persiste em `localStorage` (`oneelo.sidebar.collapsed`), exibe divisores sutis entre grupos e abre flyouts laterais flutuantes como irmaos do `<nav>` (acima do `FilterShell`, preservando `lg:relative lg:z-40`, alinhados a `asideRect.width + 8`, fechaveis via `Escape` ou clique externo).
- No mobile (`< 1024px`), o drawer renderiza sempre expandido (`effectiveCollapsed = collapsed && isDesktop`), oculta o botao `<<` e exibe botao de fechar `X`.
- Placeholders `EM BREVE` (`/grupos`, `/integracoes` e subitens `Louvor`/`Infantil`/`Midia`) nao sao listados na sidebar (embora suas paginas legadas e `ComingSoon` permaneçam intactas em disco).
- O rodape compacto (~62px expandido / pilha de 3 icones no colapsado) reune o card clicavel do usuario para `/meu-perfil` (eliminando duplicidade na lista), o seletor compacto de idioma (popover `w-52` abrindo para cima no expandido e a direita no colapsado, fechavel via `Escape`) e o botao iconico de sair (`#logout-button`, com spinner durante `loggingOut`).
- A lista usa `.sidebar-scroll` (scrollbar escura/translucida agnostica de tema) e labels de roles/navegacao sao 100% internacionalizados (`pt-BR`, `pt-PT`, `en-US`), preservando a grafia oficial `One Elo`.
- Governanca de planos (`FT-025` — implementado): `sidebar.tsx` deriva `lockedRoutes` (`/financeiro`, `/configuracoes/site`, `/documentos`) a partir de `user?.tenant?.planCapabilities` e entrega a `buildSidebarGroups`. `lockedRoutes` tem precedencia antes de `financePermission`/`financeCanBootstrap`: para `ADMIN`, renderiza link direto sem filhos com `lockedByPlan: true` e icone de cadeado abrindo `<PlanUpgradeGate />`; para `STAFF`/`BASIC`, omite o item da sidebar (incluindo `/minhas-contribuicoes` quando `/financeiro` estiver bloqueado) e, em acesso direto por URL (`/financeiro/*`, `/configuracoes/site`, `/documentos`), renderiza `<PlanRestrictedNotice />` neutro sem disparar fetches bloqueados nem CTA comercial.

Menu BASIC comum (sem lideranca nem financeiro — sem cabecalho redundante):

```txt
Painel Pessoal
Minhas Escalas (se houver)
Escalas (/escalas/visualizacao, se houver)
Agenda (/agenda/visualizacao)
Contribuições (se pixEnabled)
[Rodapé: Card do Usuário -> /meu-perfil | Idioma | Sair]
```

Menu BASIC lider/co-lider (com `usaEscalas = true`):

```txt
MEU ESPAÇO
  Painel Pessoal
  Minhas Escalas (se houver)
  Contribuições (se pixEnabled)
GESTÃO
  Membros (/membros/visualizacao)
  Ministérios (Gerenciar, Visualização)
  Escalas (Gerenciar, Visualização)   # omitido se usaEscalas = false em todos os ministérios liderados
  Agenda (Gerenciar, Visualização)
  Financeiro (Visão geral|Gerenciar, Visualização, Exportação)  # se financePermission
COMUNICAÇÃO
  Notificações
[Rodapé: Card do Usuário -> /meu-perfil | Idioma | Sair]
```

Menu ADMIN / STAFF:

```txt
Dashboard
GESTÃO
  Membros (Gerenciar, Visualização, Exportação)
  Ministérios (Gerenciar, Visualização, Exportação)
  Escalas (Gerenciar, Visualização, Exportação)
  Agenda (Gerenciar, Visualização, Exportação)
  Financeiro (Visão geral|Gerenciar, Visualização, Exportação)  # ou lockedByPlan (ADMIN)
  Documentos
ADMINISTRAÇÃO
  Notificações
  Site da Comunidade
  Plano & Assinatura (exclusivo ADMIN — `/configuracoes/assinatura`)
  Configurações (exclusivo ADMIN)
MEU ESPAÇO (somente se membro vinculado)
  Painel Pessoal
  Minhas Escalas (se houver)
  Contribuições (se pixEnabled)
[Rodapé: Card do Usuário -> /meu-perfil | Idioma | Sair]
```

---

## Middleware

O middleware do Next.js deve aplicar bloqueios basicos por cookie/role para UX e reducao de exposicao visual.

O redirecionamento por onboarding usa o usuario devolvido pelo login/ativacao e tambem uma consulta autenticada a `/api/auth/me` no layout autenticado, pois o cookie JWT nao carrega `onboardingCompletedAt`.

`/onboarding` nao deve usar a sidebar nem aparecer no menu. A conclusao so deve gravar `onboardingCompletedAt` no ultimo passo do fluxo.

Ele nao substitui:

- `JwtAuthGuard`;
- `RolesGuard`;
- validacoes de service;
- `AuthorizationService`.

### Regra especial: Financeiro

O item `/financeiro` nao deve ser decidido apenas por `User.role`.

Visibilidade:

- mostrar para usuarios com `financePermission` ativa;
- mostrar para `ADMIN` somente quando o tenant estiver no bootstrap inicial sem `FINANCE_MANAGER`;
- ocultar para usuarios sem permissao financeira.

Acesso direto:

- o middleware nao deve bloquear `/financeiro` apenas por `Role.BASIC`, pois um usuario `BASIC` pode ter permissao financeira especifica;
- a pagina e o backend devem consultar `/api/financeiro/permissions/me` e bloquear quando nao houver permissao financeira.

---

## Referencias

- `apps/web/src/components/app/sidebar.tsx`
- `apps/web/src/middleware.ts`
- `ai-context/backlog/permissions-matrix.md`
