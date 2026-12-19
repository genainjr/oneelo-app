import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { FilterMembrosVisualizacaoDto } from './filter-membros-visualizacao.dto';

function normalizeOptionalString({ value }: { value: unknown }): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export class ExportMembrosDto extends FilterMembrosVisualizacaoDto {
  @IsOptional()
  @IsString()
  _t?: string;

  @Transform(({ value }) => {
    const normalized = normalizeOptionalString({ value });
    return normalized ? normalized.toLowerCase() : 'pdf';
  })
  @IsOptional()
  @IsIn(['pdf'])
  formato?: string = 'pdf';
}
