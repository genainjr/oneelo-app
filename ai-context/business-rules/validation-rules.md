# Regras de Negocio e Validacoes do SaaS

Este documento descreve regras operacionais, validacoes estruturais e controle de permissao do SaaS de gestao para igrejas.

---

## 1. Permissoes e RBAC

O backend e a fonte de verdade para autorizacao. O frontend pode ocultar menus e acoes, mas nunca deve ser considerado barreira de seguranca.

Perfis globais:

- `ADMIN`: administrador do tenant.
- `STAFF`: equipe operacional global do tenant.
- `BASIC`: membro comum; pode ganhar poderes contextuais por ministerio.
- `SUPER_ADMIN`: administrador da plataforma Lookup Labs.

Papeis ministeriais:

- `LEADER`: lider do ministerio.
- `ASSISTANT_LEADER`: co-lider do ministerio.
- `MEMBER`: participante.

### Matriz resumida

| Acao | ADMIN | STAFF | BASIC lider/co-lider | BASIC comum |
|---|---:|---:|---:|---:|
| Gerir membros globais | sim | sim | nao | nao |
| Visualizar membros globais | sim | sim | nao | nao |
| Visualizar membros do proprio ministerio | sim | sim | sim | nao |
| Gerir ministerios | sim | sim | nao | nao |
| Gerir membros do proprio ministerio | sim | sim | sim | nao |
| Promover alguem a `LEADER` | sim | sim | nao | nao |
| Promover alguem a `ASSISTANT_LEADER` | sim | sim | sim, com restricoes | nao |
| Gerir escalas do proprio ministerio | sim | sim | sim | nao |
| Visualizar escalas do proprio ministerio | sim | sim | sim | nao |
| Confirmar/recusar propria escala | sim | sim | sim | sim |
| Ver perfil proprio | sim | sim | sim | sim |
| Alterar propria senha | sim | sim | sim | sim |

Detalhes completos: `ai-context/backlog/permissions-matrix.md`.

### Regra contextual de ministerio

Um usuario `BASIC` so pode gerir um ministerio quando:

1. possui `memberId`;
2. participa do ministerio por `MinisterioMembro`;
3. seu `MinisterioMembro.role` e `LEADER` ou `ASSISTANT_LEADER`.

A validacao deve ser feita no backend via `AuthorizationService` quando a regra depende de carregar uma entidade para descobrir o `ministerioId`.

Regras de seguranca para lider/co-lider:

- Pode adicionar membros ao proprio ministerio.
- Pode adicionar como `MEMBER` ou `ASSISTANT_LEADER`.
- Nao pode definir `LEADER`.
- Nao pode alterar/remover outro `LEADER`.
- Nao pode alterar o proprio papel ministerial.
- Nao pode agir em ministerios onde nao lidera/co-lidera.

---

## 2. Limitacao de Membros Ativos por Plano

Para controle de uso do SaaS, a insercao de novos membros respeita as regras oficiais de plano do Tenant centralizadas em `src/common/utils/tenant-plan.ts`.

Limites oficiais por plano:
- `GRATUITO`: padrao de **50 membros** ativos.
- `BASICO`: padrao de **200 membros** ativos.
- `PROFISSIONAL`: membros **ilimitados** (nunca bloqueia novos cadastros).

Overrides contratuais:
- Para planos `GRATUITO` e `BASICO`, caso `Tenant.limiteMembros` possua um valor superior ao teto padrao do plano, o valor maior prevalece (`getEffectiveMemberLimit`).
- Para o plano `PROFISSIONAL`, o limite efetivo e sempre `null` (ilimitado), independentemente de qualquer valor numerico residual no banco.

Fluxo de validacao (`canAddMember`):
1. Buscar o tenant autenticado.
2. Contar membros com status `ATIVO` do tenant (`deletedAt: null`).
3. Se `isUnlimitedMembers(tenant.plano)` for verdadeiro, autorizar imediatamente.
4. Caso contrario, se `totalAtivos >= limiteEfetivo`, retornar `400 Bad Request` com mensagem descritiva orientando o upgrade de plano.

A quota bloqueia apenas a criacao de novos membros, nunca bloqueando atualizacao ou inativacao de membros existentes.

