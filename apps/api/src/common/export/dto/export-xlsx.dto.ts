import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Validate,
  ValidateNested,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

export const EXPORT_COLUMN_TYPES = [
  'text',
  'number',
  'currency',
  'date',
  'datetime',
  'phone',
] as const;

export type ExportColumnType = (typeof EXPORT_COLUMN_TYPES)[number];
export type ExportCellValue = string | number | boolean | null;

export const MAX_EXPORT_COLUMNS = 30;
export const MAX_EXPORT_ROWS = 5000;
export const MAX_EXPORT_CELL_TEXT_LENGTH = 2000;

export class ExportColumnDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  key!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  label!: string;

  @IsOptional()
  @IsIn(EXPORT_COLUMN_TYPES)
  type?: ExportColumnType;
}

@ValidatorConstraint({ name: 'validExportRowsMatrix', async: false })
export class ValidExportRowsMatrixConstraint
  implements ValidatorConstraintInterface
{
  validate(value: unknown, args: ValidationArguments): boolean {
    if (!Array.isArray(value)) {
      return false;
    }

    const dto = args.object as Partial<ExportXlsxDto>;
    const columnCount = Array.isArray(dto.columns)
      ? dto.columns.length
      : MAX_EXPORT_COLUMNS;

    for (const row of value) {
      if (!Array.isArray(row) || row.length > columnCount) {
        return false;
      }

      for (const cell of row) {
        if (cell === null) {
          continue;
        }
        const cellType = typeof cell;
        if (cellType === 'string') {
          if ((cell as string).length > MAX_EXPORT_CELL_TEXT_LENGTH) {
            return false;
          }
          continue;
        }
        if (cellType === 'number') {
          if (!Number.isFinite(cell as number)) {
            return false;
          }
          continue;
        }
        if (cellType === 'boolean') {
          continue;
        }
        return false;
      }
    }

    return true;
  }

  defaultMessage(): string {
    return `As linhas devem formar uma matriz posicional válida (máx. ${MAX_EXPORT_COLUMNS} colunas e células de até ${MAX_EXPORT_CELL_TEXT_LENGTH} caracteres).`;
  }
}

export class ExportXlsxDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  filenamePrefix!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  sheetName!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_EXPORT_COLUMNS)
  @ValidateNested({ each: true })
  @Type(() => ExportColumnDto)
  columns!: ExportColumnDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_EXPORT_ROWS)
  @Validate(ValidExportRowsMatrixConstraint)
  rows!: ExportCellValue[][];
}
