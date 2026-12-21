-- IMP-037: Agendamento automático de geração de arquivos de escalas no Tenant
ALTER TABLE "tb_tenant"
  ADD COLUMN IF NOT EXISTS "auto_export_schedules_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "auto_export_schedules_frequency" TEXT NOT NULL DEFAULT 'SEMANAL',
  ADD COLUMN IF NOT EXISTS "auto_export_schedules_day" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "auto_export_schedules_format" TEXT NOT NULL DEFAULT 'pdf',
  ADD COLUMN IF NOT EXISTS "auto_export_schedules_last_run_at" TIMESTAMP(3);
