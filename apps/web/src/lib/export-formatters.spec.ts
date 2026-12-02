import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { toExportDateTimeValue, toExportDateValue } from './export-formatters';

describe('export-formatters', () => {
  it('normaliza data civil sem recuo de fuso horario', () => {
    const result = toExportDateValue('1990-05-14T00:00:00.000Z', 'civil');
    assert.deepEqual(result, {
      csv: '14/05/1990',
      xlsx: '1990-05-14',
    });

    assert.deepEqual(toExportDateValue(null, 'civil'), {
      csv: '',
      xlsx: null,
    });
  });

  it('normaliza timestamp para date local e datetime local sem salto de dia', () => {
    const sample = new Date(2026, 11, 1, 22, 45, 0); // 01/12/2026 22:45 local
    assert.deepEqual(toExportDateValue(sample, 'timestamp'), {
      csv: '01/12/2026',
      xlsx: '2026-12-01',
    });
    assert.deepEqual(toExportDateTimeValue(sample), {
      csv: '01/12/2026 22:45',
      xlsx: '2026-12-01T22:45',
    });
  });
});
