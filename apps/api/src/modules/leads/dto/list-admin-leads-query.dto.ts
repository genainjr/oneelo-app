import { LeadOrigin, LeadStatus, Plano } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';

export class ListAdminLeadsQueryDto {
  @IsOptional()
  @IsEnum(LeadStatus)
  status?: LeadStatus;

  @IsOptional()
  @IsEnum(LeadOrigin)
  origem?: LeadOrigin;

  @IsOptional()
  @IsEnum(Plano)
  planoInteresse?: Plano;
}
