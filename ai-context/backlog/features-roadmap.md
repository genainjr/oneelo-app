# Backlog â€” Features de Produto

Features planejadas para homologaÃ§Ã£o e fases seguintes. As pÃ³s-MVP tÃªm tela "Em breve" no frontend â€” o componente `<ComingSoon />` estÃ¡ em `apps/web/src/components/app/coming-soon.tsx`.

---

## NecessÃ¡rias para HomologaÃ§Ã£o / PrÃ©-lanÃ§amento

### FT-000 Painel Super Admin

- **Prioridade**: crÃ­tica â€” bloqueia homologaÃ§Ã£o
- **Fase**: prÃ©-lanÃ§amento
- **Categoria**: infraestrutura / operaÃ§Ã£o
- **Contexto**: A Lookup Labs precisa de um painel separado para cadastrar e gerenciar as igrejas clientes (tenants). Hoje, a criaÃ§Ã£o de tenants Ã© feita diretamente no banco â€” impossÃ­vel de operar em produÃ§Ã£o. Esse painel Ã© necessÃ¡rio para cadastrar as igrejas piloto antes de homologar.
- **AÃ§Ã£o**: Criar grupo de rotas `/admin/*` no Next.js (separado de `/dashboard/*`). Criar role `SUPER_ADMIN` sem `tenantId` no model `User`. Criar endpoints NestJS `/admin/*` com guard exclusivo `SUPER_ADMIN` que nÃ£o filtra por tenant. Telas mÃ­nimas: listagem/criaÃ§Ã£o/ediÃ§Ã£o de Tenants (com ativaÃ§Ã£o/desativaÃ§Ã£o) e criaÃ§Ã£o do primeiro usuÃ¡rio ADMIN de cada tenant.
- **Impacto**: Permite cadastrar igrejas piloto sem acesso direto ao banco. OperaÃ§Ã£o de produÃ§Ã£o sustentÃ¡vel.
- **Depende de**: IMP-001 (campos email/phone/language no Tenant). Claim `SUPER_ADMIN` no JWT sem `tenantId`.
- **Arquivos a criar**:
  - `apps/web/src/app/admin/` (grupo de rotas)
  - `apps/api/src/modules/admin/` (controller + service + guard)
  - Migration: adicionar enum value `SUPER_ADMIN` ao campo `role` de `User`

---

## PÃ³s-MVP (por fase)

### FT-001 Integração com WhatsApp
- **Prioridade**: média-alta (solicitado em prospecção comercial para envio de informes e agenda, além das notificações Push já existentes)
- **Fase**: 1 (pós-MVP)
- **Categoria**: UX / comunicação
- **Contexto**: Líderes repassam informações de escala, informes e agenda manualmente pelo WhatsApp. O sistema já entrega notificações Push no PWA e Inbox In-App (`notification-center`), além de exportação de cards/PDFs para compartilhamento manual, mas não realiza disparos automáticos no WhatsApp.
- **Ação**: Avaliar e implementar integração de disparo estruturada com fila (Redis/BullMQ ou fila existente) e templates: avisos de escala, lembretes 24h antes de cultos/eventos e informes/agenda para membros cadastrados (respeitando opt-in/LGPD e preferências do usuário).
- **Viabilidade e Modelo Comercial (Atenção de Custos):**
  - **Opção A — API Oficial da Meta (WhatsApp Business Cloud API):** zero risco de banimento, porém há cobrança por conversa/mensagem pela Meta (~R$ 0,05 a R$ 0,30+ por envio). Em igrejas de 350+ membros, disparos semanais em massa inviabilizariam custo incluso na mensalidade padrão; exige **franquia/pacote de disparos à parte** ou **conta Meta própria conectada pela igreja (BYO)**.
  - **Opção B — API não-oficial (Evolution API / Z-API):** sem tarifa por mensagem, porém exige instância por igreja e possui **risco real de bloqueio/banimento do número** em envios em massa simultâneos.
  - **Alternativa imediata zero-custo:** botão de compartilhamento rápido de resumo/card da Agenda para o líder postar manualmente no grupo oficial da igreja.
