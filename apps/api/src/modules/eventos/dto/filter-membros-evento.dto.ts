import { IsOptional, IsString } from 'class-validator';

export class FilterMembrosEventoDto {
  @IsString()
  @IsOptional()
  search?: string;
}
