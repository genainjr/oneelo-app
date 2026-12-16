# Índice de Planos

Este diretório reúne planos de desenvolvimento, desenhos de solução, auditorias e relatórios de execução.

Os documentos abaixo estão ordenados pela data em que foram adicionados ao repositório, do mais recente para o mais antigo. A data representa o primeiro commit do arquivo no histórico atual do Git; documentos ainda não commitados usam a data de criação local.

Ao adicionar um novo documento, inclua-o no início deste índice com a data, o link e o título principal.

## Como Criar um Novo Plano

Todo novo plano de desenvolvimento criado neste repositório **DEVE seguir estritamente o modelo oficial em [PLAN_TEMPLATE.md](PLAN_TEMPLATE.md)**.
- É obrigatório conter a seção `## Etapas de Desenvolvimento` dividida em subseções numeradas (`### Etapa 0 - ...`, `### Etapa 1 - ...`).
- Cada etapa deve conter seu checklist (`- [ ]`) com itens verificáveis, sub-itens também com `- [ ]` (proibido usar bullets simples `- ` sem caixa de marcação), desmembramento granular por arquivo/módulo (proibido condensar múltiplos arquivos num único checkbox) e o `- [ ] Critério de validação da etapa: ...`. Os `Critérios de Aceite Gerais` ao final do plano também devem usar `- [ ]`.
- Não é permitido substituir a estrutura de etapas por agrupamentos genéricos que impeçam o workflow de parada para autorização do usuário entre etapas.

## Dezembro de 2026

| Criação | Documento | Assunto |
|---|---|---|
| 16/12/2026 | [nomenclatura-grupos-customizada-plan.md](nomenclatura-grupos-customizada-plan.md) | Nomenclatura Customizada dos Grupos pelo Administrador (IMP-021 — Concluído) |
| 09/12/2026 | [assinatura-online-contrato-plan.md](assinatura-online-contrato-plan.md) | Assinatura Recorrente Online, Aceite Eletrônico de Contrato e Webhook de Cobrança — Asaas (FT-031 — Implementado; Sandbox/UAT pendente) |
| 09/12/2026 | [agenda-notificacao-inscricao-assistida-plan.md](agenda-notificacao-inscricao-assistida-plan.md) | UX Assertiva de Notificação de Eventos e Inscrição Assistida de Membros sem Login (IMP-020 — Concluído) |
| 08/12/2026 | [inscricoes-confirmacao-eventos-plan.md](inscricoes-confirmacao-eventos-plan.md) | Inscrições, Confirmação de Presença e Check-in com QR Code em Eventos (FT-030 — Planejado) |
| 03/12/2026 | [migracao-pwa-e-oauth-dinamico-plan.md](migracao-pwa-e-oauth-dinamico-plan.md) | Aviso de Migração de Domínio no PWA Antigo e Callback Dinâmico Google OAuth (IMP-016 — Concluído) |
| 01/12/2026 | [pequenos-grupos-celulas-plan.md](pequenos-grupos-celulas-plan.md) | Módulo de Grupos de Crescimento / Pequenos Grupos / Células (FT-028 — Concluído em 02/12/2026) |
| 01/12/2026 | [checklist-primeiros-passos-dashboard-plan.md](checklist-primeiros-passos-dashboard-plan.md) | Checklist Guiado de Primeiros Passos da Igreja no Dashboard (FT-029 — Planejado) |
| 01/12/2026 | [escalas-ministerios-performance-plan.md](escalas-ministerios-performance-plan.md) | Otimização de Performance no Gerenciamento de Escalas e Ministérios (IMP-013 — Concluído) |
| 01/12/2026 | [exportacao-excel-xlsx-plan.md](exportacao-excel-xlsx-plan.md) | Exportação para Excel (`.xlsx`) além de CSV nos 5 Módulos (FT-024 — Concluído) |

## Novembro de 2026

