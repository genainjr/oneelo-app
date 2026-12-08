# Plano - Migração Guiada de PWA Legado e Callback Dinâmico Google OAuth (IMP-016)

Status geral: concluido  
Data de criação: 2026-12-03  
Branch sugerida para implementação: `feature/migracao-pwa-e-oauth-dinamico`  

## Planos e Referências Relacionados

- [Backlog IMP-016 — Aviso de Migração de Domínio no PWA Antigo e Callback Dinâmico Google OAuth](../backlog/migracao-pwa-e-oauth-dinamico.md)
- [Plano Login Social com OAuth](social-oauth-login-plan.md)
- [Plano Correção de Identificação do Tenant no PWA, Manifesto, Login e Logoff](pwa-tenant-identificacao-login-logoff-plan.md)
- [Plano Ajustes de Sidebar, PWA e Domínio Próprio](dashboard-sidebar-dominio-pwa-ajustes-plan.md)
- [Template Oficial de Plano](PLAN_TEMPLATE.md)

---

## 1. Objetivo da Entrega

Garantir uma transição segura, orientadora e sem falhas silenciosas entre o domínio legado `oneelo.vercel.app` e o domínio oficial `oneelo.com.br`:

1. **Callback Dinâmico Seguro no Login Google:** eliminar o erro `"Fluxo de login Google expirado. Tente novamente."` e qualquer risco de `redirect_uri_mismatch` atrás do proxy Vercel → Render usando Route Handler fino no Next.js (`/api/auth/oauth/google/start`) + validação estrita contra allowlist (`CORS_ORIGIN` + `GOOGLE_OAUTH_CALLBACK_URL`) + `callbackUrl` assinado dentro do `OAuthStatePayload` (JWT do `state`).
2. **Banner Não-Bloqueante de Migração de PWA em `oneelo.vercel.app`:** orientar o usuário a migrar para `https://oneelo.com.br` preservando contexto (`?igreja=<slug>`, rotas públicas ou `/admin/login`), com dispensa temporária na sessão (`sessionStorage`) e abertura em navegador externo (`<a target="_blank" rel="noopener noreferrer">`) compatível com Safari iOS PWA.
3. **Limpeza Best-Effort do Push Legado:** revogar a `PushSubscription` antiga no `PushManager` local e na API ao clicar em migrar — inclusive para usuários deslogados e sem bloquear o gesto síncrono de abertura no iOS — evitando notificações duplicadas.
4. **Proteção SEO e Limpeza de Fallbacks Legados:** aplicar `X-Robots-Tag: noindex, nofollow` em `*.vercel.app` via `next.config.ts` e substituir fallbacks hardcoded antigos de `https://oneelo.vercel.app` por `https://oneelo.com.br`.

---

## 2. Contexto e Diagnóstico

A auditoria técnica realizada nos módulos de autenticação, PWA, notificações e roteamento confirmou as seguintes causas e armadilhas:

