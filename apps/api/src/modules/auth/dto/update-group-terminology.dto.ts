import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GroupTerminology } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  GROUP_TERMINOLOGY_CUSTOM_MAX_LENGTH,
  GROUP_TERMINOLOGY_CUSTOM_MIN_LENGTH,
  sanitizeCustomGroupTerminology,
} from '../../../common/utils/group-terminology';

export class UpdateGroupTerminologyDto {
  @ApiProperty({
    enum: GroupTerminology,
    description: 'Nomenclatura oficial dos grupos na igreja',
  })
  @IsEnum(GroupTerminology, {
    message:
      'Terminologia inválida. Use GRUPOS_CRESCIMENTO, PEQUENOS_GRUPOS, CELULAS ou PERSONALIZADO.',
  })
  groupTerminology: GroupTerminology;

  @ApiPropertyOptional({
    description:
      'Termo personalizado (obrigatório quando groupTerminology = PERSONALIZADO)',
    maxLength: GROUP_TERMINOLOGY_CUSTOM_MAX_LENGTH,
  })
  @ValidateIf((o: UpdateGroupTerminologyDto) => o.groupTerminology === GroupTerminology.PERSONALIZADO)
  @Transform(({ value }) =>
    typeof value === 'string' ? (sanitizeCustomGroupTerminology(value) ?? '') : value,
  )
  @IsString({ message: 'Informe o nome personalizado dos grupos.' })
  @MinLength(GROUP_TERMINOLOGY_CUSTOM_MIN_LENGTH, {
    message: `O nome personalizado deve ter ao menos ${GROUP_TERMINOLOGY_CUSTOM_MIN_LENGTH} caracteres.`,
  })
  @MaxLength(GROUP_TERMINOLOGY_CUSTOM_MAX_LENGTH, {
    message: `O nome personalizado deve ter no máximo ${GROUP_TERMINOLOGY_CUSTOM_MAX_LENGTH} caracteres.`,
  })
  groupTerminologyCustom?: string | null;
}
