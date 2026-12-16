-- AlterTable
ALTER TABLE "tb_audit_log"
ADD COLUMN "category" TEXT,
ADD COLUMN "description" TEXT,
ADD COLUMN "actor_name" TEXT,
ADD COLUMN "actor_email" TEXT,
ADD COLUMN "metadata" JSONB;

-- CreateIndex
CREATE INDEX "tb_audit_log_tenant_id_created_at_idx" ON "tb_audit_log"("tenant_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "tb_audit_log_category_created_at_idx" ON "tb_audit_log"("category", "created_at" DESC);

-- CreateIndex
CREATE INDEX "tb_audit_log_created_at_idx" ON "tb_audit_log"("created_at" DESC);
