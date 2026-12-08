import { PerfilGrupo } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';

export class ExportGruposDto {
  @IsOptional()
  @IsString()
  format?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(PerfilGrupo)
  perfil?: PerfilGrupo;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  onlyMyGroups?: boolean;
}
