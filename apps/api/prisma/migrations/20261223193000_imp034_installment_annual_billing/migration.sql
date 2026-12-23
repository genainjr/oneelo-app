-- AlterTable
ALTER TABLE "tb_tenant_subscription"
ADD COLUMN "provider_payment_id" TEXT,
ADD COLUMN "installment_count" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE UNIQUE INDEX "tb_tenant_subscription_provider_payment_id_key" ON "tb_tenant_subscription"("provider_payment_id");

-- AlterTable
ALTER TABLE "tb_billing_invoice"
ADD COLUMN "installment_count" INTEGER;
