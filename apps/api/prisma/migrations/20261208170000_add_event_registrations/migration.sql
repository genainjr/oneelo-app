-- CreateEnum
CREATE TYPE "event_registration_origin" AS ENUM ('MEMBER', 'PUBLIC');

-- CreateEnum
CREATE TYPE "event_registration_status" AS ENUM ('CONFIRMED', 'PRESENT', 'CANCELLED');

-- AlterTable
ALTER TABLE "tb_event"
  ADD COLUMN "accepts_registration" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "allow_public_registration" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "banner_url" TEXT,
  ADD COLUMN "banner_key" TEXT,
  ADD COLUMN "capacity_limit" INTEGER,
  ADD COLUMN "registration_closes_at" TIMESTAMP(3),
  ADD COLUMN "require_checkin" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "tb_event_registration" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "event_id" TEXT NOT NULL,
  "member_id" TEXT,
  "user_id" TEXT,
  "confirmation_code" TEXT NOT NULL,
  "ticket_token" TEXT NOT NULL,
  "origin" "event_registration_origin" NOT NULL,
  "name" TEXT NOT NULL,
  "normalized_name" TEXT NOT NULL,
  "whatsapp" TEXT,
  "email" TEXT,
  "notes" TEXT,
  "wants_pastoral_contact" BOOLEAN NOT NULL DEFAULT false,
  "converted_to_visitor_at" TIMESTAMP(3),
  "visitor_member_id" TEXT,
  "status" "event_registration_status" NOT NULL DEFAULT 'CONFIRMED',
  "checked_in_at" TIMESTAMP(3),
  "checked_in_by_user_id" TEXT,
  "cancelled_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "tb_event_registration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tb_event_registration_ticket_token_key" ON "tb_event_registration"("ticket_token");

-- CreateIndex
CREATE UNIQUE INDEX "tb_event_registration_event_id_confirmation_code_key" ON "tb_event_registration"("event_id", "confirmation_code");

-- CreateIndex
CREATE INDEX "tb_event_registration_tenant_id_event_id_status_idx" ON "tb_event_registration"("tenant_id", "event_id", "status");

-- CreateIndex
CREATE INDEX "tb_event_registration_tenant_id_user_id_status_idx" ON "tb_event_registration"("tenant_id", "user_id", "status");

-- CreateIndex
CREATE INDEX "tb_event_registration_tenant_id_member_id_status_idx" ON "tb_event_registration"("tenant_id", "member_id", "status");

-- CreateIndex
CREATE INDEX "tb_event_registration_event_id_whatsapp_idx" ON "tb_event_registration"("event_id", "whatsapp");

-- Partial unique indexes to prevent duplicate active registrations while allowing family members with same WhatsApp and different names
CREATE UNIQUE INDEX "tb_event_registration_active_member_unique"
  ON "tb_event_registration"("event_id", "member_id")
  WHERE "member_id" IS NOT NULL AND "status" <> 'CANCELLED'::"event_registration_status";

CREATE UNIQUE INDEX "tb_event_registration_active_user_unique"
  ON "tb_event_registration"("event_id", "user_id")
  WHERE "user_id" IS NOT NULL AND "member_id" IS NULL AND "status" <> 'CANCELLED'::"event_registration_status";

CREATE UNIQUE INDEX "tb_event_registration_active_public_unique"
  ON "tb_event_registration"("event_id", "whatsapp", "normalized_name")
  WHERE "origin" = 'PUBLIC'::"event_registration_origin" AND "whatsapp" IS NOT NULL AND "status" <> 'CANCELLED'::"event_registration_status";

-- AddForeignKey
ALTER TABLE "tb_event_registration" ADD CONSTRAINT "tb_event_registration_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tb_tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_event_registration" ADD CONSTRAINT "tb_event_registration_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "tb_event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_event_registration" ADD CONSTRAINT "tb_event_registration_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "tb_member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_event_registration" ADD CONSTRAINT "tb_event_registration_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tb_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_event_registration" ADD CONSTRAINT "tb_event_registration_checked_in_by_user_id_fkey" FOREIGN KEY ("checked_in_by_user_id") REFERENCES "tb_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