---

## 3. Soft Delete, Inatividade e Reativacao Coordenada de Membros e Usuarios

Membros nao devem ser removidos fisicamente quando ha historico operacional associado.

- Exclusao logica: preencher `deletedAt`, remover foto do storage e desvincular ministerios, funcoes e tags.
- Exclusao coordenada de usuario (`remove` / `bulkRemove`):
  - Contas `ADMIN`/`STAFF` nunca tem acesso desativado nem excluido na remocao do membro (apenas desvinculam `memberId: null`).
  - Contas `BASIC` (quando marcada a opcao na confirmacao, habilitada por padrao): se ainda `PENDING` e sem referencias restritas (`AuditLog`, `EscalaItem`, `FinancialTransaction`, `FinancePermission`), sao removidas liberando e-mail e telefone para novos cadastros; se ja tiveram uso/historico, sao desativadas (`DISABLED`), desvinculadas (`memberId: null`) e liberam `telefoneLogin: null`.
- Inativacao coordenada na edicao (`PATCH /api/membros/:id`):
  - Ao alterar status para `INATIVO` ou `TRANSFERIDO` com `desativarUsuario: true`, contas `BASIC` sao marcadas como `DISABLED` mantendo `email`, `telefoneLogin` e `memberId` preservados para eventual retorno (contas `ADMIN`/`STAFF` permanecem protegidas com `403 Forbidden` se solicitada desativacao).
  - Ao retornar um membro nao-ativo (`INATIVO`, `TRANSFERIDO`, `VISITANTE`) para `ATIVO`, valida-se novamente a cota de membros ativos do plano e, com `reativarUsuario: true`, reativa-se a conta `BASIC` `DISABLED` para `PENDING` gerando link de 72h.
- Retorno de ex-membros na triagem (`/join/[slug]` e `/membros?tab=fichas`):
  - A checagem de duplicidade considera registros `ATIVO`, `VISITANTE`, `INATIVO` e `TRANSFERIDO` (`deletedAt: null`), priorizando correspondencia de nome exato e depois cadastros ativos em multiplos matches.
  - A reativacao de uma conta `DISABLED` na triagem exige confirmacao explicita (`reativarUsuarioDesativado: true`), redefine a conta para `PENDING` com limpeza de `senhaHash`, novo link 72h e revogacao de vínculo social anterior se o e-mail mudar.
- Leitura: o Prisma estendido filtra `deletedAt: null`.
- Atualizacao/visualizacao de membro excluido deve retornar `404 Not Found`.

---

## 4. Validacao Estrutural e Sanitizacao

Todas as rotas de escrita devem usar DTOs validados pelo `ValidationPipe`.

### Membro

- `nome`: obrigatorio.
- `email`: opcional, formato valido quando informado.
- `whatsapp`: opcional, formato de telefone.
- `status`: valor valido de `StatusMembro`.

### User

- `email`: obrigatorio e unico no escopo correto.
- `telefoneLogin`: opcional, unico globalmente e persistido em E.164 com DDI; pertence a `User` e nao a `Membro`.
- `Membro.whatsapp` continua sendo contato e nunca deve ser sincronizado automaticamente com `User.telefoneLogin`; no cadastro de usuario, pode apenas preencher o campo vazio como sugestao editavel antes da confirmacao do administrador.
- `status`: `PENDING`, `ACTIVE` ou `DISABLED`; login diario so e permitido para `ACTIVE`.
- `senha`: minimo definido pelo DTO quando informada; persistida como `senhaHash`.
- `senhaHash`: pode ser nula enquanto a conta estiver pendente ou quando o acesso for exclusivamente social.
- Criacao de usuario do tenant pode omitir senha; nesse caso a conta nasce `PENDING` e recebe link de ativacao.
- Link de ativacao deve armazenar apenas hash do token, ter expiracao e ser de uso unico.
- Alteracao da propria senha exige senha atual valida e nova senha com minimo definido pelo DTO.
- Conta autenticada por provedor social e ainda sem `senhaHash` pode criar a primeira senha sem informar senha atual; o backend exige ao menos um provedor ativo nesse caso.
- `role`: valor valido de `Role`.
- `memberId`: opcional; quando usado por `BASIC`, viabiliza permissoes contextuais de ministerio.

