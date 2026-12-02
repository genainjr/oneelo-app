import ExcelJS from 'exceljs';
import {
  XlsxExportService,
  sanitizeFilenamePrefix,
  sanitizeSheetName,
} from './xlsx-export.service';

describe('XlsxExportService', () => {
  const service = new XlsxExportService();

  it('sanitiza nome da aba (max 31 chars e caracteres invalidos) e prefixo de arquivo', () => {
    expect(sanitizeSheetName('Agenda: Cultos/2026 * [Oficial]?')).toBe(
      'Agenda Cultos 2026 Oficial',
    );
    expect(sanitizeSheetName('A'.repeat(45))).toHaveLength(31);
    expect(sanitizeSheetName('///???')).toBe('Exportação');
    expect(sanitizeFilenamePrefix('Financeiro & Dízimos!')).toBe(
      'financeiro-dizimos',
    );
  });

  it('gera .xlsx em streaming com aba congelada, autofilter, larguras e tipos nativos corretos', async () => {
    const result = await service.generateBuffer({
      filenamePrefix: 'financeiro',
      sheetName: 'Financeiro: 2026',
      columns: [
        { key: 'date', label: 'Data', type: 'date' },
        { key: 'dataInicio', label: 'Início', type: 'datetime' },
        { key: 'whatsapp', label: 'WhatsApp', type: 'phone' },
        { key: 'dias', label: 'Dias', type: 'number' },
        { key: 'amount', label: 'Valor', type: 'currency' },
        { key: 'description', label: 'Descrição', type: 'text' },
      ],
      rows: [
        [
          '2026-12-01',
          '2026-12-01T19:30',
          '+5585999998888',
          12,
          150.5,
          '=SUM(A1:A2)',
        ],
        [
          '2026-12-02',
          '2026-12-02T20:00',
          '+5511988887777',
          4,
          1000,
          '@cmd|calc',
        ],
      ],
    });

    expect(result.fileName).toMatch(/^financeiro-\d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(result.buffer.length).toBeGreaterThan(1000);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(result.buffer as unknown as ArrayBuffer);
    expect(wb.creator).toBe('One Elo');

    const sheet = wb.getWorksheet('Financeiro 2026');
    expect(sheet).toBeDefined();
    expect(sheet!.views).toEqual([
      expect.objectContaining({ state: 'frozen', ySplit: 1 }),
    ]);
    expect(sheet!.autoFilter).toBe('A1:F1');

    // Larguras dentro dos limites [12, 48]
    sheet!.columns.forEach((col) => {
      expect(col.width).toBeGreaterThanOrEqual(12);
      expect(col.width).toBeLessThanOrEqual(48);
    });

    const row2 = sheet!.getRow(2);
    // Data civil UTC sem desvio de fuso
    const dateVal = row2.getCell(1).value as Date;
    expect(dateVal).toBeInstanceOf(Date);
    expect(dateVal.getUTCFullYear()).toBe(2026);
    expect(dateVal.getUTCMonth()).toBe(11);
    expect(dateVal.getUTCDate()).toBe(1);
    expect(row2.getCell(1).numFmt).toBe('dd/mm/yyyy');

    // Datetime na Agenda preserva data e hora exatas
    const dtVal = row2.getCell(2).value as Date;
    expect(dtVal).toBeInstanceOf(Date);
    expect(dtVal.getUTCHours()).toBe(19);
    expect(dtVal.getUTCMinutes()).toBe(30);
    expect(row2.getCell(2).numFmt).toBe('dd/mm/yyyy hh:mm');

    // Telefone preservado como texto sem apóstrofo literal visível
    expect(row2.getCell(3).value).toBe('+5585999998888');
    expect(row2.getCell(3).numFmt).toBe('@');

    // Inteiro e Moeda nativos
    expect(row2.getCell(4).value).toBe(12);
    expect(row2.getCell(4).numFmt).toBe('#,##0');

    expect(row2.getCell(5).value).toBe(150.5);
    expect(row2.getCell(5).numFmt).toBe('"R$ "#,##0.00');

    // Proteção anti-formula injection para texto (nunca gravado como { formula })
    expect(row2.getCell(6).value).toBe("'=SUM(A1:A2)");
    expect(sheet!.getRow(3).getCell(6).value).toBe("'@cmd|calc");
  });
});
