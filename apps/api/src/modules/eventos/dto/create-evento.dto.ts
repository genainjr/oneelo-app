import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { EventoTipo, StatusEvento } from '@prisma/client';
import { EventoMinisterioInputDto } from './evento-ministerio-input.dto';

export { StatusEvento };

export class CreateEventoDto {
  @IsString()
  @IsNotEmpty({ message: 'Título é obrigatório.' })
  titulo: string;

  @IsString()
  @IsOptional()
  descricao?: string;

  @IsDateString()
  dataInicio: string;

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
  aceitaInscricao?: boolean;

  @IsBoolean()
  @IsOptional()
  permitirInscricaoPublica?: boolean;

  @IsInt()
  @Min(1)
  @Max(100000)
  @IsOptional()
  limiteVagas?: number;

  @IsDateString()
  @IsOptional()
  inscricoesEncerramEm?: string;

  @IsBoolean()
  @IsOptional()
  exigirCheckin?: boolean;

  @IsBoolean()
  @IsOptional()
  notificarMembros?: boolean;
}