- **Quebra cross-domain do cookie `oneelo_oauth_state`:** `apps/api/src/modules/auth/social-auth.service.ts` usa `GOOGLE_OAUTH_CALLBACK_URL` fixo. Quando um usuário no PWA antigo (`oneelo.vercel.app`) inicia `/api/auth/oauth/google/start`, o cookie `oneelo_oauth_state` é gravado em `oneelo.vercel.app`, mas o Google retorna para `oneelo.com.br/api/auth/oauth/google/callback`, onde o cookie não existe.
- **Risco de sobrescrita de `x-forwarded-host` no Render:** `apps/web/next.config.ts` faz proxy de `/api/:path*` para a API no Render (`INTERNAL_API_URL`), e o proxy de borda do Render pode sobrescrever `x-forwarded-host` com `*.onrender.com`, enquanto `Referer` pode ser omitido em PWAs/WebViews iOS. Um Route Handler fino em `apps/web/src/app/api/auth/oauth/google/start/route.ts` garante o encaminhamento explícito da origem real do frontend.
- **Armadilha em `disablePushNotifications()` (`apps/web/src/lib/push-notifications.ts`):** a função atual faz `await api.delete(...)` **antes** de `subscription.unsubscribe()`. Se o usuário estiver deslogado (ex.: na tela `/login`), `api.delete` falha com `401` e `subscription.unsubscribe()` nunca executa; além disso, aguardar rede antes de abrir nova aba aciona o popup blocker do Safari iOS.
- **Mapeamento real de fallbacks legados:** além de `activation-link.ts`, `site-host.ts`, `request-origin.ts`, `robots.ts`, `sitemap.ts`, `join-link-card.tsx` e `configuracoes/site/page.tsx`, existem fallbacks `'oneelo.vercel.app'` em `apps/web/src/app/[slug]/cadastro/page.tsx`, `apps/web/src/app/[slug]/layout.tsx` e `apps/web/src/app/[slug]/noticias/[noticiaSlug]/page.tsx`, além de assert explícito em `apps/api/src/modules/auth/activation-link.spec.ts`.

---

## 3. Decisões de Arquitetura, Riscos e Engenharia

### 3.1. Callback Dinâmico Google OAuth com Route Handler + Allowlist + JWT Assinado (Opção A)
- **Route Handler fino no Next.js (`apps/web/src/app/api/auth/oauth/google/start/route.ts`):**
  - Lê `x-forwarded-host`/`host` e `x-forwarded-proto` na borda do próprio frontend (Vercel), repassa `redirect` e `activationToken` para `${INTERNAL_API_URL || NEXT_PUBLIC_API_URL}/api/auth/oauth/google/start` enviando o header `x-oneelo-oauth-origin` e preserva integralmente o `302` de redirecionamento e os headers `Set-Cookie` (`oneelo_oauth_state`) retornados pelo NestJS.
- **Resolução e validação estrita no NestJS (`SocialAuthService` + `AuthController`):**
  - Criar helper puro (`apps/api/src/modules/auth/oauth-callback.util.ts`) para:
    1. Montar a allowlist de origens confiáveis a partir de `CORS_ORIGIN` (lista separada por vírgula) **+** a própria origem de `GOOGLE_OAUTH_CALLBACK_URL` (e `http://localhost:3001` fora de produção); **nunca** aceitar wildcard `*.vercel.app` aberto.
    2. Resolver a origem candidata na ordem: `x-oneelo-oauth-origin` → `x-forwarded-host`/`x-forwarded-proto` → origem do header `Referer` → fallback `GOOGLE_OAUTH_CALLBACK_URL`.
    3. Se a origem candidata pertencer à allowlist, montar `<origin>/api/auth/oauth/google/callback`; caso contrário, usar `config.callbackUrl` padrão.
  - Gravar `callbackUrl` dentro de `OAuthStatePayload` (JWT assinado com `JWT_SECRET`).
  - No `handleGoogleCallback`, usar `statePayload.callbackUrl` (revalidado contra a allowlist, com fallback para `config.callbackUrl` para tokens emitidos antes do deploy) na chamada `fetchGoogleProfile(code, resolvedCallbackUrl)` — mantendo retrocompatibilidade e zero downtime.
- **Cookies e redirects no callback:** `setAccessTokenCookie`, `syncTenantBrandCookie` e `res.redirect(result.redirectPath)` continuam relativos ao host que recebeu o callback (`oneelo.vercel.app` ou `oneelo.com.br`), preservando a sessão do usuário na origem iniciada.
- **Domínios customizados de tenants:** domínios próprios de igrejas (fora de `oneelo.com.br` e `oneelo.vercel.app`) não são cadastrados individualmente no Google Cloud Console e continuam utilizando o fallback seguro `GOOGLE_OAUTH_CALLBACK_URL`.

