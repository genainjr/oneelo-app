import { BillingCycle, Plano } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateLeadDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nome: string;

  @IsEmail()
  @MaxLength(160)
  email: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  telefone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  mensagem?: string;

  @IsOptional()
  @IsEnum(Plano)
  planoInteresse?: Plano;

  @IsOptional()
  @IsEnum(BillingCycle)
  ciclo?: BillingCycle;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  nomeIgreja?: string;

  /**
   * Campo honeypot anti-bot: precisa estar declarado no DTO para compatibilidade
   * com ValidationPipe(forbidNonWhitelisted: true). Quando preenchido, o lead é
   * descartado silenciosamente pelo serviço.
   */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}
