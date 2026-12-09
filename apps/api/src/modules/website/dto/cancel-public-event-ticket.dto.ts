import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CancelPublicEventTicketDto {
  @IsString()
  @IsNotEmpty({
    message: 'Informe o WhatsApp cadastrado na inscrição para confirmar o cancelamento.',
  })
  @MaxLength(30)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  whatsapp!: string;
}
