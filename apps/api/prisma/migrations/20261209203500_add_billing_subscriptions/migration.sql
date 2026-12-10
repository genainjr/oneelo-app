-- CreateEnum
CREATE TYPE "billing_provider_type" AS ENUM ('ASAAS');

-- CreateEnum
CREATE TYPE "billing_document_type" AS ENUM ('CPF', 'CNPJ');

-- CreateEnum
CREATE TYPE "subscription_lifecycle_status" AS ENUM (
  'PENDING_PAYMENT',
  'ACTIVE',
  'OVERDUE',
  'SUSPENDED',
  'CANCELED',
  'ENDED'
);

-- CreateEnum
CREATE TYPE "billing_invoice_kind" AS ENUM ('SUBSCRIPTION', 'UPGRADE_PRORATION');

-- CreateEnum
CREATE TYPE "billing_invoice_status" AS ENUM (
  'PENDING',
  'CONFIRMED',
  'RECEIVED',
  'OVERDUE',
  'REFUNDED',
  'CANCELED'
);

-- CreateEnum
CREATE TYPE "billing_webhook_event_status" AS ENUM ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED');

-- CreateTable
CREATE TABLE "tb_tenant_billing_profile" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "document_type" "billing_document_type" NOT NULL,
  "document" TEXT NOT NULL,
  "legal_name" TEXT NOT NULL,
  "billing_email" TEXT NOT NULL,
  "phone" TEXT,
  "provider_customer_id" TEXT,
  "updated_by_user_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "tb_tenant_billing_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tb_tenant_subscription" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "provider" "billing_provider_type" NOT NULL DEFAULT 'ASAAS',
  "provider_subscription_id" TEXT,
  "plan" "plan" NOT NULL,
  "billing_cycle" "billing_cycle" NOT NULL,
  "status" "subscription_lifecycle_status" NOT NULL DEFAULT 'PENDING_PAYMENT',
  "current_period_end" TIMESTAMP(3),
  "next_due_date" TIMESTAMP(3),
  "overdue_since" TIMESTAMP(3),
  "grace_ends_at" TIMESTAMP(3),
  "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
  "canceled_at" TIMESTAMP(3),
  "scheduled_plan" "plan",
  "scheduled_cycle" "billing_cycle",
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "tb_tenant_subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tb_billing_invoice" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "subscription_id" TEXT,
  "provider" "billing_provider_type" NOT NULL DEFAULT 'ASAAS',
  "provider_payment_id" TEXT NOT NULL,
  "kind" "billing_invoice_kind" NOT NULL DEFAULT 'SUBSCRIPTION',
  "target_plan" "plan",
  "target_cycle" "billing_cycle",
  "value" DECIMAL(10, 2) NOT NULL,
  "due_date" TIMESTAMP(3) NOT NULL,
  "status" "billing_invoice_status" NOT NULL DEFAULT 'PENDING',
  "billing_type" TEXT,
  "invoice_url" TEXT,
  "bank_slip_url" TEXT,
  "paid_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "tb_billing_invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tb_billing_webhook_event" (
  "id" TEXT NOT NULL,
  "provider" "billing_provider_type" NOT NULL DEFAULT 'ASAAS',
  "event_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" "billing_webhook_event_status" NOT NULL DEFAULT 'RECEIVED',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_error" TEXT,
  "processed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "tb_billing_webhook_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tb_subscription_contract_acceptance" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "contract_version" TEXT NOT NULL,
  "contract_accepted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "contract_accepted_by_user_id" TEXT NOT NULL,
  "contract_accepted_ip" TEXT,
  "user_agent" TEXT,
  "plan" "plan" NOT NULL,
  "billing_cycle" "billing_cycle" NOT NULL,

  CONSTRAINT "tb_subscription_contract_acceptance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tb_tenant_billing_profile_tenant_id_key" ON "tb_tenant_billing_profile"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "tb_tenant_subscription_tenant_id_key" ON "tb_tenant_subscription"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "tb_tenant_subscription_provider_subscription_id_key" ON "tb_tenant_subscription"("provider_subscription_id");

-- CreateIndex
CREATE INDEX "tb_tenant_subscription_status_idx" ON "tb_tenant_subscription"("status");

-- CreateIndex
CREATE INDEX "tb_tenant_subscription_grace_ends_at_idx" ON "tb_tenant_subscription"("grace_ends_at");

-- CreateIndex
CREATE INDEX "tb_tenant_subscription_current_period_end_idx" ON "tb_tenant_subscription"("current_period_end");

-- CreateIndex
CREATE UNIQUE INDEX "tb_billing_invoice_provider_payment_id_key" ON "tb_billing_invoice"("provider_payment_id");

-- CreateIndex
CREATE INDEX "tb_billing_invoice_tenant_id_due_date_idx" ON "tb_billing_invoice"("tenant_id", "due_date");

-- CreateIndex
CREATE INDEX "tb_billing_invoice_subscription_id_status_idx" ON "tb_billing_invoice"("subscription_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "tb_billing_webhook_event_provider_event_id_key" ON "tb_billing_webhook_event"("provider", "event_id");

-- CreateIndex
CREATE INDEX "tb_billing_webhook_event_status_created_at_idx" ON "tb_billing_webhook_event"("status", "created_at");

-- CreateIndex
CREATE INDEX "tb_subscription_contract_acceptance_tenant_id_contract_vers_idx" ON "tb_subscription_contract_acceptance"("tenant_id", "contract_version", "billing_cycle");

-- AddForeignKey
ALTER TABLE "tb_tenant_billing_profile" ADD CONSTRAINT "tb_tenant_billing_profile_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tb_tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_tenant_billing_profile" ADD CONSTRAINT "tb_tenant_billing_profile_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "tb_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_tenant_subscription" ADD CONSTRAINT "tb_tenant_subscription_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tb_tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_billing_invoice" ADD CONSTRAINT "tb_billing_invoice_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tb_tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_billing_invoice" ADD CONSTRAINT "tb_billing_invoice_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "tb_tenant_subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_subscription_contract_acceptance" ADD CONSTRAINT "tb_subscription_contract_acceptance_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tb_tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_subscription_contract_acceptance" ADD CONSTRAINT "tb_subscription_contract_acceptance_contract_accepted_by_u_fkey" FOREIGN KEY ("contract_accepted_by_user_id") REFERENCES "tb_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