| Criação | Documento | Assunto |
|---|---|---|
| 16/12/2026 | [nomenclatura-grupos-customizada-plan.md](nomenclatura-grupos-customizada-plan.md) | Nomenclatura Customizada dos Grupos pelo Administrador (IMP-021 — Concluído) |
| 30/11/2026 | [suite-regressao-e-testes-por-branch-plan.md](suite-regressao-e-testes-por-branch-plan.md) | Suíte de Regressão Pré-Deploy e Testes Específicos por Branch (IMP-014 — Concluído) |
| 29/11/2026 | [go-to-market-planos-cadastro-landing-plan.md](go-to-market-planos-cadastro-landing-plan.md) | Go-To-Market One Elo: Governança de Planos, Auto-Cadastro Gratuito e Nova Landing Page (FT-025 + FT-026 + FT-027 — Concluído) |
| 29/11/2026 | [refatoracao-sidebar-navegacao-plan.md](refatoracao-sidebar-navegacao-plan.md) | Refatoração da Arquitetura de Informação e UI da Sidebar (IMP-012 — Concluído) |
| 24/11/2026 | [dizimos-ofertas-pix-comprovantes-plan.md](dizimos-ofertas-pix-comprovantes-plan.md) | Dízimos e Ofertas Digitais: PIX, Comprovantes Privados e Conciliação (FT-021 — Concluído) |
| 19/11/2026 | [financeiro-exportacao-pdf-png-plan.md](financeiro-exportacao-pdf-png-plan.md) | Exportação Unificada em PDF na Visualização Financeira (IMP-010 — Concluído) |
| 19/11/2026 | [agenda-visualizacao-empty-state-plan.md](agenda-visualizacao-empty-state-plan.md) | Correção das Chaves de Tradução do Estado Vazio em Visualização Agenda (Concluído) |
| 19/11/2026 | [notificacao-cancelamento-evento-ministerios-plan.md](notificacao-cancelamento-evento-ministerios-plan.md) | Notificação Automática de Cancelamento de Eventos aos Ministérios Vinculados (IMP-011 — Concluído) |
| 19/11/2026 | [pwa-notificacoes-tema-instantaneo-plan.md](pwa-notificacoes-tema-instantaneo-plan.md) | Eliminação do Delay e Flash de Cores Padrão na Tela de Autorização de Notificações do PWA (Concluído) |
| 19/11/2026 | [painel-pessoal-administrador-plan.md](painel-pessoal-administrador-plan.md) | Acesso ao Painel Pessoal para Administradores e Liderança Geral (FT-020 — Concluído) |
| 18/11/2026 | [tema-personalizado-tenant-plan.md](tema-personalizado-tenant-plan.md) | Personalização de Cores e Identidade Visual da Igreja (FT-022 — Concluído) |
| 17/11/2026 | [pwa-tenant-identificacao-login-logoff-plan.md](pwa-tenant-identificacao-login-logoff-plan.md) | Correção de Identificação do Tenant no PWA, Manifesto, Login e Logoff (Concluído) |
| 17/11/2026 | [dashboard-sidebar-dominio-pwa-ajustes-plan.md](dashboard-sidebar-dominio-pwa-ajustes-plan.md) | Ajustes de Empilhamento da Sidebar, Padronização PWA e Domínio Próprio no Link de Cadastro (Concluído) |
| 17/11/2026 | [site-noticias-proporcao-imagem-plan.md](site-noticias-proporcao-imagem-plan.md) | Suporte a Múltiplos Formatos e Proporções de Imagens nos Informativos do Site (Concluído) |
| 17/11/2026 | [financeiro-contas-recorrentes-em-lote-plan.md](financeiro-contas-recorrentes-em-lote-plan.md) | Contas Recorrentes e Parceladas no Módulo Financeiro (Geração em Lote — Concluído) |
| 17/11/2026 | [ciclo-inativacao-reativacao-membro-plan.md](ciclo-inativacao-reativacao-membro-plan.md) | Ciclo Completo de Inativação, Exclusão Coordenada e Reativação de Membros e Usuários (Concluído) |
| 17/11/2026 | [auto-cadastro-familiar-dependente-plan.md](auto-cadastro-familiar-dependente-plan.md) | Fluxo Familiar e Dependente sem Celular Próprio no Auto-Cadastro (Opção A — Concluído) |
| 15/11/2026 | [triagem-atualizacao-duplicidade-membro-plan.md](triagem-atualizacao-duplicidade-membro-plan.md) | Triagem de Auto-Cadastro com Revisão, Atualização de Membro Existente e Fluxo de Acesso (Concluído) |
| 13/11/2026 | [unificacao-tema-tenant-plan.md](unificacao-tema-tenant-plan.md) | Unificação Visual do Tenant (Tema Padrão Obsidiana + Âmbar via Tokens Semânticos — Plano A — Concluído) |
| 13/11/2026 | [site-institucional-tenant-plan.md](site-institucional-tenant-plan.md) | Site Institucional Público do Tenant e Portal da Igreja (FT-019) |
| 12/11/2026 | [novo-membro-auto-cadastro-plan.md](novo-membro-auto-cadastro-plan.md) | Auto-Cadastro Público de Novos Membros e Visitantes com Triagem Pastoral (FT-018) |
| 11/11/2026 | [importacao-membros-planilha-plan.md](importacao-membros-planilha-plan.md) | Importação de Membros em Lote via Planilha (Excel / CSV) |
| 09/11/2026 | [otimizacao-navegacao-transicao-telas-plan.md](otimizacao-navegacao-transicao-telas-plan.md) | Otimização de navegação e transição instantânea de telas no Dashboard |
| 06/11/2026 | [otimizacao-performance-memoria-render-plan.md](otimizacao-performance-memoria-render-plan.md) | Otimização de performance, memória, crons, fila de push e sessão (Render Free & Frontend) |
| 05/11/2026 | [adicionar-escalas-google-agenda-plan.md](adicionar-escalas-google-agenda-plan.md) | Adicionar Escalas e Eventos da Igreja ao Google Agenda, Calendários e Notificações (FT-002) |

