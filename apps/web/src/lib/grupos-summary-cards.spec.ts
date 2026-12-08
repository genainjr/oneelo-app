import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGruposSummaryCards,
  buildWhatsappUrl,
} from './grupos-summary-cards';

describe('grupos-summary-cards', () => {
  const sampleMetrics = {
    gruposAtivos: 6,
    mediaPresencaSemana: 84,
    visitantesSemana: 5,
    relatoriosPendentes: 2,
    membrosSemGrupo: 14,
    alertasAusencia: [],
  };

  it('exibe todos os 5 cards (incluindo membrosSemGrupo) para ADMIN/STAFF', () => {
    const cards = buildGruposSummaryCards({
      metrics: sampleMetrics,
      isAdminOrStaff: true,
    });

    assert.deepEqual(
      cards.map((c) => ({ key: c.key, value: c.value })),
      [
        { key: 'gruposAtivos', value: 6 },
        { key: 'mediaPresencaSemana', value: '84%' },
        { key: 'visitantesSemana', value: 5 },
        { key: 'relatoriosPendentes', value: 2 },
        { key: 'membrosSemGrupo', value: 14 },
      ],
    );
  });

  it('omite membrosSemGrupo para BASIC líder ou co-líder mantendo os 4 cards dos grupos liderados', () => {
    const cards = buildGruposSummaryCards({
      metrics: { ...sampleMetrics, gruposAtivos: 2, membrosSemGrupo: 0 },
      isAdminOrStaff: false,
    });

    assert.deepEqual(
      cards.map((c) => c.key),
      [
        'gruposAtivos',
        'mediaPresencaSemana',
        'visitantesSemana',
        'relatoriosPendentes',
      ],
    );
    assert.equal(cards[0]?.value, 2);
  });

  it('exibe — quando mediaPresencaSemana é null e 0% quando é 0', () => {
    const nullCards = buildGruposSummaryCards({
      metrics: { ...sampleMetrics, mediaPresencaSemana: null },
      isAdminOrStaff: false,
    });
    assert.equal(nullCards[1]?.value, '—');

    const zeroCards = buildGruposSummaryCards({
      metrics: { ...sampleMetrics, mediaPresencaSemana: 0 },
      isAdminOrStaff: false,
    });
    assert.equal(zeroCards[1]?.value, '0%');
  });

  it('usa fallback seguro quando metrics é null', () => {
    const cards = buildGruposSummaryCards({
      metrics: null,
      isAdminOrStaff: true,
    });

    assert.deepEqual(
      cards.map((c) => ({ key: c.key, value: c.value })),
      [
        { key: 'gruposAtivos', value: 0 },
        { key: 'mediaPresencaSemana', value: '—' },
        { key: 'visitantesSemana', value: 0 },
        { key: 'relatoriosPendentes', value: 0 },
        { key: 'membrosSemGrupo', value: 0 },
      ],
    );
  });

  it('buildWhatsappUrl evita duplicar DDI 55 em números E.164 e preserva DDD 55 local', () => {
    assert.equal(buildWhatsappUrl('+5511999998888'), 'https://wa.me/5511999998888');
    assert.equal(buildWhatsappUrl('5511999998888'), 'https://wa.me/5511999998888');
    assert.equal(buildWhatsappUrl('(55) 99999-8888'), 'https://wa.me/5555999998888');
    assert.equal(buildWhatsappUrl('(11) 99999-8888'), 'https://wa.me/5511999998888');
    assert.equal(buildWhatsappUrl(null), null);
    assert.equal(buildWhatsappUrl('   '), null);
  });
});
