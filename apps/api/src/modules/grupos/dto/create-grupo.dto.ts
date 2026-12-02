import { FrequenciaGrupo, ModalidadeCulto, PerfilGrupo, StatusGrupo } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateGrupoDto {
  @IsString()
  @IsNotEmpty({ message: 'Informe o nome do grupo.' })
  @MaxLength(120)
  nome: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  descricao?: string;

  @IsOptional()
  @IsArray()
  @IsEnum(PerfilGrupo, { each: true })
  perfis?: PerfilGrupo[];

  @IsOptional()
  @IsEnum(PerfilGrupo)
  perfil?: PerfilGrupo;

  @IsOptional()
  @IsEnum(ModalidadeCulto)
  modalidade?: ModalidadeCulto;

  @IsOptional()
  @IsEnum(FrequenciaGrupo)
  frequencia?: FrequenciaGrupo;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  diaSemana?: number | null;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'Horário deve estar no formato HH:mm.',
  })
  horario?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  bairro?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  cidade?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  estado?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  endereco?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  complemento?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  linkOnline?: string | null;

  @IsOptional()
  @IsEnum(StatusGrupo)
  status?: StatusGrupo;
}
