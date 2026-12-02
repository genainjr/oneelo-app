import { ModalidadeCulto, PerfilGrupo, StatusGrupo } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export type WeeklyReportStatus =
  | 'ENTREGUE'
  | 'AGUARDANDO_DIA'
  | 'PENDENTE'
  | 'NAO_APLICAVEL';

export class FilterGruposDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(PerfilGrupo)
  perfil?: PerfilGrupo;

  @IsOptional()
  @IsEnum(ModalidadeCulto)
  modalidade?: ModalidadeCulto;

  @IsOptional()
  @Transform(({ value }) => (value === '' || value === undefined ? undefined : Number(value)))
  @IsInt()
  @Min(0)
  @Max(6)
  diaSemana?: number;

  @IsOptional()
  @IsEnum(StatusGrupo)
  status?: StatusGrupo;

  @IsOptional()
  @IsString()
  bairro?: string;

  @IsOptional()
  @IsString()
  liderMembroId?: string;

  @IsOptional()
  @IsString()
  reportStatus?: WeeklyReportStatus;
}
