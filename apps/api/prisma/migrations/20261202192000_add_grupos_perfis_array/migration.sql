-- AlterTable: migrate single profile column to profiles array preserving existing data
ALTER TABLE "tb_group" ADD COLUMN "profiles" "PerfilGrupo"[] NOT NULL DEFAULT ARRAY['MISTO']::"PerfilGrupo"[];

UPDATE "tb_group" SET "profiles" = ARRAY["profile"]::"PerfilGrupo"[];

ALTER TABLE "tb_group" DROP COLUMN "profile";
