import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreatePublicEventRegistrationDto {
  @IsString()
  @IsNotEmpty({ message: 'Informe seu nome completo.' })
  @MinLength(2, { message: 'O nome deve ter pelo menos 2 caracteres.' })
  @MaxLength(120, { message: 'O nome deve ter no máximo 120 caracteres.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  nome!: string;

  @IsString()
  @IsNotEmpty({ message: 'Informe um número de WhatsApp.' })
  @MaxLength(30)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  whatsapp!: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value?.trim(),
  )
  @IsEmail({}, { message: 'E-mail inválido.' })
  @MaxLength(160)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'A observação deve ter no máximo 500 caracteres.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  observacao?: string;

  @IsOptional()
  @IsBoolean()
  desejaContatoPastoral?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;

  @IsOptional()
  @IsString()
  turnstileToken?: string;
}
