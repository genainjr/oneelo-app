import { createHash } from 'crypto';
import * as ExcelJS from 'exceljs';

export type BankStatementFormat = 'OFX' | 'CSV' | 'XLSX';

export interface CsvColumnMapping {
  dateColumn?: string;
  descriptionColumn?: string;
  amountColumn?: string;
  creditColumn?: string;
  debitColumn?: string;
}

export interface ParsedStatementRow {
  rowIndex: number;
  externalTransactionId: string | null;
  date: string; // YYYY-MM-DD
  type: 'INCOME' | 'EXPENSE';
  amount: number; // sempre positivo
  description: string;
  rawType?: string;
}

export interface ParsedBankStatement {
  format: BankStatementFormat;
  rows: ParsedStatementRow[];
  detectedColumns?: string[];
}

export function normalizeMemo(memo: string): string {
  return memo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeImportHash(
  tenantId: string,
  accountId: string,
  dateYmd: string,
  amount: number,
  type: 'INCOME' | 'EXPENSE',
  memo: string,
): string {
  const amountCents = Math.round(amount * 100);
  const signedCents = type === 'EXPENSE' ? -amountCents : amountCents;
  const payload = `${tenantId}:${accountId}:${dateYmd}:${signedCents}:${normalizeMemo(memo)}`;
  return createHash('sha256').update(payload).digest('hex');
}

function decodeBuffer(buffer: Buffer): string {
  const utf8 = buffer.toString('utf8');
  if (utf8.includes('\uFFFD')) {
    return buffer.toString('latin1');
  }
  return utf8.replace(/^\uFEFF/, '');
}

function parseOfxDate(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8) return null;
  const y = digits.slice(0, 4);
  const m = digits.slice(4, 6);
  const d = digits.slice(6, 8);
  return `${y}-${m}-${d}`;
}

function extractOfxTag(block: string, tag: string): string | null {
  const regex = new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : null;
}

export function parseOfx(content: string): ParsedStatementRow[] {
  const rows: ParsedStatementRow[] = [];
  const parts = content.split(/<STMTTRN>/i).slice(1);

  parts.forEach((part, idx) => {
    const endIdx = part.search(/<\/STMTTRN>|<\/BANKTRANLIST>/i);
    const block = endIdx >= 0 ? part.slice(0, endIdx) : part;

    const dtPosted = extractOfxTag(block, 'DTPOSTED');
    const trnAmt = extractOfxTag(block, 'TRNAMT');
    const fitId = extractOfxTag(block, 'FITID');
    const trnType = extractOfxTag(block, 'TRNTYPE');
    const memo = extractOfxTag(block, 'MEMO');
    const name = extractOfxTag(block, 'NAME');

    if (!dtPosted || !trnAmt) return;
    const date = parseOfxDate(dtPosted);
    const numericAmount = Number(trnAmt.replace(',', '.'));
    if (!date || Number.isNaN(numericAmount) || numericAmount === 0) return;

    const type: 'INCOME' | 'EXPENSE' = numericAmount >= 0 ? 'INCOME' : 'EXPENSE';
    const description = [name, memo].filter(Boolean).join(' - ') || 'Movimentação bancária';

    rows.push({
      rowIndex: idx + 1,
      externalTransactionId: fitId || null,
      date,
      type,
      amount: Math.abs(numericAmount),
      description: description.trim(),
      rawType: trnType ?? undefined,
    });
  });

  return rows;
}

function parseFlexibleDate(raw: unknown): string | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const str = String(raw ?? '').trim();
  if (!str) return null;

  // YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const brMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2].padStart(2, '0')}-${brMatch[1].padStart(2, '0')}`;
  }

  return null;
}

function parseFlexibleAmount(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  let str = String(raw ?? '').trim();
  if (!str) return null;
  str = str.replace(/[R$\s]/g, '');

  // Formato brasileiro: 1.234,56 ou -1.234,56
  if (/^-?\d{1,3}(\.\d{3})*,\d{1,2}$/.test(str) || /^-?\d+,\d{1,2}$/.test(str)) {
    str = str.replace(/\./g, '').replace(',', '.');
  } else {
    str = str.replace(/,/g, '');
  }

  const num = Number(str);
  return Number.isFinite(num) ? num : null;
}

