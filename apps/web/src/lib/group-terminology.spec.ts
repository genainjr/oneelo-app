import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getGroupTerminologyLabels } from './group-terminology';

describe('group-terminology', () => {
  it('retorna GRUPOS_CRESCIMENTO como padrão em português', () => {
    const labels = getGroupTerminologyLabels(undefined, 'pt-BR');
    assert.equal(labels.singular, 'Grupo de Crescimento');
    assert.equal(labels.plural, 'Grupos de Crescimento');
    assert.equal(labels.shortPlural, 'Grupos');
    assert.equal(labels.createCta, 'Novo Grupo');
    assert.equal(labels.activePlural, 'Grupos Ativos');
    assert.equal(labels.unassignedLabel, 'Sem Grupo');
  });

  it('retorna PEQUENOS_GRUPOS e CELULAS corretamente com concordância em pt-BR, pt-PT e en-US', () => {
    const pgPt = getGroupTerminologyLabels('PEQUENOS_GRUPOS', 'pt-PT');
    assert.equal(pgPt.singular, 'Pequeno Grupo');
    assert.equal(pgPt.shortPlural, 'Pequenos Grupos');
    assert.equal(pgPt.createCta, 'Novo Pequeno Grupo');

    const celPt = getGroupTerminologyLabels('CELULAS', 'pt-BR');
    assert.equal(celPt.singular, 'Célula');
    assert.equal(celPt.plural, 'Células');
    assert.equal(celPt.createCta, 'Nova Célula');
    assert.equal(celPt.activePlural, 'Células Ativas');
    assert.equal(celPt.unassignedLabel, 'Sem Célula');
    assert.equal(celPt.manageTitle, 'Gerenciamento de Células');

    const celEn = getGroupTerminologyLabels('CELULAS', 'en-US');
    assert.equal(celEn.singular, 'Cell Group');
    assert.equal(celEn.shortPlural, 'Cell Groups');
    assert.equal(celEn.createCta, 'New Cell Group');
  });

  it('resolve PERSONALIZADO com termo customizado em pt-BR e en-US e aplica fallback quando vazio/nulo', () => {
    const customPt = getGroupTerminologyLabels(
      'PERSONALIZADO',
      'pt-BR',
      '  GCeM  ',
    );
    assert.equal(customPt.singular, 'GCeM');
    assert.equal(customPt.plural, 'GCeM');
    assert.equal(customPt.shortPlural, 'GCeM');
    assert.equal(customPt.createCta, 'Criar GCeM');
    assert.equal(customPt.unassignedLabel, 'Sem GCeM');
    assert.equal(customPt.manageTitle, 'Gerenciamento — GCeM');

    const customEn = getGroupTerminologyLabels(
      'PERSONALIZADO',
      'en-US',
      'Life Group',
    );
    assert.equal(customEn.createCta, 'New Life Group');
    assert.equal(customEn.unassignedLabel, 'No Life Group');

    const fallbackNull = getGroupTerminologyLabels('PERSONALIZADO', 'pt-BR', null);
    assert.equal(fallbackNull.singular, 'Grupo de Crescimento');

    const fallbackEmpty = getGroupTerminologyLabels('PERSONALIZADO', 'pt-BR', '   ');
    assert.equal(fallbackEmpty.plural, 'Grupos de Crescimento');
  });
});
