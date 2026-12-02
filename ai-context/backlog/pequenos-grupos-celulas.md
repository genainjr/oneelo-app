# Backlog - Módulo de Grupos de Crescimento / Pequenos Grupos / Células

### FT-028 Gestão de Grupos de Crescimento, Chamada Mobile Rápida e Acompanhamento Pastoral (`/grupos`)

- **Prioridade**: alta (principal diferencial competitivo pendente frente a *Enuves* e *Igreja Digital* para o público-alvo de igrejas celulares / em pequenos grupos)
- **Status**: concluído ([pequenos-grupos-celulas-plan.md](../plans/pequenos-grupos-celulas-plan.md)) — 02/12/2026
- **Fase**: expansão pastoral core e tração comercial dos planos pagos
- **Categoria**: produto / pastoral / engajamento recorrente / mobile PWA
- **Esforço estimado**: médio-alto (módulo full-stack transversal: migration, API, governança de planos, middleware, sidebar, 3 sub-rotas ODS, chamada mobile, Painel Pessoal e i18n)

---

## 1. Contexto e Estratégia de Produto

Grande parte das igrejas brasileiras contemporâneas organiza o cuidado pastoral semanal através de **Pequenos Grupos (PGs)**, **Células** ou **Grupos de Crescimento (GCs)**. Nos sistemas concorrentes (*Enuves* e *Igreja Digital*), esse módulo é vitrine obrigatória, porém frequentemente sofre com **formulários longos e burocráticos** que fazem os líderes voluntários abandonarem o preenchimento semanal.

### Diretrizes Centrais do One Elo para Vencer nesse Cenário
1. **Regra dos 30 Segundos no Celular do Líder:** terminar a reunião à noite, abrir o PWA da igreja e registrar a presença dos membros + visitantes precisa levar menos de 30 segundos com 1 toque por pessoa e proteção contra toque duplo (`@@unique([grupoId, dataEncontro])`).
2. **Inteligência Pastoral Prática (Não apenas estatística fria):** mostrar imediatamente ao pastor **quais grupos não enviaram relatório na semana** (sem falso alarme antes do dia habitual da reunião), **quem faltou 3+ vezes seguidas** (prevenção de evasão) e **quais membros ativos da igreja ainda não estão em nenhum grupo**.
3. **Posicionamento nos Planos (`FT-025`):** nova capability oficial `gruposCrescimento` **exclusiva a partir do plano Essencial (`BASICO` — R$ 89/mês) e Profissional (`PROFISSIONAL` — R$ 149/mês)**, com enforcement no backend (`PlanEnforcementService`) e `<PlanUpgradeGate feature="gruposCrescimento" />` para `ADMIN` no plano `GRATUITO` (oculto para `STAFF`/`BASIC` em caso de downgrade).

---

## 2. Decisão de Nomenclatura Configurável por Preset Fechado

Diferentes denominações possuem forte identidade vocabular (*Batistas/Presbiterianas* usam **Pequenos Grupos**; *MDA/Videira/Pentecostais* usam **Células**; *Comunidades urbanas* usam **Grupos de Crescimento**).

Para entregar personalização denominacional **sem o risco técnico de texto livre** (que quebraria concordância de gênero masculino/feminino, pluralização e i18n `pt-BR`/`pt-PT`/`en-US`):
- Adicionar enum fechado `GroupTerminology` no modelo `Tenant` (`@default(GRUPOS_CRESCIMENTO)`, configurável pelo `ADMIN` em `/configuracoes` via `PATCH /api/auth/tenant/group-terminology` com sincronização imediata no `AuthUserContext`):
  - `GRUPOS_CRESCIMENTO` *(padrão oficial)* → Sidebar: *"Grupos de Crescimento"* | Singular: *"Grupo de Crescimento"* | CTA: *"Novo Grupo"* | `en-US`: *"Growth Groups"*
  - `PEQUENOS_GRUPOS` → Sidebar: *"Pequenos Grupos"* | Singular: *"Pequeno Grupo"* | CTA: *"Novo Pequeno Grupo"* | `en-US`: *"Small Groups"*
  - `CELULAS` → Sidebar: *"Células"* | Singular: *"Célula"* | CTA: *"Nova Célula"* | `en-US`: *"Cell Groups"*
- **Rotas e contratos técnicos permanecem 100% fixos** (`/grupos`, `/grupos/visualizacao`, `/grupos/exportacao` e `/api/grupos`), alterando apenas os rótulos de interface (Sidebar, Header, títulos e CTAs) via helper tipado de terminologia nos 3 locales.

---

## 3. Escopo da Fase 1 — MVP Enxuto de Alta Adesão (Decisões Confirmadas)