## Outubro de 2026

| Criação | Documento | Assunto |
|---|---|---|
| 16/12/2026 | [nomenclatura-grupos-customizada-plan.md](nomenclatura-grupos-customizada-plan.md) | Nomenclatura Customizada dos Grupos pelo Administrador (IMP-021 — Concluído) |
| 31/10/2026 | [filtros-autoaplicaveis-sistema-plan.md](filtros-autoaplicaveis-sistema-plan.md) | Filtros autoaplicáveis unificados e adoção universal do FilterShell (IMP-007+) |
| 20/10/2026 | [agenda-exportacao-pdf-png-plan.md](agenda-exportacao-pdf-png-plan.md) | Exportação e compartilhamento de PDF e PNG para Eventos (Agenda) |
| 16/10/2026 | [escala-export-performance-plan.md](escala-export-performance-plan.md) | Performance da exportação de Escalas (PDF/PNG) no Render Free |
| 14/10/2026 | [plano-compatibilidade-funcoes-escalas.md](plano-compatibilidade-funcoes-escalas.md) | Compatibilidade de funções nas escalas (matriz e segmentos do culto) |
| 14/10/2026 | [escala-export-memory-stability-plan.md](escala-export-memory-stability-plan.md) | Estabilidade de memória da exportação de Escalas |
| 09/10/2026 | [exportacao-pdf-plan.md](exportacao-pdf-plan.md) | Exportação síncrona de PDF e imagens para Escalas e Agenda |

## Julho de 2026

