-- IMP-037: Dois modos independentes de exportação automática de escalas (Semanal PNG e Mensal PDF)
ALTER TABLE "tb_tenant"
  ADD COLUMN IF NOT EXISTS "auto_export_weekly_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "auto_export_weekly_day" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "auto_export_weekly_last_run_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "auto_export_monthly_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "auto_export_monthly_day" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "auto_export_monthly_last_run_at" TIMESTAMP(3);
