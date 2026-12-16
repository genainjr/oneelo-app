import { IsString, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @IsString({ message: 'A nova senha é obrigatória.' })
  @MinLength(6, { message: 'A senha deve ter pelo menos 6 caracteres.' })
  novaSenha!: string;

  @IsString({ message: 'A confirmação de senha é obrigatória.' })
  @MinLength(6, { message: 'A confirmação de senha deve ter pelo menos 6 caracteres.' })
  confirmarSenha!: string;
}
