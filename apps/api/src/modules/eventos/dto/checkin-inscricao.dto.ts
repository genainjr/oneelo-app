import { IsOptional, IsString, IsUUID } from 'class-validator';

export class CheckinInscricaoDto {
  @IsUUID('4')
  @IsOptional()
  inscricaoId?: string;

  @IsString()
  @IsOptional()
  codigoConfirmacao?: string;

  @IsString()
  @IsOptional()
  token?: string;

  @IsString()
  @IsOptional()
  qrPayload?: string;
}
