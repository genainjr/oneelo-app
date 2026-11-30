# Backlog - Reformulação da Landing Page Comercial e Vitrine de Planos

### FT-027 Redesign Completo da Landing Page (`apps/web/src/app/page.tsx`)

- **Prioridade**: alta (apresentação comercial do produto ao mercado)
- **Status**: concluído (entregue na branch `feature/go-to-market-planos-cadastro-landing` conforme [go-to-market-planos-cadastro-landing-plan.md](../plans/go-to-market-planos-cadastro-landing-plan.md))
- **Fase**: go-to-market e conversão comercial
- **Categoria**: produto / marketing / UX / frontend
- **Esforço estimado**: baixo a médio

---

## 1. Diagnóstico do Site Atual

A Landing Page atual em `apps/web/src/app/page.tsx` permaneceu congelada na versão do MVP de junho/2026:
1. **Sub-representa o produto:** apresenta apenas 4 módulos básicos (*Membros, Ministérios, Escalas e Agenda*), omitindo os principais diferenciais já prontos no código (*Financeiro Completo + Contas Recorrentes, Dízimos e Ofertas PIX 0% taxa com Comprovantes Privados, Site Institucional da Igreja com Domínio Próprio, App PWA Personalizado com Cores/Logo da Igreja + Notificações Push, Carteirinha Digital estilo CNH com QR Code, Auto-Cadastro Público de Visitantes e Integração com Google/Apple/Outlook Agenda*).
2. **Ausência de tabela de planos e preços:** a seção `Planos` mostra apenas um fluxo ilustrativo e direciona para um formulário de demonstração por e-mail, gerando o mesmo atrito comercial dos sistemas enterprise sem mostrar a amplitude real da plataforma.
3. **Desalinhamento visual e técnico:** é inteira `'use client'` (627 linhas, sem `metadata` SEO própria) e utiliza layout/paleta `indigo + teal` da primeira versão, sem refletir o padrão moderno **Azul oficial do One Elo / Lookup Labs** (`#0f2f73` / azul royal / sky) com vitrines ricas do produto real.

---

## 2. Diretrizes de Marca, Identidade Visual e Arquitetura

- **Grafia oficial da marca:** usar consistentemente **`One Elo`** (com espaço) em todo o copy, títulos, metadata SEO, rodapé e mensagens de WhatsApp.
- **Identidade Oficial One Elo / Lookup Labs = Azul:** todas as superfícies institucionais da plataforma (`/` Landing Page, `/comecar` auto-cadastro, `/termos`, `/privacidade`), os tokens base `:root` e o tema padrão dos tenants (`royal-blue` `#1d4ed8`) utilizam consistentemente a **paleta Azul oficial do One Elo / Lookup Labs** (`#0f2f73` / `#1d4ed8` / `blue-600` / `sky`), com assinatura oficial **`One Elo — Gestão para Comunidades e Igrejas`**.
- Na seção onde a Landing Page demonstra a **Personalização por Igreja (`FT-022`)**, os mockups de celular/portal podem exibir exemplos de igrejas com suas respectivas cores (azul, esmeralda, vinho, âmbar, etc.) para evidenciar que cada igreja fica com a própria cara, enquanto a página comercial do One Elo mantém sua identidade Azul limpa, confiável e tecnológica.
- **Arquitetura Next.js voltada a SEO, LCP e resiliência no Render Free:**
  - Estruturar `apps/web/src/app/page.tsx` como **Server Component** com `metadata` SEO completa (`title`, `description`, `openGraph`, `twitter`, `alternates.canonical`), dados estruturados JSON-LD (`SoftwareApplication`), além de `apps/web/src/app/sitemap.ts` e `apps/web/src/app/robots.ts` expondo `/`, `/comecar`, `/termos` e `/privacidade`;
  - Como `RootLayout` lê `cookies()` via `next-intl` (mantendo renderização dinâmica da rota), proteger a busca server-side de `GET /api/public/platform-contact` usando **Next.js Data Cache** (`next: { revalidate: 300, tags: ['platform-contact'] }`) com **timeout curto (`AbortSignal.timeout(2500)`) e fallback imediato (`commercialWhatsapp: null`)**, revalidado sob demanda via `/api/site/revalidate` quando `PlatformConfig` for atualizado no `/admin`, garantindo que eventual cold start da API no Render Free nunca trave ou quebre a abertura da Landing Page;
  - Isolar `'use client'` apenas nas ilhas interativas (`landing-showcase.tsx`, `landing-pricing.tsx`, `landing-faq-and-lead.tsx`), reutilizando os assets oficiais já existentes (`/logo.jpg` e `/LogoLookupLabs.png`).
- **Fonte única de verdade de planos e transparência de roadmap:**
  - Consumir `apps/web/src/lib/plans-catalog.ts` (compartilhado com `<PlanUpgradeGate />` da `FT-025`) para garantir zero divergência de preços, limites e recursos entre o site comercial e o painel interno;
  - Recursos ainda pendentes no código no momento do go-live (Conciliação OFX `FT-023`, Excel `.xlsx` `FT-024`, Grupos/Células, Kids `FT-017`, Patrimônio) **devem exibir badge explícito `"Em breve"`** na matriz comparativa.

---

## 3. Escopo da Nova Landing Page

