import { IsNotEmpty, IsString } from 'class-validator';

export class ForgotPasswordDto {
  @IsString({ message: 'Informe seu e-mail ou telefone/WhatsApp.' })
  @IsNotEmpty({ message: 'Informe seu e-mail ou telefone/WhatsApp.' })
  identifier!: string;
}
