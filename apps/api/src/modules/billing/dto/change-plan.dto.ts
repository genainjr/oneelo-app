import { BillingCycle, Plano } from '@prisma/client';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';

export class ChangePlanDto {
  @IsEnum(Plano)
  plano!: Plano;

  @IsEnum(BillingCycle)
  ciclo!: BillingCycle;

  @IsOptional()
  @IsBoolean()
  acceptContract?: boolean;

  @IsOptional()
  @IsString()
  contractVersion?: string;
}