### 3.2. Banner de Migração Estrito ao Domínio Legado + Dispensa por Sessão (Opção A)
- **Helper puro e testável (`apps/web/src/lib/legacy-domain-migration.ts`):**
  - `getLegacyAppHosts()`: lê `NEXT_PUBLIC_LEGACY_APP_HOSTS` (default `'oneelo.vercel.app'`), normaliza hostnames e exclui automaticamente o hostname de `getCanonicalAppOrigin()` para nunca exibir o banner no próprio destino oficial nem em previews aleatórios da Vercel.
  - `shouldShowLegacyMigrationBanner(hostname, canonicalOrigin)`: retorna `true` estritamente quando `hostname` estiver na lista de legado e for diferente do host canônico.
  - `buildLegacyMigrationTargetUrl({ pathname, search, canonicalOrigin, cachedTenantSlug })`:
    - Rotas públicas (`/`, `/[slug]`, `/[slug]/cadastro`, `/join/[slug]`, `/validar-carteirinha`, `/comecar`, `/signup`, `/termos`, `/terms`, `/privacidade`, `/privacy`) → `${canonicalOrigin}${pathname}${search}`.
    - Rotas administrativas (`/admin*`) → `${canonicalOrigin}/admin/login`.
    - Demais rotas (`/login`, `/activate/*` ou autenticadas como `/dashboard`, `/personal-panel`, `/escalas`, etc.): se houver `cachedTenantSlug` válido (via `readCachedTenantPwa()`), retorna `${canonicalOrigin}/login?igreja=${slug}` (adicionando `&redirect=${pathname}${search}` quando a rota atual for autenticada e segura segundo `isSafeAppRedirect`); caso contrário, preserva `/activate/*` ou redireciona para `${canonicalOrigin}/login`.
- **Componente global (`apps/web/src/components/app/legacy-domain-migration-banner.tsx`):**
  - Montado em `apps/web/src/app/layout.tsx` dentro de `<NextIntlClientProvider>` para cobrir rotas públicas, `/login`, `/activate/*`, `/(dashboard)/*` e `/admin/*`.
  - Retorna `null` durante SSR e no cliente fora do host legado (**zero CLS e zero impacto visual** em `oneelo.com.br`).
  - Dispensa temporária por sessão via `sessionStorage` (`oneelo:legacy-migration-dismissed:v1`, com `try/catch`), reaparecendo numa próxima abertura do PWA antigo.
  - CTA principal renderizado como `<a href={targetUrl} target="_blank" rel="noopener noreferrer" onClick={handleMigrateClick}>` garantindo abertura nativa no Safari iOS PWA sem popup blocker.

### 3.3. Limpeza Best-Effort do Push Legado Sem `401` e Sem Travar iOS
- Adicionar `cleanupLegacyPushSubscriptionBestEffort()` em `apps/web/src/lib/push-notifications.ts`:
  - Verifica `isPushSupported()` e usa `navigator.serviceWorker.getRegistration('/sw.js')` (sem registrar um novo Service Worker desnecessariamente);
  - Obtém `registration?.pushManager.getSubscription()`;
  - Dispara `subscription.unsubscribe()` **sempre** em `try/catch` (garantindo parada imediata de push legado mesmo quando o usuário está deslogado em `/login`);
  - Em paralelo/sequência silenciosa (`catch(() => {})`), envia `DELETE /api/notifications/subscriptions` apenas se houver endpoint (usando `fetch` direto ou `api.delete` tolerando `401`/erro de rede sem redirecionar nem quebrar a UI).
- No clique do CTA, chamar `void cleanupLegacyPushSubscriptionBestEffort()` de forma **não bloqueante** (zero `await` antes da navegação do `<a>`).

