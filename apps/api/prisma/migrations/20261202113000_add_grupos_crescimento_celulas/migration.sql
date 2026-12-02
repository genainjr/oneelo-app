-- CreateEnum
CREATE TYPE "GroupTerminology" AS ENUM ('GROWTH_GROUPS', 'SMALL_GROUPS', 'CELLS');

-- CreateEnum
CREATE TYPE "PerfilGrupo" AS ENUM ('MISTO', 'CASAIS', 'JOVENS', 'ADOLESCENTES', 'MULHERES', 'HOMENS', 'SENIOR');

-- CreateEnum
CREATE TYPE "StatusGrupo" AS ENUM ('ACTIVE', 'PAUSED', 'CLOSED');

-- CreateEnum
CREATE TYPE "GrupoMembroRole" AS ENUM ('LEADER', 'CO_LEADER', 'MEMBER');

-- CreateEnum
CREATE TYPE "StatusEncontroGrupo" AS ENUM ('HELD', 'CANCELLED');

-- CreateEnum
CREATE TYPE "StatusPresencaGrupo" AS ENUM ('PRESENT', 'ABSENT', 'EXCUSED');

-- AlterTable
ALTER TABLE "tb_tenant" ADD COLUMN     "group_terminology" "GroupTerminology" NOT NULL DEFAULT 'GROWTH_GROUPS';

-- DropEnum
DROP TYPE IF EXISTS "AcaoAuditoria";

-- DropEnum
DROP TYPE IF EXISTS "MinistryRole";

-- DropEnum
DROP TYPE IF EXISTS "Plano";

-- DropEnum
DROP TYPE IF EXISTS "Role";

-- DropEnum
DROP TYPE IF EXISTS "StatusAssinatura";

-- DropEnum
DROP TYPE IF EXISTS "StatusConfirmacao";

-- DropEnum
DROP TYPE IF EXISTS "StatusEscala";

-- DropEnum
DROP TYPE IF EXISTS "StatusEvento";

-- DropEnum
DROP TYPE IF EXISTS "StatusMembro";

-- CreateTable
CREATE TABLE "tb_group" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "profile" "PerfilGrupo" NOT NULL DEFAULT 'MISTO',
    "modality" "worship_modality" NOT NULL DEFAULT 'IN_PERSON',
    "weekday" INTEGER,
    "start_time" TEXT,
    "neighborhood" TEXT,
    "city" TEXT,
    "state" TEXT,
    "address" TEXT,
    "complement" TEXT,
    "online_link" TEXT,
    "status" "StatusGrupo" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tb_group_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tb_group_member" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "member_id" TEXT NOT NULL,
    "role" "GrupoMembroRole" NOT NULL DEFAULT 'MEMBER',
    "is_host" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "left_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tb_group_member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tb_group_meeting" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "meeting_date" DATE NOT NULL,
    "status" "StatusEncontroGrupo" NOT NULL DEFAULT 'HELD',
    "topic" TEXT,
    "pastoral_notes" TEXT,
    "recorded_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tb_group_meeting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tb_group_meeting_attendance" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "meeting_id" TEXT NOT NULL,
    "member_id" TEXT,
    "status" "StatusPresencaGrupo" NOT NULL DEFAULT 'PRESENT',
    "is_visitor" BOOLEAN NOT NULL DEFAULT false,
    "visitor_name" TEXT,
    "visitor_whatsapp" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tb_group_meeting_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tb_group_tenant_id_idx" ON "tb_group"("tenant_id");

-- CreateIndex
CREATE INDEX "tb_group_tenant_id_status_idx" ON "tb_group"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "tb_group_tenant_id_weekday_idx" ON "tb_group"("tenant_id", "weekday");

-- CreateIndex
CREATE INDEX "tb_group_member_tenant_id_is_active_idx" ON "tb_group_member"("tenant_id", "is_active");

-- CreateIndex
CREATE INDEX "tb_group_member_member_id_is_active_idx" ON "tb_group_member"("member_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "tb_group_member_group_id_member_id_key" ON "tb_group_member"("group_id", "member_id");

-- CreateIndex
CREATE INDEX "tb_group_meeting_tenant_id_meeting_date_idx" ON "tb_group_meeting"("tenant_id", "meeting_date");

-- CreateIndex
CREATE INDEX "tb_group_meeting_group_id_status_meeting_date_idx" ON "tb_group_meeting"("group_id", "status", "meeting_date");

-- CreateIndex
CREATE UNIQUE INDEX "tb_group_meeting_group_id_meeting_date_key" ON "tb_group_meeting"("group_id", "meeting_date");

-- CreateIndex
CREATE INDEX "tb_group_meeting_attendance_tenant_id_meeting_id_idx" ON "tb_group_meeting_attendance"("tenant_id", "meeting_id");

-- CreateIndex
CREATE INDEX "tb_group_meeting_attendance_member_id_status_idx" ON "tb_group_meeting_attendance"("member_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "tb_group_meeting_attendance_meeting_id_member_id_key" ON "tb_group_meeting_attendance"("meeting_id", "member_id");

-- AddForeignKey
ALTER TABLE "tb_group" ADD CONSTRAINT "tb_group_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tb_tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_group_member" ADD CONSTRAINT "tb_group_member_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tb_tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_group_member" ADD CONSTRAINT "tb_group_member_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "tb_group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_group_member" ADD CONSTRAINT "tb_group_member_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "tb_member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_group_meeting" ADD CONSTRAINT "tb_group_meeting_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tb_tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_group_meeting" ADD CONSTRAINT "tb_group_meeting_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "tb_group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_group_meeting_attendance" ADD CONSTRAINT "tb_group_meeting_attendance_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tb_tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_group_meeting_attendance" ADD CONSTRAINT "tb_group_meeting_attendance_meeting_id_fkey" FOREIGN KEY ("meeting_id") REFERENCES "tb_group_meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tb_group_meeting_attendance" ADD CONSTRAINT "tb_group_meeting_attendance_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "tb_member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

