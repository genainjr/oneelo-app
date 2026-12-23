import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdatePixTelaoInfoDto {
  @ApiPropertyOptional({
    description: 'Texto adicional opcional exibido no Modo Telão PIX (até 240 chars).',
  })
  @IsString()
  @MaxLength(240)
  @IsOptional()
  pixTelaoInfo?: string | null;
}