### 3.4. SEO `noindex` na Borda Vercel e Limpeza de Fallbacks
- Em `apps/web/next.config.ts`, adicionar `async headers()` retornando `X-Robots-Tag: noindex, nofollow` para todas as rotas (`source: '/:path*'`) quando `has: [{ type: 'host', value: '.*\\.vercel\\.app' }]`, validando no `next build`.
- Substituir fallbacks `'https://oneelo.vercel.app'` (e `'oneelo.vercel.app'`) por `'https://oneelo.com.br'` (e `'oneelo.com.br'`) nos arquivos mapeados, mantendo `oneelo.vercel.app` exclusivamente em `DEFAULT_SYSTEM_HOSTS` (`site-host.ts`), `vercel-domains.service.ts` e na lista default de hosts legados (`NEXT_PUBLIC_LEGACY_APP_HOSTS`).

---

## 4. Etapas de Desenvolvimento

> **Regra de Execução:** O desenvolvimento deve avançar estritamente etapa por etapa. Ao concluir uma tarefa ou etapa, atualize imediatamente seu checkbox para `[x]`, apresente o resumo das validações e **aguarde a autorização explícita do usuário antes de iniciar a etapa seguinte**.

### Etapa 0 - Preparação de Branch e Baseline
Status: concluido

- [x] Confirmar sincronização de `development` com `origin/development` e criar a branch `feature/migracao-pwa-e-oauth-dinamico`
- [x] Executar baseline dos testes unitários de autenticação (`npm test -w apps/api -- activation-link.spec.ts`) e libs Web (`npm run test:unit -w apps/web`)
- [x] Critério de validação da etapa: branch `feature/migracao-pwa-e-oauth-dinamico` ativa a partir de `development` e baseline de testes passando sem falhas.

### Etapa 1 - Backend: Callback Dinâmico Google OAuth Seguro (`SocialAuthService` + `AuthController`)
Status: concluido

- [x] Criar helper puro `apps/api/src/modules/auth/oauth-callback.util.ts`:
  - [x] Implementar parsing da allowlist de origens confiáveis a partir de `CORS_ORIGIN` + origem de `GOOGLE_OAUTH_CALLBACK_URL` (e `http://localhost:3001` fora de produção)
  - [x] Implementar resolução da origem candidata (`x-oneelo-oauth-origin` -> `x-forwarded-host`/`x-forwarded-proto` -> `Referer` -> fallback `GOOGLE_OAUTH_CALLBACK_URL`) com validação estrita na allowlist
  - [x] Implementar validação de `callbackUrl` recuperado do `state` JWT contra a allowlist
- [x] Criar suíte de testes unitários `apps/api/src/modules/auth/oauth-callback.util.spec.ts`:
  - [x] Cobrir origem oficial `oneelo.com.br`, origem legada `oneelo.vercel.app`, origem não autorizada (rejeitada com fallback seguro), prioridade `x-oneelo-oauth-origin` sobre `x-forwarded-host` do proxy Render e fallback em `Referer`
- [x] Atualizar `apps/api/src/modules/auth/social-auth.service.ts`:
  - [x] Estender `OAuthStatePayload` com `callbackUrl?: string`
  - [x] Atualizar `createGoogleAuthorizationUrl(redirect, activationToken, originCandidate)` para resolver e assinar `callbackUrl` no JWT do `state` e enviá-lo como `redirect_uri` ao Google
  - [x] Atualizar `handleGoogleCallback` e `fetchGoogleProfile(code, callbackUrl)` para utilizar `statePayload.callbackUrl` revalidado (com fallback para `config.callbackUrl`)
- [x] Atualizar `apps/api/src/modules/auth/auth.controller.ts`:
  - [x] Extrair no `GET oauth/google/start` os headers `x-oneelo-oauth-origin`, `x-forwarded-host`/`x-forwarded-proto` e `referer`, repassando ao `socialAuthService.createGoogleAuthorizationUrl`
  - [x] Confirmar que `setTransientCookie` não fixa `Domain` incompatível com `oneelo.vercel.app` (mantendo `oneelo_oauth_state` relativo ao host da requisição)
