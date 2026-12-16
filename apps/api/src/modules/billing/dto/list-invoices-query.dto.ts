import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class ListInvoicesQueryDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
