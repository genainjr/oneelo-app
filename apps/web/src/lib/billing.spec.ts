import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDocumentMask,
  getCyclePriceFromCatalog,
  isValidCnpj,
  isValidCpf,
  isValidCpfOrCnpj,
} from './billing-utils';

describe('billing helpers (FT-031)', () => {
  it('valida CPF e CNPJ corretamente', () => {
    assert.equal(isValidCpf('52998224725'), true);
    assert.equal(isValidCpf('52998224726'), false);
    assert.equal(isValidCnpj('11222333000181'), true);
    assert.equal(isValidCnpj('11222333000182'), false);
    assert.equal(isValidCpfOrCnpj('529.982.247-25'), true);
    assert.equal(isValidCpfOrCnpj('11.222.333/0001-81'), true);
    assert.equal(isValidCpfOrCnpj('123456'), false);
  });

  it('aplica máscara progressiva de CPF e CNPJ', () => {
    assert.equal(formatDocumentMask('52998224725'), '529.982.247-25');
    assert.equal(formatDocumentMask('11222333000181'), '11.222.333/0001-81');
  });

  it('mantém paridade de preços com a tabela oficial (Essencial e Profissional)', () => {
    assert.equal(getCyclePriceFromCatalog('BASICO', 'MENSAL'), 89);
    assert.equal(getCyclePriceFromCatalog('BASICO', 'ANUAL'), 888);
    assert.equal(getCyclePriceFromCatalog('PROFISSIONAL', 'MENSAL'), 149);
    assert.equal(getCyclePriceFromCatalog('PROFISSIONAL', 'ANUAL'), 1488);
  });
});
