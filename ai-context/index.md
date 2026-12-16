# Repository AI Context Manifest

Este repositorio contem a documentacao de contexto da IA para o projeto Oneelo, um SaaS de gestao para igrejas.

---

## Dominios Principais

- Multi-tenancy e limites de plano.
- Gestao de membros, tags e soft delete.
- Ministerios, lideranca contextual e funcoes por membro.
- Escalas, confirmacao de presenca e experiencia do membro.
- Eventos e agenda.
- Auditoria e seguranca.
- Super Admin da plataforma Lookup Labs.

---

## Mapa de Dominios (ponto de partida para localizar codigo)

API: `apps/api/src/modules/<modulo>` | Web: `apps/web/src/app/(dashboard)/<rota>` | Schema: `apps/api/prisma/schema.prisma`

| Dominio | API (`modules/`) | Web (`app/(dashboard)/`) |
|---|---|---|
| Membros e tags | `membros`, `tags` | `membros`, `meu-perfil` |
| Ministerios | `ministerios` | `ministerios` |
| Escalas | `escalas` | `escalas`, `minhas-escalas` |
| Grupos | `grupos` | `grupos` |
| Eventos e agenda | `eventos` | `agenda` |
| Financeiro (contas, transacoes, contribuicoes, PIX) | `financeiro` | `financeiro`, `minhas-contribuicoes` |
| Documentos | `documents` | `documentos` |
| Dashboard e painel pessoal | `dashboard` | `dashboard`, `personal-panel` |
| Notificacoes e PWA | `notifications`, `pwa` | `configuracoes/notificacoes` |
| Site publico do tenant | `website` | `configuracoes/site`, `app/[slug]` |
| Auth, signup e leads | `auth`, `signup`, `leads` | `app/(auth)`, `app/signup`, `app/comecar` |
| Super Admin | `super-admin` | `app/(admin)` |
| Integracoes | (ver backlog) | `integracoes` |

Notas:
- Assinatura online e Asaas **ainda nao estao implementados**; existem apenas no backlog (`backlog/assinatura-online-contrato.md`).
- Padroes de tela (tabelas, forms, CRUD) ficam em `ai-core/skills/oneelo-design-system/`.
- Atualizar este mapa ao criar ou renomear um modulo.

---

## Arquitetura Primaria

- Backend: NestJS, Prisma e PostgreSQL.
- Frontend: Next.js App Router.
- Autenticacao: JWT em cookie HTTP-only.
- RBAC: `User.role` para permissao global e `MinisterioMembro.role` para permissao ministerial.

---

## Contextos Importantes

- [Visao Geral da Arquitetura](architecture/overview.md)
- [Decisoes de RBAC](architecture/rbac-decisions.md)
- [Dicionario de Modelos](database/models.md)
- [Matriz de Permissoes](backlog/permissions-matrix.md)
- [Regras de Negocio e Validacoes](business-rules/validation-rules.md)
- [Regras de Navegacao e Sidebar](frontend/navigation-rules.md)
- [Workflow Padrao de Desenvolvimento com IA (Lookup Labs)](workflows/WORKFLOW.md)
- [Workflow Padrão de Desenvolvimento (SDD + Verification-First)](workflows/WORKFLOW.md)
- [Workflow de Bugfix](workflows/bugfix.md)
- [Desenvolvimento Paralelo com Git Worktree](workflows/git-worktree.md)
- [Plano RBAC, Navegacao e Experiencia](plans/rbac-navigation-experience-plan.md)
- [Plano de Visualizacoes de Membros e Escalas](plans/portal-member-scale-visualizations-plan.md)
- [Backlog Tecnico](backlog/README.md)
- [Plano de Desenvolvimento Original](../plano_desenvolvimento_ideal_markdown.md)
---

## Product

- [Visão Geral](product/oneelo-overview.md)
- [Módulos](product/oneelo-modules.md)
- [Papéis e Permissões](product/oneelo-roles-and-permissions.md)
- [Multi-tenancy](product/oneelo-multitenancy.md)
- [Status do ODS](product/ods-current-status.md)

---
## Decisoes Consolidadas

- Os enums de `Role` permanecem `ADMIN`, `STAFF`, `BASIC` e `SUPER_ADMIN`.
- Labels amigaveis devem ser resolvidas na UI/i18n.
- `BASIC` comum nao acessa areas administrativas.
- `BASIC` lider/co-lider ganha poderes apenas nos ministerios onde possui `LEADER` ou `ASSISTANT_LEADER`.
- Backend e a fonte de verdade de autorizacao.
- Sidebar inicia com secoes internas recolhidas por padrao.
