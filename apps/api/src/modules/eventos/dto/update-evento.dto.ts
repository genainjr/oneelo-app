import {
  IsArray,
  IsBoolean,
  IsString,
  IsOptional,
  IsEnum,
  IsDateString,
  IsInt,
  IsUUID,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { EventoTipo } from '@prisma/client';
import { StatusEvento } from './create-evento.dto';
import { EventoMinisterioInputDto } from './evento-ministerio-input.dto';

export class UpdateEventoDto {
  @IsString()
  @IsOptional()
  titulo?: string;

  @IsString()
  @IsOptional()
  descricao?: string;

  @IsDateString()
  @IsOptional()
  dataInicio?: string;

  @IsDateString()
  @IsOptional()
  dataFim?: string;

  @IsString()
  @IsOptional()
  local?: string;

  @IsEnum(EventoTipo)
  @IsOptional()
  tipo?: EventoTipo;

  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  ministerioIds?: string[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EventoMinisterioInputDto)
  @IsOptional()
  ministerios?: EventoMinisterioInputDto[];

  @IsEnum(StatusEvento)
  @IsOptional()
  status?: StatusEvento;

  @IsBoolean()
  @IsOptional()
  notificarMembros?: boolean;

  @IsBoolean()
  @IsOptional()
  aceitaInscricao?: boolean;

  @IsBoolean()
  @IsOptional()
  permitirInscricaoPublica?: boolean;

  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsInt()
  @Min(1)
  @Max(100000)
  @IsOptional()
  limiteVagas?: number | null;

  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsDateString()
  @IsOptional()
  inscricoesEncerramEm?: string | null;

  @IsBoolean()
  @IsOptional()
  exigirCheckin?: boolean;
}
