import { PerfilGrupo } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsOptional, IsString } from 'class-validator';

function normalizeOptionalString({ value }: { value: unknown }): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export class ExportGruposDto {
  @IsOptional()
  @IsString()
  _t?: string;

  @Transform(({ value }) => {
    const normalized = normalizeOptionalString({ value });
    return normalized ? normalized.toLowerCase() : 'pdf';
  })
  @IsOptional()
  @IsIn(['pdf'])
  formato?: string = 'pdf';

  @Transform(normalizeOptionalString)
  @IsOptional()
  @IsString()
  search?: string;

  @Transform(normalizeOptionalString)
  @IsOptional()
  @IsEnum(PerfilGrupo)
  perfil?: PerfilGrupo;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  onlyMyGroups?: boolean;
}