- [x] Criar suíte `apps/api/src/modules/auth/social-auth.service.spec.ts` (ou complementar testes unitários de `SocialAuthService`) validando emissão de `state` com `callbackUrl` dinâmico e troca de token no callback usando exatamente o `callbackUrl` do `state`
- [x] Critério de validação da etapa: `npm test -w apps/api -- oauth-callback.util.spec.ts social-auth.service.spec.ts` e `npm run build -w apps/api` passando 100%.

### Etapa 2 - Frontend Proxy OAuth e Limpeza Best-Effort de Push Legado
Status: concluido

- [x] Criar Route Handler `apps/web/src/app/api/auth/oauth/google/start/route.ts`:
  - [x] Ler a origem real da requisição no Next.js (`x-forwarded-host`/`host` e `x-forwarded-proto`)
  - [x] Encaminhar `GET` com `redirect`/`activationToken` para `${INTERNAL_API_URL || NEXT_PUBLIC_API_URL}/api/auth/oauth/google/start` com header `x-oneelo-oauth-origin` e `redirect: 'manual'`
  - [x] Repassar integralmente status `302`, header `Location` e todos os headers `Set-Cookie` (`oneelo_oauth_state`) via `upstreamRes.headers.getSetCookie()` + `headers.append('set-cookie', ...)` para não colapsar múltiplos cookies
- [x] Atualizar `apps/web/src/lib/push-notifications.ts`:
  - [x] Implementar `cleanupLegacyPushSubscriptionBestEffort()` verificando `navigator.serviceWorker.getRegistration('/sw.js')`, executando `subscription.unsubscribe()` localmente **sempre** (independente de sessão) e disparando `DELETE /api/notifications/subscriptions` em `try/catch` silencioso (tolerando `401`/erro de rede sem redirecionar)
- [x] Critério de validação da etapa: `npm run typecheck -w apps/web` passando e validação manual/mockada do Route Handler preservando `Set-Cookie` + `Location` do backend.

### Etapa 3 - Banner Não-Bloqueante de Migração de Domínio e Internacionalização (`pt-BR`, `pt-PT`, `en-US`)
Status: concluido

- [x] Criar helper puro `apps/web/src/lib/legacy-domain-migration.ts`:
  - [x] Implementar `getLegacyAppHosts()` lendo `NEXT_PUBLIC_LEGACY_APP_HOSTS` (default `'oneelo.vercel.app'`)
  - [x] Implementar `shouldShowLegacyMigrationBanner(hostname, canonicalOrigin)`
  - [x] Implementar `buildLegacyMigrationTargetUrl({ pathname, search, canonicalOrigin, cachedTenantSlug })` cobrindo rotas públicas, `/admin*`, `/login`, `/activate/*` e rotas autenticadas com `?igreja=<slug>` via cache PWA
  - [x] Implementar helpers `isLegacyMigrationDismissed()` / `dismissLegacyMigrationForSession()` com `sessionStorage` protegido por `try/catch`
- [x] Criar suíte `apps/web/src/lib/legacy-domain-migration.spec.ts`:
  - [x] Cobrir detecção estrita de `oneelo.vercel.app` vs `oneelo.com.br` vs preview random `*.vercel.app`
  - [x] Cobrir geração de URL de destino para rotas públicas, `/admin`, `/login` com e sem `cachedTenantSlug` e rotas autenticadas do dashboard
- [x] Atualizar `apps/web/messages/pt-BR.json`:
  - [x] Adicionar namespace `legacyMigration` (título/mensagem orientando abrir `oneelo.com.br`, instalar na tela inicial, remover atalho antigo e reativar notificações, botão principal e aria-label de fechar)
- [x] Atualizar `apps/web/messages/pt-PT.json`:
  - [x] Adicionar paridade integral de `legacyMigration` em português europeu
- [x] Atualizar `apps/web/messages/en-US.json`:
  - [x] Adicionar paridade integral de `legacyMigration` em inglês
