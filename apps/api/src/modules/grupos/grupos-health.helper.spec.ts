import { StatusGrupo, StatusPresencaGrupo } from '@prisma/client';
import {
  classifyWeeklyReportStatus,
  countConsecutiveAbsences,
  getOperationalWeekBounds,
} from './grupos-health.helper';

describe('grupos-health.helper', () => {
  it('calcula semana operacional segunda a domingo em America/Sao_Paulo', () => {
    // Quarta-feira 2026-12-02 22:00 BRT = 2026-12-03 01:00 UTC
    const wednesdayNightBrt = new Date('2026-12-03T01:00:00.000Z');
    const { weekStart, weekEnd, parts } = getOperationalWeekBounds(wednesdayNightBrt);

    expect(parts.civilDateKey).toBe('2026-12-02');
    expect(parts.weekday).toBe(3); // Quarta
    expect(weekStart.toISOString().slice(0, 10)).toBe('2026-11-30'); // Segunda
    expect(weekEnd.toISOString().slice(0, 10)).toBe('2026-12-06'); // Domingo
  });

  it('classifica ENTREGUE, AGUARDANDO_DIA, PENDENTE e NAO_APLICAVEL sem falsos alarmes', () => {
    // Terça-feira 2026-12-01 15:00 BRT (18:00 UTC)
    const tuesday15hBrt = new Date('2026-12-01T18:00:00.000Z');

    expect(
      classifyWeeklyReportStatus({
        status: StatusGrupo.EM_PAUSA,
        diaSemana: 1,
        hasReportThisWeek: false,
        now: tuesday15hBrt,
      }),
    ).toBe('NAO_APLICAVEL');

    expect(
      classifyWeeklyReportStatus({
        status: StatusGrupo.ATIVO,
        diaSemana: 1,
        hasReportThisWeek: true,
        now: tuesday15hBrt,
      }),
    ).toBe('ENTREGUE');

    // Grupo de quinta (4): na terça ainda está aguardando
    expect(
      classifyWeeklyReportStatus({
        status: StatusGrupo.ATIVO,
        diaSemana: 4,
        horario: '20:00',
        hasReportThisWeek: false,
        now: tuesday15hBrt,
      }),
    ).toBe('AGUARDANDO_DIA');

    // Grupo de terça (2) às 20:00: às 15:00 ainda aguarda
    expect(
      classifyWeeklyReportStatus({
        status: StatusGrupo.ATIVO,
        diaSemana: 2,
        horario: '20:00',
        hasReportThisWeek: false,
        now: tuesday15hBrt,
      }),
    ).toBe('AGUARDANDO_DIA');

    // Grupo de segunda (1): na terça já está pendente
    expect(
      classifyWeeklyReportStatus({
        status: StatusGrupo.ATIVO,
        diaSemana: 1,
        horario: '20:00',
        hasReportThisWeek: false,
        now: tuesday15hBrt,
      }),
    ).toBe('PENDENTE');
  });

  it('conta apenas AUSENTE consecutivos mais recentes (JUSTIFICADO e PRESENTE quebram a sequencia)', () => {
    expect(
      countConsecutiveAbsences([
        StatusPresencaGrupo.AUSENTE,
        StatusPresencaGrupo.AUSENTE,
        StatusPresencaGrupo.AUSENTE,
        StatusPresencaGrupo.PRESENTE,
      ]),
    ).toBe(3);

    expect(
      countConsecutiveAbsences([
        StatusPresencaGrupo.AUSENTE,
        StatusPresencaGrupo.JUSTIFICADO,
        StatusPresencaGrupo.AUSENTE,
        StatusPresencaGrupo.AUSENTE,
      ]),
    ).toBe(1);
  });
});
