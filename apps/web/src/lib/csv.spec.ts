import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildCsvContent, sanitizeCsvCell } from './csv';

describe('csv utilities and formula injection protection', () => {
  it('neutraliza prefixos perigosos (=, +, -, @, tab, cr) sem alterar texto seguro', () => {
    assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
    assert.equal(sanitizeCsvCell('+5585999998888'), "'+5585999998888");
    assert.equal(sanitizeCsvCell('-100'), "'-100");
    assert.equal(sanitizeCsvCell('@cmd'), "'@cmd");
    assert.equal(sanitizeCsvCell('\t123'), "'\t123");
    assert.equal(sanitizeCsvCell('\r123'), "'\r123");
    assert.equal(sanitizeCsvCell('Comunidade Cristã'), 'Comunidade Cristã');
    assert.equal(sanitizeCsvCell(null), '');
  });

  it('gera CSV com BOM UTF-8, escape de aspas e sanitizacao', () => {
    const csv = buildCsvContent(
      ['Nome', 'Observação'],
      [['João "Silva"', '=1+1']],
    );

    assert.ok(csv.startsWith('\uFEFF'));
    assert.equal(
      csv,
      '\uFEFF"Nome","Observação"\r\n"João ""Silva""","\'=1+1"',
    );
  });
});
