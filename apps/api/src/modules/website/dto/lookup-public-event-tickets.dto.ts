import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LookupPublicEventTicketsDto {
  @IsString()
  @IsNotEmpty({ message: 'Informe o WhatsApp usado na inscrição.' })
  @MaxLength(30)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  whatsapp!: string;

  @IsString()
  @IsNotEmpty({
    message: 'Informe o primeiro nome do participante ou o código EVT-XXXX.',
  })
  @MaxLength(120)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  identificador!: string;
}
