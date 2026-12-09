import { IsEnum, IsOptional } from 'class-validator';

export enum NotificarAgendaPublico {
  ALL_ELIGIBLE = 'ALL_ELIGIBLE',
  NOT_REGISTERED = 'NOT_REGISTERED',
  REGISTERED = 'REGISTERED',
}

export class NotifyAgendaEventoDto {
  @IsEnum(NotificarAgendaPublico)
  @IsOptional()
  publicoAlvo?: NotificarAgendaPublico;
}
