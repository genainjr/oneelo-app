import { BillingCycle, Plano } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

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

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  installmentCount?: number;
}
