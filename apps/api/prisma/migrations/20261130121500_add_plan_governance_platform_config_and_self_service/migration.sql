-- CreateEnum
CREATE TYPE "tenant_origin" AS ENUM ('SUPER_ADMIN', 'SELF_SERVICE');

-- CreateEnum
CREATE TYPE "billing_cycle" AS ENUM ('MONTHLY', 'ANNUAL');

-- CreateEnum
CREATE TYPE "lead_origin" AS ENUM ('LANDING', 'UPGRADE_DASHBOARD');

-- CreateEnum
CREATE TYPE "lead_status" AS ENUM ('NEW', 'CONTACTED', 'CONVERTED');

-- AlterTable
ALTER TABLE "tb_lead" ADD COLUMN     "billing_cycle" "billing_cycle",
ADD COLUMN     "church_name" TEXT,
ADD COLUMN     "interested_plan" "plan",
ADD COLUMN     "origin" "lead_origin" NOT NULL DEFAULT 'LANDING',
ADD COLUMN     "status" "lead_status" NOT NULL DEFAULT 'NEW',
ADD COLUMN     "tenant_id" TEXT,
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "tb_tenant" ADD COLUMN     "signup_origin" "tenant_origin" NOT NULL DEFAULT 'SUPER_ADMIN',
ADD COLUMN     "terms_accepted_at" TIMESTAMP(3),
ADD COLUMN     "terms_version" TEXT;

-- CreateTable
CREATE TABLE "tb_platform_config" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "commercial_whatsapp" TEXT,
    "commercial_email" TEXT,
    "whatsapp_greeting_template" TEXT,
    "updated_by_user_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tb_platform_config_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tb_lead_status_created_at_idx" ON "tb_lead"("status", "created_at");

-- CreateIndex
CREATE INDEX "tb_lead_origin_idx" ON "tb_lead"("origin");
