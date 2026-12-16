# Backlog - Assinatura Online, Aceite de Contrato e Gestão de Inadimplência

### FT-031 Assinatura Recorrente Online, Aceite Eletrônico de Contrato e Webhook de Cobrança

- **Prioridade**: alta (automação de receita, cobrança recorrente e controle de inadimplência para planos pagos)
- **Status**: implementado (aguardando smoke test Sandbox Asaas e UAT)
- **Fase**: evolução comercial e billing SaaS (complementa `FT-025`, `FT-026` e `FT-027`)
- **Categoria**: produto / comercial / pagamentos / infraestrutura / compliance
- **Esforço estimado**: médio-alto

---

## 1. Contexto

Com a governança de planos (`FT-025`), auto-cadastro gratuito (`FT-026`) e nova Landing Page (`FT-027`), o One Elo já capta igrejas no plano `GRATUITO` e encaminha contratações/upgrades pagos para o atendimento comercial.

Para escalar vendas recorrentes sem operação manual de cobrança todo mês (envio manual de chave PIX/boletos e alteração manual de `Tenant.plano` / `Tenant.statusAssinatura` no `/admin`), é necessário integrar um **gateway de assinaturas recorrentes brasileiro** diretamente no painel da igreja, acompanhado de **aceite eletrônico de contrato** e **tratamento seguro de inadimplência**.

---

## 2. Escopo Funcional Previsto

### 2.1. Painel "Plano & Assinatura" para o `ADMIN` (`/configuracoes` ou `/configuracoes/assinatura`)
- Visível exclusivamente para `Role.ADMIN`:
  - Exibe plano atual (`Gratuito`, `Essencial`, `Profissional`), ciclo (`Mensal` ou `Anual`), status (`ATIVA`, `TRIAL`, `SUSPENSA`, `CANCELADA`), consumo de cotas (membros ativos vs. limite, gestores, ministérios) e data da próxima renovação;
  - Seletor para **contratar ou fazer upgrade/downgrade** entre `BASICO` (**R$ 89/mês** ou **R$ 74/mês no anual**) e `PROFISSIONAL` (**R$ 149/mês** ou **R$ 124/mês no anual**);
  - Histórico de faturas/cobranças com link direto para 2ª via de Boleto, QR Code PIX ou recibo;
  - Ação explícita de **cancelamento ao fim do ciclo vigente** (sem fidelidade obrigatória no plano mensal, conforme compromisso comercial da `FT-025`).

### 2.2. Aceite Eletrônico de Contrato (Compliance Jurídico)
- Antes de concluir a primeira assinatura paga (ou troca para ciclo anual):
  - Exibir resumo objetivo do contrato de licenciamento SaaS + link para leitura integral (incluindo cláusulas LGPD e ausência de intermediação sobre dízimos/ofertas);
  - Gravar aceite rastreável em banco (`contractAcceptedAt`, `contractVersion`, `contractAcceptedByUserId`, `contractAcceptedIp`, `billingCycle`).

### 2.3. Integração com Gateway de Assinaturas (Recomendado: Asaas)
- **Por que Asaas como provedor inicial:** suporta nativamente **Boleto Bancário** (muito exigido por tesourarias de igrejas com CNPJ), **PIX recorrente/avulso** e **Cartão de Crédito** com régua automática de cobrança por e-mail/WhatsApp e emissão de NFS-e opcional.
- **Decisões fechadas para o MVP:**
  - **Meios de pagamento habilitados:** **PIX, Boleto Bancário e Cartão de Crédito** desde o início.
  - **Modelo de entrada:** **Sem trial automático** — a igreja inicia no plano `GRATUITO` e realiza upgrade direto para `BASICO` ou `PROFISSIONAL` quando desejar.
  - **Carência e inadimplência:** **7 dias corridos de carência** após o vencimento (`PAYMENT_OVERDUE`) com banner de aviso para o `ADMIN`; após expirar a carência sem pagamento, a assinatura passa para `statusAssinatura: SUSPENSA`.
- **Abstração de Gateway (`BillingProvider`):** isolar a integração atrás de interface interna para permitir troca futura sem acoplar regras de negócio.
- **Webhook Autenticado (`POST /api/webhooks/billing/asaas`):**
  - Validação estrita de token/assinatura do webhook + idempotência por `eventId`;
  - Eventos tratados:
    - `PAYMENT_CONFIRMED` / `PAYMENT_RECEIVED` → ativa/renova assinatura (`statusAssinatura: ATIVA`), aplica o `plano` contratado e revalida cache/limites;
    - `PAYMENT_OVERDUE` → inicia período de carência de **7 dias corridos** com banner de aviso para o `ADMIN`, sem bloquear imediatamente a igreja no domingo;
    - Após expirar os **7 dias de carência** sem pagamento → marca `statusAssinatura: SUSPENSA` (preservando 100% dos dados);
    - `SUBSCRIPTION_DELETED` / cancelamento confirmado → agenda encerramento ao fim do período pago (`CANCELADA` ou retorno ao `GRATUITO` conforme regra).

### 2.4. Proteção de Dados em Inadimplência (Regra de Ouro)
- **Nunca apagar ou corromper dados da igreja** em caso de atraso ou cancelamento.
- Em status `SUSPENSA`, bloquear apenas novas escritas administrativas (ou aplicar *soft-lock* para `GRATUITO`), mantendo acesso à tela de regularização da assinatura para o `ADMIN` quitar a fatura pendente e destravar o acesso instantaneamente via webhook.

---

## 3. Impacto Esperado

- Automatiza todo o ciclo comercial recorrente (contratação, cobrança via PIX/Boleto/Cartão, renovação e baixa) sem depender de conferência manual no `/admin`.
- Dá segurança jurídica formal (aceite eletrônico rastreável) desde o momento da adesão ao plano pago.

---

## Referências Relacionadas

- **Governança Oficial de Planos e Preços:** [governanca-planos-precos.md](governanca-planos-precos.md) (`FT-025`)
- **Auto-Cadastro Self-Service Gratuito:** [auto-cadastro-igreja-gratuito.md](auto-cadastro-igreja-gratuito.md) (`FT-026`)
