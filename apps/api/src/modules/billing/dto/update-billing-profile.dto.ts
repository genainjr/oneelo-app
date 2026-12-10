import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateBillingProfileDto {
  @IsString()
  @MinLength(11)
  @MaxLength(20)
  document!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  legalName!: string;

  @IsEmail()
  @MaxLength(160)
  billingEmail!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}
