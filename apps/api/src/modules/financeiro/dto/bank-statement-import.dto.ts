import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class PreviewBankStatementDto {
  @IsString()
  @IsNotEmpty()
  accountId: string;

  @IsOptional()
  @IsString()
  dateColumn?: string;

  @IsOptional()
  @IsString()
  descriptionColumn?: string;

  @IsOptional()
  @IsString()
  amountColumn?: string;

  @IsOptional()
  @IsString()
  creditColumn?: string;

  @IsOptional()
  @IsString()
  debitColumn?: string;
}

export class ReconcileMatchItemDto {
  @IsString()
  @IsNotEmpty()
  transactionId: string;

  @IsString()
  @IsNotEmpty()
  date: string;

  @IsOptional()
  @IsString()
  externalTransactionId?: string | null;

  @IsString()
  @IsNotEmpty()
  importHash: string;
}

export class CreateImportedTransactionItemDto {
  @IsString()
  @IsNotEmpty()
  date: string;

  @IsEnum(['INCOME', 'EXPENSE'])
  type: 'INCOME' | 'EXPENSE';

  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsString()
  @IsNotEmpty()
  categoryId: string;

  @IsOptional()
  @IsString()
  memberId?: string | null;

  @IsOptional()
  @IsString()
  externalTransactionId?: string | null;

  @IsString()
  @IsNotEmpty()
  importHash: string;
}

export class ConfirmBankStatementImportDto {
  @IsString()
  @IsNotEmpty()
  accountId: string;

  @IsString()
  @IsNotEmpty()
  fileName: string;

  @IsEnum(['OFX', 'CSV', 'XLSX'])
  fileFormat: 'OFX' | 'CSV' | 'XLSX';

  @IsInt()
  @Min(0)
  totalRows: number;

  @IsInt()
  @Min(0)
  ignoredCount: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReconcileMatchItemDto)
  reconcileMatches: ReconcileMatchItemDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateImportedTransactionItemDto)
  createTransactions: CreateImportedTransactionItemDto[];
}
