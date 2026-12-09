import { FrequenciaGrupo, StatusGrupo, StatusPresencaGrupo } from '@prisma/client';
import { WeeklyReportStatus } from './dto/filter-grupos.dto';

export interface SaoPauloNowParts {
  year: number;
  month: number;
  day: number;
  weekday: number; // 0 = Domingo .. 6 = Sábado
  minutesOfDay: number;
  civilDateKey: string;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getSaoPauloNowParts(now: Date = new Date()): SaoPauloNowParts {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .formatToParts(now)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, p.value]),
  );

  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour === '24' ? '0' : parts.hour);
  const minute = Number(parts.minute);
  const weekday = WEEKDAY_MAP[parts.weekday] ?? 0;

  return {
    year,
    month,
    day,
    weekday,
    minutesOfDay: hour * 60 + minute,
    civilDateKey: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

export function getOperationalWeekBounds(now: Date = new Date()): {
  weekStart: Date;
  weekEnd: Date;
  parts: SaoPauloNowParts;
} {
  const parts = getSaoPauloNowParts(now);
  const daysSinceMonday = (parts.weekday + 6) % 7;
  const weekStart = new Date(Date.UTC(parts.year, parts.month - 1, parts.day - daysSinceMonday));
  const weekEnd = new Date(Date.UTC(parts.year, parts.month - 1, parts.day - daysSinceMonday + 6));
  return { weekStart, weekEnd, parts };
}

export function getRollingDaysBounds(
  days = 30,
  now: Date = new Date(),
): {
  startDate: Date;
  endDate: Date;
} {
  const parts = getSaoPauloNowParts(now);
  const endDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const startDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day - (days - 1)));
  return { startDate, endDate };
}

export function parseCivilDateToUtcDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseHorarioMinutes(horario?: string | null): number {
  if (!horario) return 23 * 60 + 59;
  const [h, m] = horario.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 23 * 60 + 59;
  return h * 60 + m;
}

export function classifyWeeklyReportStatus(input: {
  status: StatusGrupo;
  frequencia?: FrequenciaGrupo;
  diaSemana?: number | null;
  horario?: string | null;
  hasReportThisWeek: boolean;
  lastMeetingDate?: Date | null;
  now?: Date;
}): WeeklyReportStatus {
  if (input.status !== StatusGrupo.ATIVO) {
    return 'NAO_APLICAVEL';
  }
  if (input.frequencia === FrequenciaGrupo.SOB_DEMANDA) {
    return 'NAO_APLICAVEL';
  }
  if (input.hasReportThisWeek) {
    return 'ENTREGUE';
  }

  const parts = getSaoPauloNowParts(input.now);

  if (input.frequencia === FrequenciaGrupo.QUINZENAL && input.lastMeetingDate) {
    const todayUtc = Date.UTC(parts.year, parts.month - 1, parts.day);
    const lastUtc = Date.UTC(
      input.lastMeetingDate.getUTCFullYear(),
      input.lastMeetingDate.getUTCMonth(),
      input.lastMeetingDate.getUTCDate(),
    );
    const diffDays = Math.floor((todayUtc - lastUtc) / (1000 * 60 * 60 * 24));
    if (diffDays <= 14) {
      return 'ENTREGUE';
    }
  }

  if (input.frequencia === FrequenciaGrupo.MENSAL) {
    if (input.lastMeetingDate) {
      const sameMonth =
        input.lastMeetingDate.getUTCFullYear() === parts.year &&
        input.lastMeetingDate.getUTCMonth() + 1 === parts.month;
      if (sameMonth) return 'ENTREGUE';
    }
    return parts.day <= 20 ? 'AGUARDANDO_DIA' : 'PENDENTE';
  }
  const currentMonIdx = (parts.weekday + 6) % 7;

  if (input.diaSemana === null || input.diaSemana === undefined) {
    return currentMonIdx === 6 ? 'PENDENTE' : 'AGUARDANDO_DIA';
  }

  const targetMonIdx = (input.diaSemana + 6) % 7;
  if (currentMonIdx < targetMonIdx) {
    return 'AGUARDANDO_DIA';
  }
  if (currentMonIdx > targetMonIdx) {
    return 'PENDENTE';
  }

  const targetMinutes = parseHorarioMinutes(input.horario);
  return parts.minutesOfDay < targetMinutes ? 'AGUARDANDO_DIA' : 'PENDENTE';
}

export function countConsecutiveAbsences(
  statusesMostRecentFirst: StatusPresencaGrupo[],
): number {
  let streak = 0;
  for (const status of statusesMostRecentFirst) {
    if (status === StatusPresencaGrupo.AUSENTE) {
      streak += 1;
    } else {
      // PRESENTE ou JUSTIFICADO interrompe a sequência crítica
      break;
    }
  }
  return streak;
}
