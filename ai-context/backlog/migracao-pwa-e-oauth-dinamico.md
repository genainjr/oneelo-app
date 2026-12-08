# Backlog - Migração Guiada de PWA Legado e Callback Dinâmico Google OAuth

### IMP-016 Aviso de Migração de Domínio no PWA Antigo (`oneelo.vercel.app`) e Callback Dinâmico Google OAuth

- **Prioridade**: alta (evita falha silenciosa no login Google de usuários que já instalaram o PWA antigo, evita push duplicado e elimina perda de contexto da igreja na transição de domínio)
- **Status**: implementado ([migracao-pwa-e-oauth-dinamico-plan.md](../plans/migracao-pwa-e-oauth-dinamico-plan.md))
- **Fase**: pós-ativação do domínio oficial `oneelo.com.br`
- **Categoria**: UX / autenticação / PWA / notificações / infraestrutura
- **Esforço estimado**: baixo

---

## 1. Contexto e Problemas Identificados

Com a ativação do domínio oficial **`https://oneelo.com.br`** (e atualização de `GOOGLE_OAUTH_CALLBACK_URL` para `https://oneelo.com.br/api/auth/oauth/google/callback`), usuários que já haviam instalado o **PWA anteriormente pelo endereço legado `oneelo.vercel.app`** ficam expostos a quatro problemas:

1. **Falha silenciosa no Login com Google:** ao abrir o PWA antigo (`oneelo.vercel.app`) e clicar em *"Entrar com Google"*, o cookie transitório `oneelo_oauth_state` é gravado no domínio `oneelo.vercel.app`, mas o Google retorna para `https://oneelo.com.br/api/auth/oauth/google/callback` — onde o cookie não existe, exibindo o erro genérico `"Fluxo de login Google expirado. Tente novamente."` sem orientar o usuário.
2. **Perda de identidade da igreja na migração:** o PWA antigo conhece qual é a igreja do usuário (`slug`, logo e tema em `localStorage` via `pwa-branding.ts`), mas ao acessar `oneelo.com.br` pela primeira vez o navegador ainda não possui esse cache.
3. **Notificações Push duplicadas na transição:** como a `PushSubscription` é vinculada à origem do Service Worker, manter a inscrição ativa em `oneelo.vercel.app` após migrar para `oneelo.com.br` gera notificações duplicadas (com uma delas reabrindo o domínio antigo).
4. **Fallbacks legados ainda apontando para `oneelo.vercel.app`:** vários pontos do código (`activation-link.ts`, `site-host.ts`, `request-origin.ts`, `robots.ts`, `sitemap.ts`, `join-link-card.tsx`, `configuracoes/site/page.tsx` e páginas `/[slug]/*`) ainda usam `https://oneelo.vercel.app` como fallback padrão de produção.

---

## 2. Escopo Funcional e Técnico Previsto

### 2.1. Aviso Não-Bloqueante de Migração Estritamente no Domínio Legado (`oneelo.vercel.app`)
- **Detecção restrita ao host legado:** exibir o banner **exclusivamente** quando `window.location.hostname` corresponder ao host legado configurado (`oneelo.vercel.app`, ou lista explícita em `NEXT_PUBLIC_LEGACY_APP_HOSTS`), e somente quando diferente do host canônico (`getCanonicalAppOrigin()`). **Nunca** exibir em domínios de staging/preview da Vercel (`*.vercel.app` que não estejam na lista de legado).
- **Não bloqueante durante a transição:** banner persistente (ou dispensável na sessão) visível tanto em contexto `standalone` (PWA) quanto em navegador comum, permitindo que líderes/voluntários continuem usando o app caso estejam no meio do culto.
- **Copy orientada à reinstalação limpa:**
  - *"O One Elo está de casa nova em **oneelo.com.br**. Toque abaixo para abrir na nova versão, adicione novamente à tela inicial e remova este atalho antigo."*
- **Construção inteligente da URL de destino (preservando contexto por tipo de rota):**
  - **Rota pública (`/`, `/[slug]`, `/[slug]/cadastro`, `/join/[slug]`, `/validar-carteirinha`):** preservar `pathname + search` apontando para `https://oneelo.com.br<pathname><search>`;
  - **Rota administrativa da plataforma (`/admin*`):** apontar para `https://oneelo.com.br/admin/login`;
  - **Rotas autenticadas ou `/login` da igreja:** ler `readCachedTenantPwa()` (`localStorage`/cookie) no domínio antigo e montar `https://oneelo.com.br/login?igreja=<slug>` (preservando `?redirect=<pathname>` quando aplicável, ou `/login` se não houver tenant em cache), garantindo logo e cores da igreja carregadas desde o primeiro acesso no domínio novo.
- **Abertura em navegador externo no PWA:** abrir o destino com `target="_blank" rel="noopener noreferrer"` (em gesto síncrono de clique para não ser bloqueado pelo popup blocker do Safari iOS), garantindo acesso ao menu nativo *"Adicionar à Tela de Início / Instalar aplicativo"*.