function splitCsvLine(line: string, separator: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === separator && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function mapTabularRows(
  headers: string[],
  dataRows: unknown[][],
  mapping?: CsvColumnMapping,
): { rows: ParsedStatementRow[]; detectedColumns: string[] } {
  const normalizedHeaders = headers.map((h) => normalizeMemo(h));

  const findCol = (explicit: string | undefined, candidates: string[]): number => {
    if (explicit) {
      const idx = headers.findIndex((h) => h.trim().toLowerCase() === explicit.trim().toLowerCase());
      if (idx >= 0) return idx;
    }
    return normalizedHeaders.findIndex((h) => candidates.some((c) => h.includes(c)));
  };

  const dateIdx = findCol(mapping?.dateColumn, ['data', 'date', 'dt']);
  const descIdx = findCol(mapping?.descriptionColumn, ['descricao', 'historico', 'memo', 'titulo', 'lancamento', 'description']);
  const amountIdx = findCol(mapping?.amountColumn, ['valor', 'amount', 'quantia']);
  const creditIdx = findCol(mapping?.creditColumn, ['entrada', 'credito', 'credit']);
  const debitIdx = findCol(mapping?.debitColumn, ['saida', 'debito', 'debit']);

  const rows: ParsedStatementRow[] = [];

  if (dateIdx < 0 || (amountIdx < 0 && creditIdx < 0 && debitIdx < 0)) {
    return { rows, detectedColumns: headers };
  }

  dataRows.forEach((cols, idx) => {
    const date = parseFlexibleDate(cols[dateIdx]);
    if (!date) return;

    let signedAmount: number | null = null;
    if (amountIdx >= 0) {
      signedAmount = parseFlexibleAmount(cols[amountIdx]);
    } else {
      const credit = creditIdx >= 0 ? parseFlexibleAmount(cols[creditIdx]) : null;
      const debit = debitIdx >= 0 ? parseFlexibleAmount(cols[debitIdx]) : null;
      if (credit && credit !== 0) signedAmount = Math.abs(credit);
      else if (debit && debit !== 0) signedAmount = -Math.abs(debit);
    }

    if (signedAmount === null || signedAmount === 0) return;

    const description =
      (descIdx >= 0 ? String(cols[descIdx] ?? '').trim() : '') || 'Movimentação bancária';

    rows.push({
      rowIndex: idx + 1,
      externalTransactionId: null,
      date,
      type: signedAmount >= 0 ? 'INCOME' : 'EXPENSE',
      amount: Math.abs(signedAmount),
      description,
    });
  });

  return { rows, detectedColumns: headers };
}

export function parseCsv(
  buffer: Buffer,
  mapping?: CsvColumnMapping,
): { rows: ParsedStatementRow[]; detectedColumns: string[] } {
  const content = decodeBuffer(buffer);
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { rows: [], detectedColumns: [] };
  }

  const firstLine = lines[0];
  const semicolonCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const separator = semicolonCount >= commaCount ? ';' : ',';

  const headers = splitCsvLine(lines[0], separator);
  const dataRows = lines.slice(1).map((line) => splitCsvLine(line, separator));

  return mapTabularRows(headers, dataRows, mapping);
}

export async function parseXlsx(
  buffer: Buffer,
  mapping?: CsvColumnMapping,
): Promise<{ rows: ParsedStatementRow[]; detectedColumns: string[] }> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    return { rows: [], detectedColumns: [] };
  }

  const allRows: unknown[][] = [];
  worksheet.eachRow((row) => {
    const values = Array.isArray(row.values) ? row.values.slice(1) : [];
    if (values.some((v) => v !== null && v !== undefined && String(v).trim() !== '')) {
      allRows.push(values);
    }
  });

  if (allRows.length < 2) {
    return { rows: [], detectedColumns: [] };
  }

  const headers = allRows[0].map((v) => String(v ?? '').trim());
  return mapTabularRows(headers, allRows.slice(1), mapping);
}

export async function parseBankStatement(
  buffer: Buffer,
  fileName: string,
  mapping?: CsvColumnMapping,
): Promise<ParsedBankStatement> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.ofx') || lower.endsWith('.qfx')) {
    const content = decodeBuffer(buffer);
    return { format: 'OFX', rows: parseOfx(content) };
  }

  if (lower.endsWith('.xlsx')) {
    const { rows, detectedColumns } = await parseXlsx(buffer, mapping);
    return { format: 'XLSX', rows, detectedColumns };
  }

  const { rows, detectedColumns } = parseCsv(buffer, mapping);
  return { format: 'CSV', rows, detectedColumns };
}