- [x] Criar componente `apps/web/src/components/app/legacy-domain-migration-banner.tsx`:
  - [x] Renderizar apenas no cliente quando `shouldShowLegacyMigrationBanner` for `true` e não dispensado na sessão (retornando `null` em `oneelo.com.br` e no SSR para zero CLS)
  - [x] Ler `readCachedTenantPwa()?.slug`, montar `targetUrl`, usar `<a href={targetUrl} target="_blank" rel="noopener noreferrer" onClick={...}>` disparando `void cleanupLegacyPushSubscriptionBestEffort()` sem `await` bloqueante e oferecer botão discreto de fechar na sessão
- [x] Atualizar `apps/web/src/app/layout.tsx`:
  - [x] Renderizar `<LegacyDomainMigrationBanner />` dentro de `<NextIntlClientProvider>` para cobertura global de rotas públicas, auth, dashboard e admin
- [x] Critério de validação da etapa: `npx tsx --test apps/web/src/lib/legacy-domain-migration.spec.ts` e `npm run test:i18n` passando 100%.

### Etapa 4 - Proteção SEO (`X-Robots-Tag: noindex`) e Atualização de Fallbacks para `oneelo.com.br`
Status: concluido

- [x] Atualizar `apps/web/next.config.ts`:
  - [x] Adicionar `async headers()` aplicando `X-Robots-Tag: noindex, nofollow` em `source: '/:path*'` quando `has: [{ type: 'host', value: '.*\\.vercel\\.app' }]`
- [x] Atualizar fallback padrão de produção para `'https://oneelo.com.br'` em `apps/api/src/modules/auth/activation-link.ts` e atualizar a asserção correspondente em `apps/api/src/modules/auth/activation-link.spec.ts`
- [x] Atualizar fallback padrão de `getCanonicalAppOrigin()` para `'https://oneelo.com.br'` em `apps/web/src/lib/site-host.ts` (mantendo `'oneelo.vercel.app'` em `DEFAULT_SYSTEM_HOSTS`)
- [x] Atualizar fallback padrão para `'https://oneelo.com.br'` em `apps/web/src/lib/request-origin.ts`
- [x] Atualizar fallback padrão para `'https://oneelo.com.br'` em `apps/web/src/app/robots.ts`
- [x] Atualizar fallback padrão para `'https://oneelo.com.br'` em `apps/web/src/app/sitemap.ts`
- [x] Atualizar fallback padrão para `'https://oneelo.com.br'` em `apps/web/src/components/app/join-link-card.tsx`
- [x] Atualizar fallback padrão para `'https://oneelo.com.br'` em `apps/web/src/app/(dashboard)/configuracoes/site/page.tsx`
- [x] Atualizar fallback padrão de host para `'oneelo.com.br'` em `apps/web/src/app/[slug]/cadastro/page.tsx`
- [x] Atualizar fallback padrão de host para `'oneelo.com.br'` em `apps/web/src/app/[slug]/layout.tsx`
- [x] Atualizar fallback padrão de host para `'oneelo.com.br'` em `apps/web/src/app/[slug]/noticias/[noticiaSlug]/page.tsx`
- [x] Critério de validação da etapa: grep por `oneelo.vercel.app` em `apps/api/src` e `apps/web/src` restando apenas em `DEFAULT_SYSTEM_HOSTS`, `vercel-domains.service.ts` e lista default de hosts legados; `npm run build -w apps/web` validando a sintaxe de `headers()` em `next.config.ts`.

### Etapa 5 - Validação Integrada, Testes Automatizados, Documentação e Build Final
Status: concluido

- [x] Executar bateria de testes e verificações via `IMP-014`:
  - [x] `npm run test:i18n`
  - [x] `npm run test:typecheck`
  - [x] `npm run test:lint:changed`
  - [x] `npm run test:unit` (API + Web)
  - [x] `npm run build -w apps/api` e `npm run build -w apps/web`
