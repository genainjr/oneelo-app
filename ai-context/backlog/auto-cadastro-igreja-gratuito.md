# Backlog - Auto-Cadastro Self-Service de Novas Igrejas (Plano Gratuito)

### FT-026 Criação Self-Service de Nova Igreja no Plano Gratuito (`/comecar`)

- **Prioridade**: alta (motor de aquisição orgânica sem atrito na nova Landing Page)
- **Status**: concluído (entregue na branch `feature/go-to-market-planos-cadastro-landing` conforme [go-to-market-planos-cadastro-landing-plan.md](../plans/go-to-market-planos-cadastro-landing-plan.md))
- **Fase**: aquisição e go-to-market (depende das travas de plano da [FT-025](governanca-planos-precos.md))
- **Categoria**: produto / crescimento / onboarding / multitenancy
- **Esforço estimado**: médio

---

## 1. Contexto

Hoje, a criação de uma nova igreja (`Tenant`) e do seu primeiro usuário `ADMIN` só pode ser feita manualmente pela equipe da Lookup Labs através do Painel Super Admin (`/admin`).

Para competir diretamente com *Igreja Digital* e *Enuves* — onde pastores e secretários testam a ferramenta imediatamente — o **One Elo** oferecerá entrada **self-service instantânea no Plano Gratuito (até 50 membros ativos)**, permitindo que a liderança crie o ambiente da sua igreja em menos de 1 minuto, sem cartão de crédito e sem precisar aguardar retorno comercial.

---

## 2. Escopo Funcional e Técnico Previsto

1. **Página Pública de Criação da Igreja (`/comecar`):**
   - Formulário enxuto na **identidade visual Azul oficial do One Elo / Lookup Labs** (alinhada às superfícies institucionais `/`, `/termos` e `/privacidade`):
     - **Dados da Igreja:** Nome da igreja, geração automática e editável do identificador de endereço (`slug`, ex.: `igreja-vida-nova`, 3 a 48 caracteres, formato `^[a-z0-9]+(?:-[a-z0-9]+)*$`) com validação de disponibilidade em tempo real (`GET /api/public/signup/check-slug`), cidade/UF opcional.
     - **Dados do Responsável (`ADMIN`):** Nome completo, e-mail, WhatsApp (formato E.164 via `InternationalPhoneInput`) e senha de acesso (**mínimo 8 caracteres** + confirmação).
   - **Conformidade LGPD (Termos e Privacidade):**
     - Checkbox obrigatório de aceite explícito dos **Termos de Uso** e **Política de Privacidade**;
     - Criar as páginas públicas institucionais **`/termos`** e **`/privacidade`** no frontend (Server Components na identidade Azul oficial do One Elo) e persistir `termsAcceptedAt` e `termsVersion` tanto em colunas do `Tenant` quanto no `AuditLog`.

2. **Provisionamento Atômico no Backend (`@Controller('public/signup')`):**
   - **Rota dedicada sem colisão com `public/tenants/:slug`:** usar `GET /api/public/signup/check-slug` e `POST /api/public/signup` em controller próprio (`PublicSignupController`), evitando conflito de roteamento Express com `PublicSolicitacoesController` (`@Controller('public/tenants')` + `@Get(':slug')`).
   - **Validação prévia e unicidade global:**
     - Normalizar `email` (lowercase/trim), `slug` (validado com `NotReservedSlugConstraint`) e WhatsApp (`E.164`) antes da transação;
     - Tratar explicitamente a unicidade global de `User.email` e `User.telefoneLogin` (`@unique` no schema) e `Tenant.slug`, incluindo captura de race condition Prisma `P2002` dentro de `$transaction`, retornando `409 Conflict` amigável orientando o usuário a fazer login em `/login` sem expor dados ou nome de outra igreja.
   - **Sessão pré-existente no navegador:** caso o visitante já possua sessão ativa ao acessar `/comecar`, exibir aviso discreto informando que criar uma nova igreja iniciará sessão nela.
   - Executado integralmente dentro de `prisma.$transaction`:
     1. Cria `Tenant` com `plano: Plano.GRATUITO`, `statusAssinatura: StatusAssinatura.ATIVA`, `limiteMembros: 50`, `ativo: true`, `origemCadastro: TenantOrigin.SELF_SERVICE` (nova coluna enum `SUPER_ADMIN | SELF_SERVICE`, default `SUPER_ADMIN`), `termsAcceptedAt`, `termsVersion`, `telefone` do contato inicial e `slug` sanitizado/único;
     2. Cria o registro de `Membro` ativo para o responsável fundador com nome, e-mail e telefone (garantindo acesso imediato também ao `Painel Pessoal` e `Minhas Escalas` conforme [FT-020](painel-pessoal-administrador.md));
     3. Cria o `User` inicial com `role: Role.ADMIN`, `status: UserStatus.ACTIVE`, `activatedAt: new Date()`, `onboardingCompletedAt: new Date()` (levando o fundador direto ao `/dashboard`), `telefoneLogin` preenchido em E.164 e vinculado ao `Tenant` e ao `Membro`;
     4. Cria `FinancePermission` com `role: FinanceRole.FINANCE_MANAGER` para o fundador (replicando `super-admin.service.ts` — permanece bloqueado pelas flags de plano enquanto for `GRATUITO`, mas deixa a tesouraria pronta assim que a igreja fizer upgrade para `Essencial`);
     5. Registra evento em `AuditLog` (`userId: adminUser.id`, IP, `origemCadastro: 'SELF_SERVICE'`, `termsAcceptedAt` e `termsVersion`).
   - **Sessão e cookies reutilizados:** extrair helpers de cookies (`setAccessTokenCookie`, `syncTenantBrandCookie`, `clearTenantBrandCookie`) de `auth.controller.ts` para `apps/api/src/common/utils/auth-cookie.util.ts`, reutilizando `AuthService.createSessionForUser()` para emitir imediatamente os cookies seguros de sessão JWT (`access_token`) e `oneelo_tenant_brand`, redirecionando o fundador autenticado para `/dashboard`.
   - **Visibilidade no Super Admin (`/admin`):** exibir badge e filtro de origem (`Self-Service` vs. `Super Admin`) na listagem de tenants para acompanhamento comercial e higienização periódica de contas abandonadas.

