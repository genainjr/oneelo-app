import { BillingCycle, Plano } from '@prisma/client';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class PublicSignupDto {
  @IsOptional()
  @IsEnum(Plano, { message: 'Plano inválido.' })
  plano?: Plano;

  @IsOptional()
  @IsEnum(BillingCycle, { message: 'Ciclo de cobrança inválido.' })
  ciclo?: BillingCycle;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  document?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  legalName?: string;

  @IsOptional()
  @IsBoolean()
  acceptContract?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  contractVersion?: string;
  @IsString()
  @MinLength(2, { message: 'Informe o nome da igreja (mínimo 2 caracteres).' })
  @MaxLength(120)
  nomeIgreja: string;

  @IsString()
  @MinLength(3, { message: 'O endereço (slug) deve ter no mínimo 3 caracteres.' })
  @MaxLength(48, { message: 'O endereço (slug) deve ter no máximo 48 caracteres.' })
  slug: string;

  @IsString()
  @MinLength(2, { message: 'Informe seu nome completo.' })
  @MaxLength(120)
  nome: string;

  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(160)
  email: string;

  @IsString()
  @MinLength(8, { message: 'Informe um WhatsApp válido com DDI e DDD.' })
  @MaxLength(30)
  whatsapp: string;

  @IsString()
  @MinLength(8, { message: 'A senha deve ter no mínimo 8 caracteres.' })
  @MaxLength(128)
  senha: string;

  @IsString()
  @MinLength(8, { message: 'Confirme sua senha (mínimo 8 caracteres).' })
  @MaxLength(128)
  confirmarSenha: string;

  @IsBoolean({ message: 'É necessário aceitar os Termos de Uso e a Política de Privacidade.' })
  acceptTerms: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  termsVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  turnstileToken?: string;

  /**
   * Campo honeypot anti-bot: declarado no DTO para compatibilidade com
   * ValidationPipe(forbidNonWhitelisted: true).
   */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}
