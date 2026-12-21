-- CreateTable
CREATE TABLE "tb_bank_statement_import" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "imported_by_user_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_format" TEXT NOT NULL,
    "total_rows" INTEGER NOT NULL,
    "created_count" INTEGER NOT NULL,
    "reconciled_count" INTEGER NOT NULL,
    "ignored_count" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tb_bank_statement_import_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "tb_financial_transaction"
ADD COLUMN "external_transaction_id" TEXT,
ADD COLUMN "import_hash" TEXT,
ADD COLUMN "statement_import_id" TEXT;

-- CreateIndex
CREATE INDEX "tb_bank_statement_import_tenant_id_account_id_idx"
ON "tb_bank_statement_import"("tenant_id", "account_id");

-- CreateIndex
CREATE INDEX "tb_financial_transaction_tenant_id_account_id_external_trans_idx"
ON "tb_financial_transaction"("tenant_id", "account_id", "external_transaction_id");

-- CreateIndex
CREATE INDEX "tb_financial_transaction_tenant_id_account_id_import_hash_idx"
ON "tb_financial_transaction"("tenant_id", "account_id", "import_hash");

-- CreateIndex (partial unique indexes for idempotent statement imports)
CREATE UNIQUE INDEX "tb_financial_transaction_tenant_account_external_id_uidx"
ON "tb_financial_transaction"("tenant_id", "account_id", "external_transaction_id")
WHERE "external_transaction_id" IS NOT NULL;

CREATE UNIQUE INDEX "tb_financial_transaction_tenant_account_import_hash_uidx"
ON "tb_financial_transaction"("tenant_id", "account_id", "import_hash")
WHERE "import_hash" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "tb_bank_statement_import"
ADD CONSTRAINT "tb_bank_statement_import_tenant_id_fkey"
FOREIGN KEY ("tenant_id") REFERENCES "tb_tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_bank_statement_import"
ADD CONSTRAINT "tb_bank_statement_import_account_id_fkey"
FOREIGN KEY ("account_id") REFERENCES "tb_financial_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_bank_statement_import"
ADD CONSTRAINT "tb_bank_statement_import_imported_by_user_id_fkey"
FOREIGN KEY ("imported_by_user_id") REFERENCES "tb_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_financial_transaction"
ADD CONSTRAINT "tb_financial_transaction_statement_import_id_fkey"
FOREIGN KEY ("statement_import_id") REFERENCES "tb_bank_statement_import"("id") ON DELETE SET NULL ON UPDATE CASCADE;
