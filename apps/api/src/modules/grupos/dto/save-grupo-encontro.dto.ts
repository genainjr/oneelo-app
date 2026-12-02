import { StatusEncontroGrupo, StatusPresencaGrupo } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class PresencaItemDto {
  @IsUUID('4')
  membroId: string;

  @IsEnum(StatusPresencaGrupo)
  status: StatusPresencaGrupo;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  observacao?: string;
}

export class VisitanteEncontroDto {
  @IsOptional()
  @IsUUID('4')
  membroId?: string;

  @IsString()
  @MaxLength(120)
  nome: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  whatsapp?: string;

  @IsOptional()
  @IsBoolean()
  cadastrarComoVisitante?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  observacao?: string;
}

export class SaveGrupoEncontroDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Data do encontro deve estar no formato YYYY-MM-DD.',
  })
  dataEncontro: string;

  @IsOptional()
  @IsEnum(StatusEncontroGrupo)
  status?: StatusEncontroGrupo;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  tema?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  anotacoesPastorais?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PresencaItemDto)
  presencas?: PresencaItemDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VisitanteEncontroDto)
  visitantes?: VisitanteEncontroDto[];
}
