import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Min,
  Validate,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Plano } from '@prisma/client';
import { NotReservedSlugConstraint } from '../../../common/constants/reserved-slugs';

export class UpdateTenantBillingProfileDto {
  @IsOptional()
  @IsString()
  document?: string;

  @IsOptional()
  @IsString()
  legalName?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== '' && value !== null && value !== undefined)
  @IsEmail()
  billingEmail?: string;

  @IsOptional()
  @IsString()
  phone?: string | null;

  @IsOptional()
  @IsString()
  address?: string | null;

  @IsOptional()
  @IsString()
  legalRepresentativeName?: string | null;

  @IsOptional()
  @IsString()
  legalRepresentativeCpf?: string | null;
}

export class UpdateTenantDto {
  @IsOptional()
  @IsString()
  nome?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]+$/, {
    message: 'Slug deve conter apenas letras minúsculas, números e hífens.',
  })
  @Validate(NotReservedSlugConstraint)
  slug?: string;

  @IsOptional()
  @IsEnum(Plano)
  plano?: Plano;

  @IsOptional()
  @IsInt()
  @Min(1)
  limiteMembros?: number;

  @IsOptional()
  @IsBoolean()
  ativo?: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== '' && value !== null && value !== undefined)
  @IsEmail()
  email?: string | null;

  @IsOptional()
  @IsString()
  telefone?: string;

  @IsOptional()
  @IsString()
  idioma?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateTenantBillingProfileDto)
  billingProfile?: UpdateTenantBillingProfileDto;
}
