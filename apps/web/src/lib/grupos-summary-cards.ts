import type { GruposMetrics } from '@/hooks/use-grupos';

export type GruposSummaryCardKey =
  | 'gruposAtivos'
  | 'mediaPresencaSemana'
  | 'visitantesSemana'
  | 'relatoriosPendentes'
  | 'membrosSemGrupo';

export type GruposSummaryCardColor =
  | 'brand'
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'blue'
  | 'rose';

export interface GruposSummaryCardItem {
  key: GruposSummaryCardKey;
  value: number | string;
  color: GruposSummaryCardColor;
}

/**
 * Constrói os cards de resumo pastoral de /grupos mantendo `membrosSemGrupo`
 * restrito a ADMIN/STAFF e formatando `mediaPresencaSemana` com `%` ou `—`.
 */
export function buildGruposSummaryCards({
  metrics,
  isAdminOrStaff,
}: {
  metrics: GruposMetrics | null;
  isAdminOrStaff: boolean;
}): GruposSummaryCardItem[] {
  const avgAttendance =
    metrics?.mediaPresencaSemana !== null &&
    metrics?.mediaPresencaSemana !== undefined
      ? `${metrics.mediaPresencaSemana}%`
      : '—';

  const cards: GruposSummaryCardItem[] = [
    {
      key: 'gruposAtivos',
      value: metrics?.gruposAtivos ?? 0,
      color: 'brand',
    },
    {
      key: 'mediaPresencaSemana',
      value: avgAttendance,
      color: 'emerald',
    },
    {
      key: 'visitantesSemana',
      value: metrics?.visitantesSemana ?? 0,
      color: 'blue',
    },
    {
      key: 'relatoriosPendentes',
      value: metrics?.relatoriosPendentes ?? 0,
      color: 'amber',
    },
  ];

  if (isAdminOrStaff) {
    cards.push({
      key: 'membrosSemGrupo',
      value: metrics?.membrosSemGrupo ?? 0,
      color: 'rose',
    });
  }

  return cards;
}

/**
 * Normaliza números locais ou E.164 para links `https://wa.me/...` sem duplicar DDI 55.
 */
export function buildWhatsappUrl(phone?: string | null): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;
  const international =
    trimmed.startsWith('+') || digits.length >= 12 ? digits : `55${digits}`;
  return `https://wa.me/${international}`;
}