#### Ciclo de acesso e ativacao

- `PENDING`: nao permite login diario por senha ou provedor social.
- `ACTIVE`: permite login somente quando existe `senhaHash` ou ao menos um `UserAuthProvider` ativo.
- `DISABLED`: bloqueia login por senha e social com orientacao para procurar o administrador.
- O guard autenticado consulta o estado atual do usuario e do tenant; desativacoes bloqueiam tambem sessoes JWT ja emitidas.
- O administrador nao pode mudar um usuario para `ACTIVE` sem senha e sem provedor social ativo.
- A criacao sem senha gera token aleatorio, persiste somente seu hash e define expiracao de 72 horas.
- Regenerar o link substitui o hash anterior; portanto, somente o link mais recente permanece valido.
- Ativacao por senha ou Google preenche `activatedAt`, remove os dados do token e cria a sessao autenticada.
- Um token expirado, reutilizado, substituido ou pertencente a usuario que deixou de ser `PENDING` deve ser rejeitado.

#### Login e ativacao social

- Login Google diario exige usuario `ACTIVE` e vinculo `UserAuthProvider` ativo.
- O primeiro vinculo diario exige e-mail Google verificado, usuario interno preexistente com o mesmo e-mail e confirmacao explicita.
- A ativacao Google de usuario `PENDING` so pode comecar pelo link de ativacao valido.
- Na ativacao Google, o e-mail verificado deve ser igual ao e-mail do usuario pendente.
- Identidade Google ja vinculada a outro usuario e conflito de provedor devem bloquear a ativacao.
- O fluxo de login social nao cria usuarios internos automaticamente.
- Um provedor nao pode ser removido se isso deixar um usuario `ACTIVE` sem senha e sem outro provedor ativo.

#### Login por telefone e senha

- O login tenant aceita e-mail ou `telefoneLogin` com a mesma `senhaHash`.
- Telefone deve ser normalizado pelo backend antes da gravacao, verificacao de unicidade e consulta.
- A web usa o idioma apenas para sugerir o pais inicial, permite troca de pais e converte o numero nacional para E.164 antes do envio.
- O endpoint aceita temporariamente o payload legado `{ email, senha }` e usa `{ identificador, senha }` como contrato novo.
- Telefone sozinho nao e forma valida de acesso: usuario precisa possuir `senhaHash`.
- Autogestao do telefone exige usuario `ACTIVE`, tenant ativo e confirmacao da senha atual.
- Usuario exclusivamente social precisa criar sua primeira senha antes de cadastrar telefone de login.
- Erros de credencial nao devem revelar se e-mail ou telefone esta cadastrado.
- SMS, OTP e recuperacao por telefone permanecem fora desta entrega.

#### Onboarding inicial

- Quando `NEXT_PUBLIC_ONBOARDING_ENABLED=true`, todo usuario autenticado com `onboardingCompletedAt = null` deve ser direcionado para `/onboarding`.
- Com a flag ausente ou igual a `false`, nenhuma verificacao de onboarding bloqueia login, ativacao ou navegacao autenticada.
- A migration e o seed nao preenchem `onboardingCompletedAt`; usuarios existentes tambem passam pelo fluxo.
- O campo e gravado somente ao concluir a ultima etapa e seguir para a revisao em Meu Perfil.
- Fora do iOS, indisponibilidade de instalacao PWA ou notificacoes nao pode bloquear a conclusao.
- No Safari do iOS, o usuario precisa adicionar o PWA e abri-lo pelo icone antes de avancar para notificacoes.
- Permissao de notificacoes continua opcional em todas as plataformas.

#### Notificacoes de aniversario

- O backend executa o job diariamente as 08:00 no fuso `America/Sao_Paulo`.
- Somente membros ativos, nao excluidos e com data de nascimento participam da selecao.
- O aniversariante com usuario ativo recebe uma mensagem pessoal vinculada ao tenant.
- Os demais membros com usuario ativo recebem uma unica mensagem por tenant, consolidada quando houver mais de um aniversariante.
- O envio reutiliza `PushSubscription` e `NotificationsService.sendToUsers`; nao existe persistencia adicional de notificacoes.
- Usuarios sem subscription push ativa nao recebem o push, sem bloquear o processamento dos demais.