### 3.1. Cadastro, Estrutura do Grupo e Papéis (Opção A)
- **Dados principais:**
  - Nome do grupo e descrição opcional;
  - Público / Perfil (`MISTO`, `CASAIS`, `JOVENS`, `ADOLESCENTES`, `MULHERES`, `HOMENS`, `SENIOR`);
  - Modalidade (reaproveitando enum `ModalidadeCulto`: `PRESENCIAL`, `ONLINE`, `HIBRIDO`);
  - Dia da semana habitual (`0..6`) e horário de início (`HH:mm`);
  - Localização interna: Bairro, Cidade/UF, Endereço completo / complemento (ou link da sala online) — **visível apenas internamente** para liderança e participantes ativos daquele grupo;
  - Status (`ATIVO`, `EM_PAUSA`, `ENCERRADO`).
- **Papéis no Grupo (vinculados ao cadastro de `Membro`, com soft-leave `ativo` + `saiuEm` preservando histórico):**
  - `GrupoMembro.role`: `LEADER` (Líder), `CO_LEADER` (Co-líder / líder em treinamento) ou `MEMBER` (Participante);
  - Flag booleana `isHost` (`@default(false)`): permite que um **Líder ou Co-líder também seja o Anfitrião** da residência sem conflito de papel;
  - Um mesmo `Membro` pode participar de **mais de 1 grupo** (`@@unique([grupoId, membroId])`), atendendo líderes que também integram grupos de discipulado/liderança.

### 3.2. Integração Nativa com Cadastro de Membros, Middleware e RBAC Contextual
- Vincular participantes diretamente a `Membro` (`ATIVO` ou `VISITANTE`), evitando cadastros duplicados.
- **Ciclo de vida sincronizado (`MembrosService`):** ao excluir (`remove`/`bulkRemove`), inativar ou transferir um `Membro`, encerrar automaticamente vínculos ativos em `GrupoMembro` (`ativo = false`, `saiuEm = now`) preservando o histórico de presenças passadas.
- Filtro/aba dedicada de **"Membros sem grupo"** (membros `ATIVO` sem `GrupoMembro` ativo em grupo `ATIVO`) para apoiar a integração pastoral.
- **Liberação no Middleware e Permissões Contextuais (padrão `IMP-012`):**
  - Remover `'/grupos'` de `blockedBasicPaths` em `apps/web/src/middleware.ts` para não bloquear líderes `Role.BASIC`;
  - `ADMIN` e `STAFF`: visão global e gestão de todos os grupos do tenant;
  - `BASIC` que seja `LEADER` ou `CO_LEADER` de grupo ativo: ganha acesso contextual na Sidebar (`Gerenciar` e `Visualização`) e atalho direto *"Registrar Encontro"* em `/personal-panel` para gerenciar participantes e registrar encontros **exclusivamente dos grupos que lidera** (validado no backend via `AuthorizationService.assertCanManageGroup`);
  - `BASIC` participante comum: visualiza os dados do seu grupo (nome, dia/horário, modalidade, endereço/link, líderes e colegas) em `/personal-panel`, **sem jamais receber `anotacoesPastorais` nem histórico de faltas dos colegas (LGPD)**.

### 3.3. Registro Rápido de Encontro e Chamada Mobile (Fluxo de 30s — Opção A)
- Tela/modal mobile-first otimizada para uso no celular logo após a reunião, com chave única `@@unique([grupoId, dataEncontro])` (`@db.Date`) para edição idempotente e proteção contra toque duplo:
  1. **Cabeçalho rápido:** Data do encontro (default hoje em `America/Sao_Paulo`), status (`REALIZADO` ou `CANCELADO`, ex.: feriado/culto especial) e Tema/Palavra compartilhada (opcional).
  2. **Lista de Chamada em 1 Toque:** Todos os participantes ativos do grupo listados com avatar/iniciais e toggle rápido **Presente (`PRESENTE`) / Ausente (`AUSENTE`) / Justificado (`JUSTIFICADO`)**.
  3. **Visitantes do Encontro (`+ Adicionar Visitante` — Opção A):**
     - Permite selecionar um `VISITANTE` já cadastrado em `Membro`, registrar um **visitante avulso no encontro (`nome` + `whatsapp` opcional)** sem sujar a tabela `Membro`, ou marcar a opção *"Cadastrar na base de visitantes da igreja"*;
     - Ao cadastrar na base de visitantes, o backend reutiliza `member-deduplication.helper.ts` (por WhatsApp E.164): se já existir `Membro` no tenant, **vincula a presença ao `membroId` existente sem jamais sobrescrever nome ou status**; se for novo, cria `Membro` com `status: VISITANTE` (respeitando `Visitantes: Ilimitado` sem consumir cota de membros ativos).
  4. **Anotação Pastoral / Pedidos de Oração (`anotacoesPastorais`):** campo restrito exclusivamente a `ADMIN`, `STAFF`, `LEADER` e `CO_LEADER` do grupo.

