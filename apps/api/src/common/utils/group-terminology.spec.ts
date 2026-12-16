import { GroupTerminology } from '@prisma/client';
import {
  GROUP_TERMINOLOGY_CUSTOM_MAX_LENGTH,
  resolveGroupTerminologyLabels,
  sanitizeCustomGroupTerminology,
} from './group-terminology';

describe('group-terminology helper', () => {
  it('sanitiza espaços, tags HTML, caracteres de controle e limita tamanho', () => {
    expect(sanitizeCustomGroupTerminology('   GCeM   Vida   ')).toBe('GCeM Vida');
    expect(sanitizeCustomGroupTerminology('<script>alert(1)</script>GCeM')).toBe(
      'alert(1) GCeM',
    );
    expect(sanitizeCustomGroupTerminology('   \n\t  ')).toBeNull();
    expect(sanitizeCustomGroupTerminology(null)).toBeNull();

    const longInput = 'A'.repeat(60);
    expect(sanitizeCustomGroupTerminology(longInput)).toHaveLength(
      GROUP_TERMINOLOGY_CUSTOM_MAX_LENGTH,
    );
  });

  it('resolve presets padrão corretamente', () => {
    expect(resolveGroupTerminologyLabels(GroupTerminology.GRUPOS_CRESCIMENTO).plural).toBe(
      'Grupos de Crescimento',
    );
    expect(resolveGroupTerminologyLabels(GroupTerminology.PEQUENOS_GRUPOS).plural).toBe(
      'Pequenos Grupos',
    );
    expect(resolveGroupTerminologyLabels(GroupTerminology.CELULAS).unassignedLabel).toBe(
      'Sem Célula',
    );
  });

  it('resolve terminologia PERSONALIZADO com termo válido e faz fallback quando vazio/nulo', () => {
    const custom = resolveGroupTerminologyLabels(
      GroupTerminology.PERSONALIZADO,
      '  Grupo de Relacionamento  ',
    );
    expect(custom).toEqual({
      plural: 'Grupo de Relacionamento',
      activePlural: 'Grupo de Relacionamento (Ativos)',
      unassignedLabel: 'Sem Grupo de Relacionamento',
      reportTitle: 'Saúde — Grupo de Relacionamento',
      slug: 'grupo-de-relacionamento',
    });

    const fallbackNull = resolveGroupTerminologyLabels(
      GroupTerminology.PERSONALIZADO,
      null,
    );
    expect(fallbackNull.plural).toBe('Grupos de Crescimento');

    const fallbackEmpty = resolveGroupTerminologyLabels(
      GroupTerminology.PERSONALIZADO,
      '   ',
    );
    expect(fallbackEmpty.plural).toBe('Grupos de Crescimento');
  });
});