- **Impacto**: Elimina trabalho manual de comunicação dos líderes e alcança membros que não ativaram Push no PWA.
- **Depende de**: Definição do modelo comercial (BYO Meta Cloud API vs. pacote de mensagens) e provedor escolhido.

---

### FT-002 Adicionar Escalas e Eventos a Aplicativos de Agenda (Google, Apple, Outlook e .ics)
- **Prioridade**: alta
- **Status**: implementado (suporte multi-provedor Google/Apple/Outlook/.ics, ações em lote e atalhos de notificação via commit aca4f9c)
- **Fase**: entregue
- **Categoria**: UX / Produtividade
- **Contexto**: Membros precisam entrar no portal para saber quando estão escalados. Integrar via OAuth bidirecional traria fricção desnecessária (senhas, escopos restritos do Google e verificação de aplicativo). Uma abordagem ágil e sem atrito via Link Direto Template e Lote permite ao membro colocar seus compromissos no Google Agenda com 1 clique.
- **Ação**:
  1. **Inclusão Unitária (1 Clique)**: Botão "Adicionar ao Google Agenda" em cada compromisso individual no portal (/minhas-escalas e /personal-panel), gerando URL template direta (calendar.google.com/calendar/render?action=TEMPLATE...) com título, data/hora, ministério, função e local preenchidos.
  2. **Inclusão em Lote**: Botão "Adicionar todas as minhas escalas do mês" no topo do painel do membro. No ecossistema web, abrir múltiplas abas de uma vez é bloqueado pelos navegadores como pop-up; para lote, a solução recomendada é disponibilizar um arquivo agregador que o app de calendário importa de uma vez só com todos os cultos do mês, ou um assistente de confirmação em sequência.
  3. **Processo de Remoção**: Manual no próprio aplicativo do Google Agenda do membro. Por ser uma adição via link direto sem invasão de permissões na conta pessoal do usuário, caso a escala seja alterada ou o membro seja removido, o OneElo dispara a notificação de cancelamento/alteração e o membro remove o compromisso manualmente da sua agenda em 1 toque.
  4. **Atalho nas Notificações**: Nas notificações push e no Inbox In-App (/notifications), os alertas de escala publicada ou escala do dia devem conter o link/ação direta "Adicionar à Agenda".
- **Impacto**: Membro nunca esquece o compromisso em cultos e eventos; reduz ausências; implementação limpa, segura e sem dependência de credenciais OAuth permanentes.
- **Depende de**: Helper utilitário de formatação de links de calendário (calendar-url-builder).

---

### FT-003 Escala AutomÃ¡tica com IA
- **Prioridade**: alta
- **Fase**: 2
- **Categoria**: UX / automaÃ§Ã£o
- **Contexto**: Montar escala mensal Ã© o trabalho mais repetitivo e propenso a conflito dos lÃ­deres. Exige cruzar disponibilidade, funÃ§Ãµes e histÃ³rico de cada membro.
- **AÃ§Ã£o**: Implementar gerador de escala via Claude API com saÃ­da estruturada (JSON da grade). Regras do ministÃ©rio e disponibilidade dos membros entram como contexto no prompt. Tela de revisÃ£o onde o lÃ­der edita e aprova antes de publicar.
- **Impacto**: Poupa horas de trabalho manual dos lÃ­deres por mÃªs. IA propÃµe, humano decide.
- **Depende de**: Campo de disponibilidade no cadastro de membro (dias da semana / frequÃªncia), Claude API key no backend.

---

