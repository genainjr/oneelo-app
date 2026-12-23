import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

export class UpdateAgendamentoExportacaoDto {
  @IsOptional()
  @IsBoolean()
  semanalAtivo?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  semanalDia?: number;

  @IsOptional()
  @IsBoolean()
  mensalAtivo?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(28)
  mensalDia?: number;
}