### Ministerio

- `nome`: obrigatorio.
- `tenantId`: sempre derivado da sessao no backend.
- `ativo`: usado para arquivamento logico.
- `usaEscalas`: controla novas escalas e novas necessidades de escala; default `true`.
- Ao desativar `usaEscalas`, bloquear se houver evento `AGENDADO`, do dia atual em diante no fuso `America/Sao_Paulo`, com `requerEscala = true`.
- Escalas existentes permanecem visiveis e gerenciaveis mesmo depois da desativacao.

### MinisterioMembro

- `ministerioId`: ministerio do mesmo tenant.
- `membroId`: membro do mesmo tenant.
- `role`: `LEADER`, `ASSISTANT_LEADER` ou `MEMBER`.
- `podeSerEscalado`: elegibilidade contextual para escalas; default `true`.
- Sem funcoes configuradas, um vinculo elegivel pode atuar em todas as funcoes; com funcoes, somente nas selecionadas.
- Alteracoes de papel devem obedecer a matriz RBAC.

### Escala

- `ministerioId`: ministerio ativo, do mesmo tenant e com `usaEscalas = true` para novas escalas.
- `data`: data valida.
- Mutacoes devem validar permissao sobre o ministerio da escala.
- Visualizacoes administrativas de escala devem respeitar o mesmo escopo de
  ministerio usado para gestao.
- A visualizacao individual de escalas deve retornar somente itens vinculados ao
  `memberId` do usuario autenticado.

### Evento em lote

- `POST /api/eventos/lote` preserva as mesmas permissões e validações ministeriais da criação individual.
- O lote contém de 1 a 200 ocorrências e cobre uma janela máxima de 366 dias.
- Cada ocorrência exige `dataInicio` ISO; `dataFim`, quando informada, deve ser posterior e permanecer no mesmo dia operacional em `America/Sao_Paulo`.
- Datas iniciais repetidas no mesmo payload são rejeitadas.
- Evento existente com o mesmo título normalizado e a mesma data inicial bloqueia todo o lote e retorna as datas conflitantes.
- Todas as ocorrências e relações ministeriais são criadas em uma única transação.
- As ocorrências são eventos independentes; não existe série persistida, edição coletiva ou criação automática de escala.

### Inscricoes e Check-in em Eventos (`FT-030`)

- `permitirInscricaoPublica = true` exige `aceitaInscricao = true`, `tipo = GERAL` e plano `PROFISSIONAL`.
- Lotacao (`limiteVagas`) e serializada via `SELECT ... FROM tb_event ... FOR UPDATE` em `$transaction`, impedindo *overbooking* concorrente; cancelamentos antes do inicio (`dataInicio`) liberam vagas automaticamente.
- Inscricoes publicas normalizam WhatsApp em E.164, permitem familiares no mesmo WhatsApp com `nomeNormalizado` distinto, retornam `409 DUPLICATE_EVENT_REGISTRATION` (com `existingTicket`) para mesma pessoa e contam com `@Throttle`, honeypot silencioso e `TurnstileService`.
- Check-in (`POST /api/eventos/:id/checkin`) valida pertencimento ao evento/tenant, bloqueia evento `CANCELADO` e sinaliza `alreadyCheckedIn: true` em tentativas duplicadas.
- Conversao em visitante (`ADMIN`/`STAFF`) deduplica por WhatsApp E.164 em `Membro` (`deletedAt: null`) sem sobrescrever cadastros existentes e registra `AuditLog`.
- Alteracoes de data/horario/local ou cancelamento notificam membros com inscricao `CONFIRMADA`.

### EscalaItem e Conflitos de Escala

