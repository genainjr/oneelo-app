import { GrupoMembroRole } from '@prisma/client';
import { IsBoolean, IsEnum, IsOptional, IsUUID } from 'class-validator';

export class AddGrupoMembroDto {
  @IsUUID('4', { message: 'Membro inválido.' })
  membroId: string;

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
