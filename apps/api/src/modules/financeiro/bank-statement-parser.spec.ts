import * as ExcelJS from 'exceljs';
import {
  computeImportHash,
  parseBankStatement,
  parseCsv,
  parseOfx,
} from './bank-statement-parser';

describe('bank-statement-parser', () => {
  it('parses OFX SGML 1.x transactions correctly', () => {
    const ofx = `
OFXHEADER:100
<OFX>
<BANKMSGSRSV1>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20260410120000[-3:BRT]
<TRNAMT>150.50
<FITID>FIT-001
<MEMO>PIX DIZIMO JOAO
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20260411120000[-3:BRT]
<TRNAMT>-45.90
<FITID>FIT-002
<NAME>TARIFA BANCARIA
</STMTTRN>
</BANKMSGSRSV1>
</OFX>`;

    const rows = parseOfx(ofx);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      externalTransactionId: 'FIT-001',
      date: '2026-04-10',
      type: 'INCOME',
      amount: 150.5,
      description: 'PIX DIZIMO JOAO',
    });
    expect(rows[1]).toMatchObject({
      externalTransactionId: 'FIT-002',
      date: '2026-04-11',
      type: 'EXPENSE',
      amount: 45.9,
      description: 'TARIFA BANCARIA',
    });
  });

  it('parses CSV with semicolon separator and Brazilian currency format', () => {
    const csv = [
      'Data;Descrição;Valor',
      '10/04/2026;Oferta Culto Domingo;1.250,00',
      '11/04/2026;Conta de Luz;-320,45',
    ].join('\n');

    const { rows, detectedColumns } = parseCsv(Buffer.from(csv, 'utf8'));
    expect(detectedColumns).toEqual(['Data', 'Descrição', 'Valor']);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      date: '2026-04-10',
      type: 'INCOME',
      amount: 1250,
      description: 'Oferta Culto Domingo',
    });
    expect(rows[1]).toMatchObject({
      date: '2026-04-11',
      type: 'EXPENSE',
      amount: 320.45,
      description: 'Conta de Luz',
    });
  });

  it('parses XLSX bank statement', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Extrato');
    ws.addRow(['Data', 'Historico', 'Entrada', 'Saida']);
    ws.addRow(['2026-04-12', 'PIX Recebido', 500, null]);
    ws.addRow(['2026-04-13', 'Agua', null, 120.5]);

    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    const result = await parseBankStatement(buffer, 'extrato.xlsx');
    expect(result.format).toBe('XLSX');
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({
      date: '2026-04-12',
      type: 'INCOME',
      amount: 500,
    });
    expect(result.rows[1]).toMatchObject({
      date: '2026-04-13',
      type: 'EXPENSE',
      amount: 120.5,
    });
  });

  it('computes deterministic importHash', () => {
    const h1 = computeImportHash('t1', 'a1', '2026-04-10', 100.5, 'INCOME', 'PIX João');
    const h2 = computeImportHash('t1', 'a1', '2026-04-10', 100.5, 'INCOME', '  pix   joao ');
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });
});
