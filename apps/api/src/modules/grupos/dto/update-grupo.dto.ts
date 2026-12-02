import { PartialType } from '@nestjs/swagger';
import { StatusGrupo } from '@prisma/client';
import { IsEnum } from 'class-validator';
import { CreateGrupoDto } from './create-grupo.dto';

export class UpdateGrupoDto extends PartialType(CreateGrupoDto) {}

export class UpdateGrupoStatusDto {
  @IsEnum(StatusGrupo)
  status: StatusGrupo;
}
