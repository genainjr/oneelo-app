import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class UpdateAgendamentoExportacaoDto {
  @IsOptional()
  @IsBoolean()
  ativo?: boolean;

  @IsOptional()
  @IsIn(['SEMANAL', 'MENSAL'])
  frequencia?: 'SEMANAL' | 'MENSAL';

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(28)
  dia?: number;

  @IsOptional()
  @IsIn(['pdf', 'png'])
  formato?: 'pdf' | 'png';
}