3. **Roteamento, Slugs Reservados e Segurança Anti-Abuso:**
   - **Sincronização obrigatória de rotas públicas e slugs reservados:**
     - Adicionar `comecar`, `termos`, `privacidade`, `oneelo`, `lookup`, `planos`, `precos`, `suporte`, `ajuda`, `signup`, `check-slug` tanto em `apps/web/src/lib/reserved-slugs.ts` quanto em `apps/api/src/common/constants/reserved-slugs.ts`;
     - Adicionar `/comecar`, `/termos` e `/privacidade` em `PUBLIC_PATHS` de `apps/web/src/middleware.ts`.
   - **Proteção anti-abuso contra bots e *slug squatting*:**
     - **Cloudflare Turnstile** com validação server-side obrigatória via `TURNSTILE_SECRET_KEY` — **fail-closed em produção** (se `NODE_ENV === 'production'` e a chave estiver ausente, retornar `503` em vez de abrir cadastro sem proteção; bypass explícito apenas em ambiente de desenvolvimento/testes);
     - Campo **honeypot** `website` declarado opcional no `PublicSignupDto` (compatível com `forbidNonWhitelisted: true`) + validação rigorosa de DTO;
     - **Rate limiting estrito por IP (`@UseGuards(ThrottlerGuard)` + `@Throttle`)** no `POST /api/public/signup` e no `GET /api/public/signup/check-slug`;
     - Endpoint `GET /api/public/signup/check-slug` deve retornar apenas `{ available: boolean, normalizedSlug: string, reason?: string }` (nunca vazar dados da igreja proprietária do slug).
   - **Pré-requisito obrigatório:** só abrir publicamente após a implementação das travas de recursos do plano `GRATUITO` ([FT-025](governanca-planos-precos.md)), garantindo que contas gratuitas não consumam módulos restritos aos planos pagos.

---

## 3. Impacto Esperado

- Elimina o gargalo operacional de cadastrar manualmente cada igreja interessada em testar o sistema.
- Protege o namespace de slugs e a infraestrutura contra criação automatizada de contas fake sem introduzir atrito de CAPTCHA tradicional.
- Aproveita o diferencial competitivo de **até 50 membros grátis com logo e exportação PDF/PNG de Escalas/Agenda** para gerar adoção orgânica rápida e funil qualificado de upgrade para os planos **Essencial (R$ 89/mês)** e **Profissional (R$ 149/mês)**.

---

## Referências Relacionadas

- **Plano unificado oficial:** [go-to-market-planos-cadastro-landing-plan.md](../plans/go-to-market-planos-cadastro-landing-plan.md)
- **Governança de Planos e Limites:** [governanca-planos-precos.md](governanca-planos-precos.md) (`FT-025`)
- **Nova Landing Page Comercial:** [redesign-landing-page-comercial.md](redesign-landing-page-comercial.md) (`FT-027`)
- **Slugs Reservados:** `apps/web/src/lib/reserved-slugs.ts` e `apps/api/src/common/constants/reserved-slugs.ts`
- **Middleware de Rotas Públicas:** `apps/web/src/middleware.ts`