| Criação | Documento | Assunto |
|---|---|---|
| 16/12/2026 | [nomenclatura-grupos-customizada-plan.md](nomenclatura-grupos-customizada-plan.md) | Nomenclatura Customizada dos Grupos pelo Administrador (IMP-021 — Concluído) |
| 23/07/2026 | [financeiro-patrimonial-plan.md](financeiro-patrimonial-plan.md) | Módulo financeiro, permissões e MVP |
| 22/07/2026 | [central-notificacoes-plan.md](central-notificacoes-plan.md) | Central robusta de notificações |
| 22/07/2026 | [central-documentos-plan.md](central-documentos-plan.md) | Central de documentos |
| 19/07/2026 | [eventos-semanais-em-lote-plan.md](eventos-semanais-em-lote-plan.md) | Criação semanal de eventos independentes em lote |
| 19/07/2026 | [ministerios-elegibilidade-escalas-plan.md](ministerios-elegibilidade-escalas-plan.md) | Elegibilidade de ministérios e membros para escalas |
| 27/07/2026 | [escala-evento-workflow-plan.md](escala-evento-workflow-plan.md) | Criação de escalas com base em eventos |
| 18/07/2026 | [tenant-pwa-identity-plan.md](tenant-pwa-identity-plan.md) | PWA com nome e ícone da igreja |
| 17/07/2026 | [phone-password-login-plan.md](phone-password-login-plan.md) | Login com telefone e senha |
| 17/07/2026 | [member-search-activation-birthday-notifications-plan.md](member-search-activation-birthday-notifications-plan.md) | Filtros, convite de ativação e aniversários |
| 16/07/2026 | [new-user-creation-and-onboarding-workflow.md](new-user-creation-and-onboarding-workflow.md) | Novo fluxo de ativação de conta e onboarding |
| 15/07/2026 | [ui-profile-schedule-agenda-fixes-plan.md](ui-profile-schedule-agenda-fixes-plan.md) | Correções de UX, perfil, escalas, agenda e logs |
| 15/07/2026 | [leader-response-notifications-plan.md](leader-response-notifications-plan.md) | Notificações de confirmação e recusa para liderança |
| 13/07/2026 | [social-oauth-login-plan.md](social-oauth-login-plan.md) | Login social com OAuth |
| 13/07/2026 | [pwa-push-foundation-plan.md](pwa-push-foundation-plan.md) | Fortalecimento PWA e push notifications |
| 12/07/2026 | [product-ux-auth-scale-status-plan.md](product-ux-auth-scale-status-plan.md) | Ajustes de UX, PWA, pendências e sessão |
| 11/07/2026 | [refactor-template-generation-pdf.md](refactor-template-generation-pdf.md) | Modernização dos templates de impressão |
| 11/07/2026 | [pwa-app-icon-plan.md](pwa-app-icon-plan.md) | Ícone PWA do aplicativo |
| 11/07/2026 | [midia-membros-tenant-plan.md](midia-membros-tenant-plan.md) | Mídia de membros e tenant com Supabase Storage e Terraform |
| 10/07/2026 | [tenant-plan-limits-plan.md](tenant-plan-limits-plan.md) | Limites por plano do tenant |
| 10/07/2026 | [dashboard-basic-escalas-plan.md](dashboard-basic-escalas-plan.md) | Resumo de escalas para usuário BASIC |
| 10/07/2026 | [dashboard-agenda-summary-plan.md](dashboard-agenda-summary-plan.md) | Resumo de agenda no dashboard |
| 10/07/2026 | [agenda-eventos-publico-plan.md](agenda-eventos-publico-plan.md) | Agenda, tipos de evento e visibilidade |
| 09/07/2026 | [painel-pessoal-basic-plan.md](painel-pessoal-basic-plan.md) | Painel pessoal do usuário BASIC |
| 08/07/2026 | [ministerios-mobile-member-flow-plan.md](ministerios-mobile-member-flow-plan.md) | Fluxo mobile de membros em ministérios |
| 08/07/2026 | [ministerios-agenda-visualizacoes-plan.md](ministerios-agenda-visualizacoes-plan.md) | Visualizações read-only de ministérios e agenda |
| 08/07/2026 | [membros-nome-impressao-plan.md](membros-nome-impressao-plan.md) | Nome de impressão para membros nas escalas |
| 06/07/2026 | [membros-visualizacao-ordenacao-nascimento-plan.md](membros-visualizacao-ordenacao-nascimento-plan.md) | Ordenação de membros por nascimento na visualização |
| 03/07/2026 | [escalas-print-layout-plan.md](escalas-print-layout-plan.md) | Impressão de escalas |
| 01/07/2026 | [domain-rename-option-a-prisma-map-plan.md](domain-rename-option-a-prisma-map-plan.md) | Renomeação física do banco com compatibilidade Prisma |