1. **Navbar & Hero de Alta Conversão:**
   - Navbar limpa com logo **One Elo**, âncoras de navegação, botão *Entrar* (`/login`) e CTA *Começar Grátis* (`/comecar`).
   - Hero destacando tudo em um só lugar: **Gestão, Escalas, Financeiro com PIX (0% taxa), App PWA e Site da Igreja — sem contrato de fidelidade**.
   - Mockup rico e fiel ao produto real (visão combinada do Dashboard Administrativo + App Mobile do Voluntário/Membro personalizado com a marca da igreja).
   - Duplo CTA principal:
     - **"Começar Grátis (até 50 membros)"** → leva ao auto-cadastro imediato `/comecar` ([FT-026](auto-cadastro-igreja-gratuito.md));
     - **"Ver Planos / Falar com Consultor"** → âncora para planos ou WhatsApp Comercial configurável ([FT-025](governanca-planos-precos.md)).

2. **Vitrine Completa de Funcionalidades (Bento Grid / Abas por Área da Igreja):**
   - **Secretaria & Recepção:** Cadastro completo, Auto-cadastro de visitantes/membros por QR Code no telão, Triagem Pastoral e Importação de Planilhas em minutos.
   - **Ministérios, Escalas & Agenda:** Escalas sem conflito de funções, confirmação no celular, exportação automática em PDF/PNG com a logo da igreja, alerta automático de cancelamento e botão 1-clique para Google Agenda, Apple e Outlook.
   - **Tesouraria & PIX Sem Taxas:** Entradas/saídas, contas recorrentes e parceladas, relatório oficial em PDF e Dízimos/Ofertas via PIX BRCode (100% direto na conta da igreja, zero intermediação) com envio seguro de comprovantes.
   - **Identidade, App PWA & Site da Igreja:** App instalável com logo e cores da própria igreja (sem burocracia de lojas), Carteirinha Digital com QR Code verificável e Portal Público com notícias, programação e suporte a domínio próprio (`suaigreja.com.br`).

3. **Seção Transparente de Planos e Preços (`Gratuito` | `Essencial` | `Profissional`):**
   - Alternador interativo **Ciclo Mensal (sem fidelidade)** × **Ciclo Anual (economize ~17% / ~2 meses grátis)** refletindo `plans-catalog.ts`:
     - **Gratuito:** `R$ 0/mês` (até 50 membros ativos, logo da igreja e exportação PDF/PNG de Escalas e Agenda inclusas) — CTA **"Criar Conta Grátis"** (`/comecar`);
     - **Essencial:** `R$ 89/mês` no mensal ou `R$ 74/mês` no anual (até 200 membros ativos, Financeiro + PIX, Site da Igreja, Central de Documentos + Carteirinha individual e paletas curadas) — CTA dinâmico de contratação;
     - **Profissional (Destaque "Mais Escolhido"):** `R$ 149/mês` no mensal ou `R$ 124/mês` no anual (membros ilimitados + domínio próprio + cor HEX livre + lote A4 + suporte prioritário) — CTA dinâmico de contratação.
   - Matriz comparativa expansível (*"Comparar todos os recursos dos planos"*) mostrando com transparência o que entra em cada faixa e sinalizando com badge **"Em breve"** itens ainda não lançados.
   - **Integração com o Contato Comercial Configurável (`FT-025`):**
     - Se o WhatsApp Comercial estiver configurado no Super Admin, os botões dos planos pagos abrem o WhatsApp já com a mensagem preenchida (interpolando nome do plano e ciclo);
     - Enquanto o número não estiver configurado no Super Admin, os botões rolam para o formulário comercial preenchendo automaticamente `planoInteresse`, `ciclo`, `nomeIgreja` e `origem: 'LANDING'` + honeypot silencioso no `POST /api/leads` (visível no Painel `/admin`).

4. **Seção de Quebra de Objeções (FAQ Comercial) e Rodapé Institucional:**
   - Perguntas diretas: *Tem fidelidade ou multa de cancelamento?*, *O One Elo cobra porcentagem sobre dízimos e ofertas no PIX?*, *Os membros precisam baixar aplicativo pesado na loja?*, *Consigo trazer os dados da minha planilha atual?*, *O que acontece quando minha igreja passar de 50 membros no plano Gratuito?*, *Posso usar o domínio próprio da minha igreja?*.
   - Links institucionais no rodapé para **`/termos`**, **`/privacidade`**, **`/comecar`** e **`/login`**.

---

## 4. Impacto Esperado

- Alinha imediatamente a percepção de valor do site à maturidade real que o sistema já atingiu, melhorando SEO orgânico e velocidade de carregamento (Server Component + ISR com timeout resiliente).
- Posiciona o One Elo de forma transparente e superior frente ao *Igreja Digital*, *Enuves* e concorrentes enterprise que escondem preço.

---

## Referências Relacionadas

- **Plano unificado oficial:** [go-to-market-planos-cadastro-landing-plan.md](../plans/go-to-market-planos-cadastro-landing-plan.md)
- **Matriz Oficial de Planos e WhatsApp Configurável:** [governanca-planos-precos.md](governanca-planos-precos.md) (`FT-025`)
- **Auto-cadastro Self-Service Gratuito:** [auto-cadastro-igreja-gratuito.md](auto-cadastro-igreja-gratuito.md) (`FT-026`)