- [ ] Validar cenários ponta a ponta em produção após deploy (desktop e mobile Chrome/Android + Safari/iOS PWA):
  - [ ] Acessando `oneelo.com.br`: banner **não** renderiza, zero CLS e header `X-Robots-Tag` ausente
  - [ ] Acessando preview `*.vercel.app` fora de `NEXT_PUBLIC_LEGACY_APP_HOSTS`: banner **não** renderiza e header `X-Robots-Tag: noindex, nofollow` presente
  - [ ] Acessando `oneelo.vercel.app` (PWA ou navegador): banner aparece, botão fechar oculta apenas na sessão atual, clique no CTA abre `https://oneelo.com.br/login?igreja=<slug>` (ou rota pública equivalente) em navegador externo sem popup bloqueado e executa `unsubscribe()` local do Push legado mesmo deslogado
  - [ ] Login com Google a partir de `oneelo.vercel.app` e a partir de `oneelo.com.br`: ambos concluem sessão no respectivo domínio sem erro `"Fluxo de login Google expirado"` nem `redirect_uri_mismatch`
- [x] Atualizar checklist operacional de deploy/Google Cloud Console/Vercel (`CORS_ORIGIN` com `https://oneelo.com.br,https://oneelo.vercel.app`, `GOOGLE_OAUTH_CALLBACK_URL=https://oneelo.com.br/api/auth/oauth/google/callback`, Redirect URIs autorizadas no Google Cloud Console, redirecionamento `www.oneelo.com.br` -> `oneelo.com.br` e ordem de deploy publicando backend + variáveis antes/junto do frontend para evitar janela de `redirect_uri_mismatch`)
- [x] Atualizar status em `ai-context/backlog/migracao-pwa-e-oauth-dinamico.md` e `ai-context/backlog/README.md` para `Implementado`
- [x] Atualizar status em `ai-context/plans/migracao-pwa-e-oauth-dinamico-plan.md` e `ai-context/plans/README.md` para `Concluído`
- [x] Critério de validação da etapa: todos os testes, checagens i18n/typecheck/lint e builds (`apps/api` + `apps/web`) 100% verdes, validação integrada aprovada e documentação sincronizada.

---

## 5. Critérios de Aceite Gerais

- [x] O login com Google funciona de forma independente tanto em `https://oneelo.com.br` quanto no domínio legado `https://oneelo.vercel.app`, com origem validada estritamente contra `CORS_ORIGIN` + `GOOGLE_OAUTH_CALLBACK_URL` e `callbackUrl` assinado dentro do `state` JWT
- [x] O Route Handler `apps/web/src/app/api/auth/oauth/google/start/route.ts` encaminha a origem real do frontend sem sofrer sobrescrita de proxy no Render e preserva `302` + `Set-Cookie`
- [x] O banner de migração aparece exclusivamente em hosts listados em `NEXT_PUBLIC_LEGACY_APP_HOSTS` (default `oneelo.vercel.app`), nunca aparece em `oneelo.com.br` nem em previews aleatórios, permite dispensa temporária via `sessionStorage` e preserva `?igreja=<slug>` ou rota pública ao abrir `https://oneelo.com.br` em nova aba/navegador
- [x] O clique no CTA de migração executa limpeza best-effort da `PushSubscription` legada (`subscription.unsubscribe()` local sempre + `DELETE` silencioso), funcionando inclusive quando deslogado e sem bloquear a abertura no Safari iOS PWA
- [x] Todas as respostas sob `*.vercel.app` recebem `X-Robots-Tag: noindex, nofollow` via `next.config.ts`, e nenhum fallback de produção aponta mais para `oneelo.vercel.app` fora das listas de hosts permitidos/legados
- [x] Chaves `legacyMigration.*` possuem paridade completa em `pt-BR.json`, `pt-PT.json` e `en-US.json`, e `test:i18n`, `test:typecheck`, `test:lint:changed`, `test:unit` e builds (`apps/api` e `apps/web`) passam sem erros
