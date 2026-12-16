# Roteiro de Smoke Test — Asaas Sandbox (FT-031)

> **Importante:** Nunca commitar `ASAAS_API_KEY` ou `ASAAS_WEBHOOK_TOKEN` no repositório. Configure apenas no `.env` local ou painel do Render.

## 1. Variáveis de Ambiente Locais (`apps/api/.env`)

```env
BILLING_PROVIDER=asaas
BILLING_ONLINE_ENABLED=true
ASAAS_API_URL=https://api-sandbox.asaas.com/v3
ASAAS_API_KEY=<SUA_CHAVE_SANDBOX>
ASAAS_WEBHOOK_TOKEN=<SEU_TOKEN_SECRETO_WEBHOOK>
```

## 2. Expor Webhook Local e Cadastrar no Sandbox Asaas

1. Inicie a API (`npm.cmd run start:dev -w apps/api`) e o Web (`npm.cmd run dev -w apps/web`).
2. Exponha a porta da API com túnel HTTPS (ex.: `ngrok http 4001`).
3. No painel Sandbox do Asaas (`Configurações > Integrações > Webhooks`), cadastre:
   - **URL:** `https://<seu-tunel>/api/webhooks/billing/asaas`
   - **Token de autenticação (`asaas-access-token`):** o mesmo valor de `ASAAS_WEBHOOK_TOKEN`
   - **Eventos:** `PAYMENT_CREATED`, `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_OVERDUE`, `PAYMENT_DELETED`, `PAYMENT_REFUNDED`, `SUBSCRIPTION_DELETED`, `SUBSCRIPTION_INACTIVATED`.

## 3. Cenários de Validação

1. **Contratação (GRATUITO → Essencial Mensal):**
   - Acesse `/configuracoes/assinatura` como `ADMIN`.
   - Salve CPF/CNPJ + razão social + e-mail financeiro.
   - Selecione **Essencial Mensal**, aceite o contrato e abra a `invoiceUrl`.
   - Pague via PIX/Boleto/Cartão no Sandbox → confirme `BillingWebhookEvent` `PROCESSED` e `Tenant.plano = BASICO`, `statusAssinatura = ATIVA`.
2. **Inadimplência e Carência (7 dias):**
   - Dispare/simule `PAYMENT_OVERDUE` → banner amarelo de carência aparece para o `ADMIN`, plano continua `BASICO`.
   - Ajuste `graceEndsAt` para o passado no banco de dev e acione `POST /api/internal/crons/lembretes?job=billing` (com `x-internal-cron-key`) → `Tenant.statusAssinatura = SUSPENSA`, `Tenant.plano = GRATUITO` (soft-lock), banner vermelho com botão "Regularizar".
   - Confirme o pagamento no Sandbox → `Tenant.plano = BASICO`, `statusAssinatura = ATIVA` instantaneamente.
3. **Cancelamento ao fim do ciclo:**
   - Clique em "Cancelar assinatura" → `cancelAtPeriodEnd = true`, acesso mantido até `currentPeriodEnd`.
