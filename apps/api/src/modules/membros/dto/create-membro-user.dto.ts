import { IsEmail, IsOptional, IsString } from 'class-validator';

export class CreateMembroUserDto {
  @IsOptional()
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  email?: string;

  @IsOptional()
  @IsString()
  whatsapp?: string;
}
