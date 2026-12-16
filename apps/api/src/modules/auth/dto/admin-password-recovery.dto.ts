import { IsBoolean, IsOptional } from 'class-validator';

export class AdminPasswordRecoveryDto {
  @IsOptional()
  @IsBoolean()
  sendEmail?: boolean;
}
