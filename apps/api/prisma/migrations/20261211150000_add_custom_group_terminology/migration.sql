-- AlterEnum
ALTER TYPE "GroupTerminology" ADD VALUE 'CUSTOM';

-- AlterTable
ALTER TABLE "tb_tenant" ADD COLUMN     "group_terminology_custom" VARCHAR(40);
