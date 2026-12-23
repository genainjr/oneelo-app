import {
  IsString,
  IsOptional,
  IsBoolean,
  IsArray,
  IsNotEmpty,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateMinisterioFuncaoDto {
  @IsUUID()
  @IsOptional()
  id?: string;

  @IsString()
  @IsNotEmpty()
  nome: string;
}

export class UpdateMinisterioDto {
  @IsString()
  @IsOptional()
  nome?: string;

  @IsString()
  @IsOptional()
  descricao?: string;

  @IsBoolean()
  @IsOptional()
  ativo?: boolean;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  funcoes?: string[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateMinisterioFuncaoDto)
  @IsOptional()
  funcoesDetalhadas?: UpdateMinisterioFuncaoDto[];

  @IsBoolean()
  @IsOptional()
  usaEscalas?: boolean;
}
