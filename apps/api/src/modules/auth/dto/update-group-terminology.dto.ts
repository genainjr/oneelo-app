import { ApiProperty } from '@nestjs/swagger';
import { GroupTerminology } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class UpdateGroupTerminologyDto {
  @ApiProperty({
    enum: GroupTerminology,
    description: 'Nomenclatura oficial dos grupos na igreja',
  })
  @IsEnum(GroupTerminology, {
    message: 'Terminologia inválida. Use GRUPOS_CRESCIMENTO, PEQUENOS_GRUPOS ou CELULAS.',
  })
  groupTerminology: GroupTerminology;
}
