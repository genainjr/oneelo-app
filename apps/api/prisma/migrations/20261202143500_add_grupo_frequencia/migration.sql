-- CreateEnum
CREATE TYPE "FrequenciaGrupo" AS ENUM ('WEEKLY', 'BIWEEKLY', 'MONTHLY', 'ON_DEMAND');

-- AlterTable
ALTER TABLE "tb_group" ADD COLUMN "frequency" "FrequenciaGrupo" NOT NULL DEFAULT 'WEEKLY';
