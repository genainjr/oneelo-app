import { IsUUID } from 'class-validator';

export class AssistirInscricaoDto {
  @IsUUID('4', { message: 'Membro inválido.' })
  membroId: string;
}
