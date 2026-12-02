import { GrupoMembroRole } from '@prisma/client';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsUUID,
} from 'class-validator';

export class AddGrupoMembroDto {
  @IsOptional()
  @IsUUID('4', { message: 'Membro inválido.' })
  membroId?: string;

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty({ message: 'Selecione ao menos um membro.' })
  @IsUUID('4', { each: true, message: 'Um ou mais membros são inválidos.' })
  membroIds?: string[];

  @IsOptional()
  @IsEnum(GrupoMembroRole)
  role?: GrupoMembroRole;

  @IsOptional()
  @IsBoolean()
  isHost?: boolean;
}

export class UpdateGrupoMembroDto {
  @IsOptional()
  @IsEnum(GrupoMembroRole)
  role?: GrupoMembroRole;

  @IsOptional()
  @IsBoolean()
  isHost?: boolean;
}
