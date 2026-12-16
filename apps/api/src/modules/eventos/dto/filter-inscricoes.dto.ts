import { IsEnum, IsOptional, IsString } from 'class-validator';
import { OrigemInscricaoEvento, StatusInscricaoEvento } from '@prisma/client';

export class FilterInscricoesDto {
  @IsString()
  @IsOptional()
  search?: string;

  @IsEnum(OrigemInscricaoEvento)
  @IsOptional()
  origem?: OrigemInscricaoEvento;

  @IsEnum(StatusInscricaoEvento)
  @IsOptional()
  status?: StatusInscricaoEvento;
}
