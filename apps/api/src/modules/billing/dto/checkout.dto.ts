import { BillingCycle, Plano } from '@prisma/client';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';

export class CheckoutDto {
  @IsEnum(Plano)
  plano!: Plano;

  @IsEnum(BillingCycle)
  ciclo!: BillingCycle;

  @IsBoolean()
  acceptContract!: boolean;

  @IsOptional()
  @IsString()
  contractVersion?: string;
}