### 3.4. Painel de Saúde Pastoral, Alertas, `/dashboard` e Padrão ODS (Opções A)
- **Acompanhamento Semanal da Liderança (3 estados na semana operacional segunda–domingo em `America/Sao_Paulo`):**
  - `ENTREGUE`: há encontro registrado (`REALIZADO` ou `CANCELADO`) na semana operacional;
  - `AGUARDANDO_DIA`: grupo ativo cujo dia/horário habitual na semana ainda não ocorreu (evita falso alarme na segunda-feira);
  - `PENDENTE`: já passou do dia habitual na semana sem relatório (grupos `EM_PAUSA` e `ENCERRADO` são sempre excluídos do cálculo de pendência).
- **Alerta de Ausências Consecutivas (1 query SQL com Window Function, sem N+1):**
  - Destaque visual para participantes ativos com **3 ou mais `AUSENTE` seguidos** em encontros `REALIZADO` posteriores à sua data de entrada (`entrouEm`), **ignorando encontros `CANCELADO` e faltas `JUSTIFICADO`**, com ação rápida de WhatsApp para o membro ou para o líder do grupo.
- **Indicadores consolidados (Opção A):**
  - KPIs pastorais completos no topo de `/grupos` (grupos ativos, presença média da semana, visitantes da semana, relatórios pendentes, membros sem grupo e alertas de 3+ faltas);
  - No `/dashboard` administrativo, **1 card leve condicional** de Grupos Ativos exibido **apenas quando `planCapabilities.gruposCrescimento === true`** (zero queries extras no banco para tenants `GRATUITO`).
- **Sub-rotas Padronizadas ODS:**
  - `/grupos` (`Gerenciar` — tabela/cards ODS, filtros autoaplicáveis `FilterShell` por perfil, dia da semana, líder, bairro e status de relatório);
  - `/grupos/visualizacao` (`Visualização` limpa para consulta da rede de grupos respeitando privacidade de endereço/notas);
  - `/grupos/exportacao` (`Exportação` integrada ao `ExportShell` em `CSV` e `Excel .xlsx` da `FT-024`, sem vazar `anotacoesPastorais`).
- **Atualização de Catálogo Comercial (`plans-catalog.ts`):** separar Grupos de Crescimento/Células (removendo `comingSoon` em `BASICO` e `PROFISSIONAL`) de Ministério Kids (`FT-017`, mantido como `comingSoon: true`).

---

## 4. Evoluções Mapeadas para Fases Futuras (Fora do MVP)

Os itens abaixo ficam **explicitamente documentados como evolução futura** (não entram na 1ª entrega para manter velocidade e simplicidade):

1. **Fase 2A — Vitrine Pública Opcional no Site da Igreja (`FT-019`):**
   - Flag opcional por grupo `exibirNoSitePublico` (`default: false`).
   - Quando ativada pela igreja, exibe na página pública `/[slug]` os grupos abertos filtráveis por **Bairro**, **Dia da semana** e **Perfil** (*Casais, Jovens, Misto*), **ocultando sempre rua/número exato da residência por segurança e LGPD**, com botão *"Quero visitar este grupo"* integrado à fila de solicitações/triagem pastoral (`FT-018`).
2. **Fase 2B — Supervisão em Rede, Multiplicação e Ofertas:**
   - Estrutura hierárquica opcional para igrejas grandes (*Rede / Setor / Supervisor → Grupos*);
   - Fluxo formal de **Multiplicação de Grupo** (divisão assistida de participantes para um novo grupo preservando histórico da árvore de origem);
   - Registro opcional de **Oferta arrecadada no encontro** gerando lançamento `PENDING` para conferência da tesouraria no módulo Financeiro (`FT-014`).
3. **Fase 2C — Lembrete Automático de Relatório:**
   - Notificação Push / In-App automática no dia seguinte ao encontro habitual caso o líder ainda não tenha registrado a frequência da semana.

---

## 5. Impacto Esperado

- Destrava imediatamente a adoção comercial junto a igrejas em células e pequenos grupos — o principal segmento-alvo do One Elo.
- Cria hábito semanal recorrente de acesso no PWA pelos líderes voluntários e retroalimenta a base de visitantes/membros da igreja.
- Fortalece o valor percebido dos planos **Essencial (R$ 89/mês)** e **Profissional (R$ 149/mês)**.

---

## Referências Relacionadas

- **Plano de Desenvolvimento Oficial:** [pequenos-grupos-celulas-plan.md](../plans/pequenos-grupos-celulas-plan.md)
- **Governança de Planos e Preços:** [governanca-planos-precos.md](governanca-planos-precos.md) (`FT-025`)
- **Refatoração Contextual da Sidebar:** [refatoracao-sidebar-navegacao.md](refatoracao-sidebar-navegacao.md) (`IMP-012`)
- **Exportação Excel (`.xlsx`):** [exportacao-excel-xlsx.md](exportacao-excel-xlsx.md) (`FT-024`)
- **Auto-Cadastro e Triagem de Visitantes:** [novo-membro-auto-cadastro.md](novo-membro-auto-cadastro.md) (`FT-018`)
- **Site Institucional Público da Igreja:** [site-institucional-tenant.md](site-institucional-tenant.md) (`FT-019`)
