import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getGroupTerminologyLabels } from './group-terminology';

describe('group-terminology', () => {
  it('retorna GRUPOS_CRESCIMENTO como padrão em português', () => {
    const labels = getGroupTerminologyLabels(undefined, 'pt-BR');
    assert.equal(labels.singular, 'Grupo de Crescimento');
    assert.equal(labels.plural, 'Grupos de Crescimento');
    assert.equal(labels.shortPlural, 'Grupos');
  });

  it('retorna PEQUENOS_GRUPOS e CELULAS corretamente em pt-BR e en-US', () => {
    const pgPt = getGroupTerminologyLabels('PEQUENOS_GRUPOS', 'pt-PT');
    assert.equal(pgPt.singular, 'Pequeno Grupo');
    assert.equal(pgPt.shortPlural, 'Pequenos Grupos');

    const celPt = getGroupTerminologyLabels('CELULAS', 'pt-BR');
    assert.equal(celPt.singular, 'Célula');
    assert.equal(celPt.plural, 'Células');
    assert.equal(celPt.manageTitle, 'Gerenciamento de Células');

    const celEn = getGroupTerminologyLabels('CELULAS', 'en-US');
    assert.equal(celEn.singular, 'Cell Group');
    assert.equal(celEn.shortPlural, 'Cell Groups');
  });
});