### 2.2. Desinscrição Automática do Push Legado ao Clicar em Migrar
- Ao clicar no CTA de migração para `oneelo.com.br`, executar limpeza **best-effort e não-bloqueante** da `PushSubscription` registrada em `oneelo.vercel.app` (evitando notificações duplicadas após o usuário ativar o push no novo PWA):
  - Reaproveitar a lógica de `apps/web/src/lib/push-notifications.ts` com resiliência para usuários logados **e** deslogados (ex.: na tela `/login`):
    1. Tentar revogar no backend (`DELETE /api/notifications/subscriptions` com o `endpoint` atual) em `try/catch` silencioso (tolerando `401` quando deslogado ou falha de rede);
    2. **Sempre** executar `subscription.unsubscribe()` localmente no `PushManager` do Service Worker legado — interrompendo imediatamente entregas antigas e garantindo limpeza natural no próximo ciclo de envio (`410 Gone`).
  - **Atenção iOS Safari:** nunca aguardar `await` de rede antes de abrir o link externo (disparar a limpeza sem travar a ação síncrona do clique, evitando bloqueio de popup no iOS).
  - Orientar no aviso que, após instalar/abrir em `oneelo.com.br`, o usuário deve reativar as notificações no novo app.

### 2.3. Callback Dinâmico Seguro no Login Google (`SocialAuthService` / `AuthController`)
- Considerando que `/api/:path*` no Next.js passa por `rewrites()` em `apps/web/next.config.ts` até o Render (e é excluído do `middleware.ts`), o `req.headers.host` recebido pelo NestJS é o host do Render (`*.onrender.com`) e não o domínio acessado pelo usuário.
- **Solução blindada em duas etapas:**
  1. **Resolução validada da origem no `GET /api/auth/oauth/google/start`:**
     - Inferir o origin de forma segura (`x-forwarded-host` + `x-forwarded-proto`, com fallback para a origem do header `Referer` — sempre presente no `/start` vindo de `/login` ou `/activate/:token` — ou via Route Handler fino no Next.js) e validar **estritamente** contra allowlist explícita derivada de `CORS_ORIGIN` (sem wildcard `*.vercel.app` aberto), caindo para `GOOGLE_OAUTH_CALLBACK_URL` se o host não estiver autorizado.
  2. **Assinatura do `callbackUrl` dentro do `OAuthStatePayload` (JWT do `state`):**
     - Persistir o `callbackUrl` validado no payload assinado do `state` (`OAuthStatePayload` em `social-auth.service.ts`) no momento do `/start`;
     - No `GET /api/auth/oauth/google/callback`, passar `statePayload.callbackUrl` diretamente para `fetchGoogleProfile(code, callbackUrl)` na troca do authorization code com o Google — eliminando qualquer risco de `redirect_uri_mismatch` entre hops do proxy Vercel → Render.
- **Pré-requisitos de operação e DNS:**
  - Manter todas as origens da allowlist registradas em **URIs de redirecionamento autorizados** no Google Cloud Console (ex.: `https://oneelo.com.br/api/auth/oauth/google/callback` e, durante a janela de transição, `https://oneelo.vercel.app/api/auth/oauth/google/callback`);
  - Manter `www.oneelo.com.br` redirecionando para `oneelo.com.br` na Vercel para não fragmentar cookies, sessão, PWA e OAuth em dois domínios oficiais.

### 2.4. Proteção SEO (`X-Robots-Tag: noindex`) e Limpeza de Fallbacks Legados
- **SEO anti-duplicidade em `*.vercel.app`:** configurar `X-Robots-Tag: noindex, nofollow` via `async headers()` em `apps/web/next.config.ts` com `has: [{ type: 'host', value: '.*\\.vercel\\.app' }]`, garantindo cobertura em 100% das rotas (inclusive públicas) na edge da Vercel sem depender de múltiplos `return` no `middleware.ts`.
- **Atualização de fallbacks padrão para `https://oneelo.com.br`:** substituir os fallbacks hardcoded antigos de `'https://oneelo.vercel.app'` em `activation-link.ts`, `site-host.ts`, `request-origin.ts`, `robots.ts`, `sitemap.ts`, `join-link-card.tsx`, `configuracoes/site/page.tsx` e páginas `/[slug]/*` por `'https://oneelo.com.br'` (mantendo `oneelo.vercel.app` apenas em `DEFAULT_SYSTEM_HOSTS` e na lista de hosts legados).

---

## 3. Impacto Esperado

- Elimina imediatamente o erro `"Fluxo de login Google expirado"` para usuários em transição entre `oneelo.vercel.app` e `oneelo.com.br`, sem risco de `redirect_uri_mismatch` atrás do proxy Vercel → Render.
- Conduz membros e líderes com PWA antigo a migrarem com 1 toque para `https://oneelo.com.br` preservando a identidade visual da igreja e cancelando automaticamente o Push legado para evitar notificações duplicadas.
- Evita indexação duplicada de `*.vercel.app` no Google e remove fallbacks antigos que ainda geravam URLs apontando para o domínio legado.

---

## Referências Relacionadas

- **Plano de Desenvolvimento Oficial:** [migracao-pwa-e-oauth-dinamico-plan.md](../plans/migracao-pwa-e-oauth-dinamico-plan.md)
- **Login Social com OAuth:** [social-oauth-login.md](social-oauth-login.md)
- **Experiência PWA por Tenant:** [tenant-branded-experience.md](tenant-branded-experience.md)