## Junho de 2026

| Criação | Documento | Assunto |
|---|---|---|
| 16/12/2026 | [nomenclatura-grupos-customizada-plan.md](nomenclatura-grupos-customizada-plan.md) | Nomenclatura Customizada dos Grupos pelo Administrador (IMP-021 — Concluído) |
| 30/06/2026 | [ods-phase-8-1-escalas-report.md](ods-phase-8-1-escalas-report.md) | ODS Fase 8.1: escalas, grid, filtros e campos |
| 30/06/2026 | [ods-membros-management-table-plan.md](ods-membros-management-table-plan.md) | ODS: tabela de gerenciamento de membros |
| 30/06/2026 | [ods-management-header-mobile-actions-plan.md](ods-management-header-mobile-actions-plan.md) | ODS: ações mobile no cabeçalho de gerenciamento |
| 30/06/2026 | [ods-escalas-mobile-management-plan.md](ods-escalas-mobile-management-plan.md) | ODS: gerenciamento mobile de escalas |
| 18/06/2026 | [ods-tier1-visual-report.md](ods-tier1-visual-report.md) | ODS: relatório visual Tier 1 |
| 18/06/2026 | [ods-phase-8-sidebar-report.md](ods-phase-8-sidebar-report.md) | ODS Fase 8: sidebar e navegação |
| 18/06/2026 | [ods-membros-alignment-report.md](ods-membros-alignment-report.md) | ODS: alinhamento da tela de membros |
| 17/06/2026 | [ods-statusbadge-adoption-report.md](ods-statusbadge-adoption-report.md) | ODS: adoção do StatusBadge |
| 17/06/2026 | [ods-phase-7-audit-report.md](ods-phase-7-audit-report.md) | ODS Fase 7: auditoria de visualizações e métricas |
| 16/06/2026 | [ods-plan-consistency-audit.md](ods-plan-consistency-audit.md) | ODS: auditoria de consistência do plano |
| 16/06/2026 | [ods-phase-7-visualizations-report.md](ods-phase-7-visualizations-report.md) | ODS Fase 7: conclusão de visualizações e métricas |
| 16/06/2026 | [ods-phase-6-tables-report.md](ods-phase-6-tables-report.md) | ODS Fase 6: execução de tabelas e listagens |
| 16/06/2026 | [ods-phase-6-closure-plan.md](ods-phase-6-closure-plan.md) | ODS Fase 6: plano de fechamento |
| 16/06/2026 | [ods-phase-6-closure-audit.md](ods-phase-6-closure-audit.md) | ODS Fase 6: auditoria de fechamento |
| 16/06/2026 | [ods-phase-6-4-cards-migration-report.md](ods-phase-6-4-cards-migration-report.md) | ODS Fase 6.4: migração de cards de listagem |
| 16/06/2026 | [ods-phase-6-1-infra-report.md](ods-phase-6-1-infra-report.md) | ODS Fase 6.1: infraestrutura |
| 16/06/2026 | [ods-phase-2-audit.md](ods-phase-2-audit.md) | ODS Fase 2: auditoria de confirmações e feedback |
| 16/06/2026 | [ods-executive-summary.md](ods-executive-summary.md) | ODS: resumo executivo |
| 12/06/2026 | [ods-phase-6-tables-pre-analysis.md](ods-phase-6-tables-pre-analysis.md) | ODS Fase 6: pré-análise de tabelas e listagens |
| 12/06/2026 | [ods-phase-6-tables-design.md](ods-phase-6-tables-design.md) | ODS Fase 6: design de tabelas e listagens |
| 12/06/2026 | [ods-phase-5-crud-modals-report.md](ods-phase-5-crud-modals-report.md) | ODS Fase 5: conclusão dos modais CRUD |
| 12/06/2026 | [ods-phase-5-crud-modals-pre-analysis.md](ods-phase-5-crud-modals-pre-analysis.md) | ODS Fase 5: pré-análise dos modais CRUD |
| 12/06/2026 | [ods-phase-5-crud-modals-design.md](ods-phase-5-crud-modals-design.md) | ODS Fase 5: design dos modais CRUD |
| 12/06/2026 | [ods-phase-5-crud-modals-audit.md](ods-phase-5-crud-modals-audit.md) | ODS Fase 5: auditoria dos modais CRUD |
| 12/06/2026 | [ods-phase-4-filters-report.md](ods-phase-4-filters-report.md) | ODS Fase 4: implementação de filtros |
| 12/06/2026 | [ods-phase-4-filters-pre-analysis.md](ods-phase-4-filters-pre-analysis.md) | ODS Fase 4: pré-análise de filtros |
| 12/06/2026 | [ods-phase-4-filters-design.md](ods-phase-4-filters-design.md) | ODS Fase 4: design da solução de filtros |
| 12/06/2026 | [ods-phase-4-audit.md](ods-phase-4-audit.md) | ODS Fase 4: auditoria de filtros |
| 12/06/2026 | [ods-phase-3-pre-analysis.md](ods-phase-3-pre-analysis.md) | ODS Fase 3: pré-análise de exportações |
| 12/06/2026 | [ods-phase-3-export-report.md](ods-phase-3-export-report.md) | ODS Fase 3: relatório final de exportações |
| 12/06/2026 | [ods-phase-3-design.md](ods-phase-3-design.md) | ODS Fase 3: design da solução de exportações |
| 12/06/2026 | [ods-phase-3-audit.md](ods-phase-3-audit.md) | ODS Fase 3: auditoria de exportações |
| 12/06/2026 | [ods-phase-2-pre-analysis.md](ods-phase-2-pre-analysis.md) | ODS Fase 2: pré-análise de confirmações e feedback |
| 12/06/2026 | [ods-phase-2-feedback-report.md](ods-phase-2-feedback-report.md) | ODS Fase 2: relatório de confirmações e feedback |
| 12/06/2026 | [ods-phase-2-execution-plan.md](ods-phase-2-execution-plan.md) | ODS Fase 2: plano de execução |
| 12/06/2026 | [ods-phase-1-foundations-report.md](ods-phase-1-foundations-report.md) | ODS Fase 1: relatório de fundamentos |
| 12/06/2026 | [ods-phase-1-audit-fixes.md](ods-phase-1-audit-fixes.md) | ODS Fase 1: correções da auditoria |
| 12/06/2026 | [ods-phase-0-baseline.md](ods-phase-0-baseline.md) | ODS Fase 0: baseline |
| 12/06/2026 | [ods-independent-audit.md](ods-independent-audit.md) | ODS: auditoria independente da refatoração |
| 12/06/2026 | [ods-current-status.md](ods-current-status.md) | ODS: status atual |
| 11/06/2026 | [portal-member-scale-visualizations-plan.md](portal-member-scale-visualizations-plan.md) | Visualizações de membros e escalas no portal |
| 11/06/2026 | [ods-refactoring-plan.md](ods-refactoring-plan.md) | Refatoração para o OneElo Design System |
| 09/06/2026 | [rbac-navigation-experience-plan.md](rbac-navigation-experience-plan.md) | RBAC, navegação e experiência por perfil |
| 09/06/2026 | [member-audit-cookie-fixes-plan.md](member-audit-cookie-fixes-plan.md) | Membro excluído, IP real e cookie seguro |
| 08/06/2026 | [security-fixes-plan.md](security-fixes-plan.md) | Correções de segurança |
| 08/06/2026 | [financial-groups-plan.md](financial-groups-plan.md) | Módulos financeiro e grupo de crescimento |
| 08/06/2026 | [accordion-export-plan.md](accordion-export-plan.md) | Accordion genérico e telas de exportação |
| 07/06/2026 | [super-admin-plan.md](super-admin-plan.md) | Painel Super Admin |
| 07/06/2026 | [landing-page-plan.md](landing-page-plan.md) | Landing page |

