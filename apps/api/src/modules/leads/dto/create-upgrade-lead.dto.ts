import { BillingCycle, Plano } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateUpgradeLeadDto {
  @IsEnum(Plano)
  planoInteresse: Plano;

  @IsOptional()
  @IsEnum(BillingCycle)
  ciclo?: BillingCycle;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  telefone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  mensagem?: string;
}