- `membroId`: membro ativo do mesmo tenant.
- O membro deve pertencer ao ministerio da escala e ter `podeSerEscalado = true`.
- A funcao deve pertencer ao ministerio e respeitar as funcoes configuradas no vinculo.
- `funcao`: obrigatoria quando a escala usa funcao textual.
- Confirmacao/recusa deve ser limitada ao proprio membro escalado, exceto quando a regra do modulo permitir administracao por gestor.
- **Validação de Função Repetida**: a mesma pessoa não pode ser alocada na mesma função no mesmo dia (bloqueio incondicional).
- **Segmentos do Culto (`SegmentoCulto`)**:
  - Definem os momentos litúrgicos institucionais do culto (ex: Acolhimento, Louvor, Avisos, Palavra, Encerramento).
  - Funções sem segmentos vinculados são avaliadas como presentes em todos os segmentos.
- **Matriz de Compatibilidade (`CompatibilidadeFuncao`)**:
  - Avaliada quando duas funções alocadas para o mesmo membro no mesmo dia e horário compartilham ao menos um segmento do culto.
  - Regra `PERMITIR`: alocação aceita diretamente.
  - Regra `AVISAR`: retorna HTTP 409 tipado com `requerConfirmacao: true`. Caso o operador confirme (`confirmarAvisos: true`), a alocação é salva e registrada em `AuditLog`.
  - Ausência de regra cadastrada: bloqueio estrito com HTTP 409 informando a sobreposição de funções sem autorização.
- **Aviso de Transição de Local Físico**:
  - Quando duas funções atuam em segmentos adjacentes/consecutivos e possuem locais de atuação (`localAtuacao`) preenchidos e distintos (ex: Palco → Salinha Infantil), gera aviso operacional de deslocamento físico exigindo confirmação.
- **Isolamento de Horários**:
  - Eventos em horários distintos no mesmo dia não geram conflito mútuo (ex: EBD matutina e Culto noturno).
- **Gestão e Permissões**:
  - Somente `ADMIN` e `STAFF` configuram os segmentos do culto e a matriz de compatibilidade institucional em `/configuracoes`.
  - A vinculação de segmentos e local de atuação de cada função ministerial é realizada em `/ministerios`.

### Assinatura Online, Contrato e Inadimplência (`FT-031`)

- **Sem trial automático:** toda igreja inicia no plano `GRATUITO` e realiza upgrade direto quando desejar.
- **Aceite eletrônico obrigatório:** antes da primeira assinatura paga ou troca de ciclo mensal para anual, o `ADMIN` deve aceitar a versão vigente do contrato (`SUBSCRIPTION_CONTRACT_VERSION`), gravando `contractAcceptedAt`, `contractVersion`, `contractAcceptedByUserId`, `contractAcceptedIp` e `billingCycle`.
- **Preços autoritativos:** valores cobrados são calculados exclusivamente no servidor (`BILLING_PRICES` em `tenant-plan.ts`): `BASICO` (R$ 89/mês ou R$ 888/ano) e `PROFISSIONAL` (R$ 149/mês ou R$ 1.488/ano).
- **Upgrade vs. Downgrade/Ciclo:** upgrade entre planos pagos gera cobrança pró-rata proporcional aos dias restantes (se `>= R$ 5,00`); downgrade e troca de ciclo valem na próxima renovação.
- **Carência e suspensão:** `PAYMENT_OVERDUE` inicia carência de **7 dias corridos** com banner de aviso para o `ADMIN`. Expirados os 7 dias sem pagamento, a assinatura passa para `SUSPENSA` com soft-lock para capacidades do `GRATUITO`, preservando 100% dos dados e mantendo `/configuracoes/assinatura` acessível para regularização e reativação instantânea via webhook.
- **Cancelamento:** mantém acesso pago até `currentPeriodEnd`; ao encerrar o período, retorna ao `GRATUITO` com `statusAssinatura: ATIVA`.

---

## 5. Navegacao por Perfil

- `BASIC` comum entra por padrao em `/minhas-escalas`.
- `BASIC` comum nao deve acessar dashboard administrativo, membros, financeiro, grupos, integracoes ou configuracoes.
- `BASIC` lider/co-lider ve `Ministerios` e `Escalas`, com escopo limitado aos seus ministerios.
- A sidebar deve iniciar com secoes internas recolhidas por padrao.

Detalhes: `ai-context/frontend/navigation-rules.md`.