### FT-004 Chatbot de Tarefas no Portal
- **Prioridade**: mÃ©dia
- **Fase**: 2
- **Categoria**: DX / UX
- **Contexto**: Tarefas administrativas como adicionar membro a ministÃ©rio, consultar escala ou criar evento exigem navegar por vÃ¡rias telas. Linguagem natural Ã© mais rÃ¡pido para usuÃ¡rios avanÃ§ados.
- **AÃ§Ã£o**: Implementar assistente com Claude API + tool use (function calling). Cada "ferramenta" mapeia para um endpoint interno da API. Interface: drawer lateral acionado pelo botÃ£o flutuante jÃ¡ presente no layout. PermissÃµes do chatbot espelham as do usuÃ¡rio logado.
- **Impacto**: Reduz cliques para tarefas repetitivas. UsuÃ¡rios power conseguem operar o sistema sem sair de uma tela.
- **Depende de**: Claude API key, mapeamento das ferramentas disponÃ­veis por role.

---

### FT-005 MÃ³dulo de Louvor
- **Prioridade**: alta
- **Fase**: 3
- **Categoria**: UX / produto
- **Contexto**: O ministÃ©rio de louvor Ã© o mais complexo operacionalmente. Sem ferramenta dedicada, set lists e controle de tom sÃ£o feitos em planilhas ou apps externos.
- **AÃ§Ã£o**: Criar mÃ³dulo em `/ministerios/louvor` com: (1) biblioteca de mÃºsicas â€” tÃ­tulo, artista, tom original, letra cifrada, links YouTube/Spotify; (2) set list por culto com drag-and-drop vinculado ao evento da agenda; (3) controle de tom por vocalista com transposiÃ§Ã£o automÃ¡tica; (4) exportaÃ§Ã£o do set list em PDF.
- **Impacto**: Centraliza tudo que o ministÃ©rio de louvor precisa. Elimina planilhas e apps externos.
- **Depende de**: Tabelas `songs`, `setlists`, `setlist_songs` no Prisma. LÃ³gica de transposiÃ§Ã£o de tom (12 semitons).

---

### FT-006 MÃ³dulo Infantil â€” HistÃ³rias BÃ­blicas com IA
- **Prioridade**: mÃ©dia
- **Fase**: 3
- **Categoria**: UX / produto
- **Contexto**: Professores do ministÃ©rio infantil precisam preparar material adaptado por faixa etÃ¡ria toda semana. Criar histÃ³rias do zero Ã© demorado.
- **AÃ§Ã£o**: Chat em `/ministerios/infantil` onde o professor informa o texto bÃ­blico base e a faixa etÃ¡ria (4-6, 7-10 anos) e seleciona o formato (narrativa, peÃ§a, atividade interativa). Claude API gera o conteÃºdo. Professor edita e salva numa biblioteca compartilhada do ministÃ©rio.
- **Impacto**: Reduz tempo de preparaÃ§Ã£o de aula. Material fica salvo e reutilizÃ¡vel por outros professores.
- **Depende de**: Claude API key, tabela `ministry_content` no Prisma.

---

### FT-007 MÃ³dulo de MÃ­dia â€” GeraÃ§Ã£o de Imagens
- **Prioridade**: mÃ©dia
- **Fase**: 3
- **Categoria**: UX / produto
- **Contexto**: A equipe de mÃ­dia precisa criar banners e artes para posts toda semana. Ferramentas de IA de imagem existem mas exigem saber escrever bons prompts.
- **AÃ§Ã£o**: Chat em `/ministerios/midia` onde o usuÃ¡rio descreve o que precisa. Claude API gera um prompt otimizado. OpÃ§Ã£o A: integraÃ§Ã£o com DALL-E 3 ou Stability AI para gerar diretamente. OpÃ§Ã£o B: copia o prompt para usar no Canva IA / Midjourney. HistÃ³rico de imagens geradas salvo em S3 ou Cloudflare R2.
- **Impacto**: Reduz tempo de criaÃ§Ã£o de arte. Equipe sem habilidade tÃ©cnica consegue gerar imagens de qualidade.
- **Depende de**: Claude API key, DALL-E API ou Stability AI, bucket S3/R2 para storage. Controle de cota por tenant para gerenciar custo de geraÃ§Ã£o.





