import { PassThrough } from 'node:stream';
import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type {
  ExportCellValue,
  ExportColumnDto,
  ExportXlsxDto,
} from './dto/export-xlsx.dto';

export interface GeneratedXlsxResult {
  buffer: Buffer;
  fileName: string;
}

const HEADER_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 11,
  bold: true,
  color: { argb: 'FFFFFFFF' },
};

const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF18181B' },
};

const BODY_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 11,
  color: { argb: 'FF18181B' },
};

const ZEBRA_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8FAFC' },
};

const CELL_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
};

const ALIGN_LEFT: Partial<ExcelJS.Alignment> = {
  horizontal: 'left',
  vertical: 'middle',
};

const ALIGN_LEFT_WRAP: Partial<ExcelJS.Alignment> = {
  horizontal: 'left',
  vertical: 'middle',
  wrapText: true,
};

const ALIGN_RIGHT: Partial<ExcelJS.Alignment> = {
  horizontal: 'right',
  vertical: 'middle',
};

const ALIGN_CENTER: Partial<ExcelJS.Alignment> = {
  horizontal: 'center',
  vertical: 'middle',
};

const CURRENCY_NUM_FMT = '"R$ "#,##0.00';
const NUMBER_NUM_FMT = '#,##0';
const DATE_NUM_FMT = 'dd/mm/yyyy';
const DATETIME_NUM_FMT = 'dd/mm/yyyy hh:mm';
const TEXT_NUM_FMT = '@';

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_REGEX = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/;
const WRAP_KEYS = new Set(['descricao', 'observacoes', 'description']);

function getExcelColumnLetter(indexOneBased: number): string {
  let n = indexOneBased;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result || 'A';
}

export function sanitizeSheetName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31)
    .trim();
  return cleaned || 'Exportação';
}

export function sanitizeFilenamePrefix(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'exportacao';
}

function neutralizeFormulaPrefix(text: string): string {
  if (!text) return '';
  if (/^[=@\t\r]/.test(text)) {
    return `'${text}`;
  }
  return text;
}

function toFiniteNumber(val: ExportCellValue): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseUtcCivilDate(val: ExportCellValue): Date | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  const match = DATE_ONLY_REGEX.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function parseUtcCivilDateTime(val: ExportCellValue): Date | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  const match = DATETIME_REGEX.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? '0');
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function estimateDisplayLength(
  val: ExportCellValue,
  column: ExportColumnDto,
): number {
  if (val === null || val === undefined) return 0;
  const type = column.type ?? 'text';

  if (type === 'currency') {
    const n = toFiniteNumber(val);
    if (n !== null) {
      return `R$ ${n.toFixed(2)}`.length + 2;
    }
  }
  if (type === 'date') return 10;
  if (type === 'datetime') return 16;

  return String(val).length;
}

function resolveCellValueAndStyle(
  raw: ExportCellValue,
  column: ExportColumnDto,
): {
  value: ExcelJS.CellValue;
  numFmt?: string;
  alignment: Partial<ExcelJS.Alignment>;
} {
  const type = column.type ?? 'text';
  const isWrap = WRAP_KEYS.has(column.key);
  const leftAlign = isWrap ? ALIGN_LEFT_WRAP : ALIGN_LEFT;

  if (raw === null || raw === undefined || raw === '') {
    return { value: '', alignment: leftAlign };
  }

  if (type === 'currency') {
    const num = toFiniteNumber(raw);
    if (num !== null) {
      return {
        value: num,
        numFmt: CURRENCY_NUM_FMT,
        alignment: ALIGN_RIGHT,
      };
    }
  }

  if (type === 'number') {
    const num = toFiniteNumber(raw);
    if (num !== null) {
      return {
        value: num,
        numFmt: NUMBER_NUM_FMT,
        alignment: ALIGN_RIGHT,
      };
    }
  }

  if (type === 'date') {
    const dt = parseUtcCivilDate(raw);
    if (dt) {
      return {
        value: dt,
        numFmt: DATE_NUM_FMT,
        alignment: ALIGN_CENTER,
      };
    }
  }

  if (type === 'datetime') {
    const dt = parseUtcCivilDateTime(raw);
    if (dt) {
      return {
        value: dt,
        numFmt: DATETIME_NUM_FMT,
        alignment: ALIGN_CENTER,
      };
    }
  }

  if (type === 'phone') {
    return {
      value: String(raw),
      numFmt: TEXT_NUM_FMT,
      alignment: ALIGN_LEFT,
    };
  }

  if (typeof raw === 'boolean') {
    return {
      value: raw ? 'Sim' : 'Não',
      alignment: leftAlign,
    };
  }

  return {
    value: neutralizeFormulaPrefix(String(raw)),
    alignment: leftAlign,
  };
}

@Injectable()
export class XlsxExportService {
  async generateBuffer(dto: ExportXlsxDto): Promise<GeneratedXlsxResult> {
    const sheetName = sanitizeSheetName(dto.sheetName);
    const prefix = sanitizeFilenamePrefix(dto.filenamePrefix);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `${prefix}-${dateStamp}.xlsx`;

    const columnWidths = dto.columns.map((col, colIndex) => {
      let maxLen = col.label.length + 4;
      for (const row of dto.rows) {
        const len = estimateDisplayLength(row[colIndex] ?? null, col);
        if (len > maxLen) {
          maxLen = len;
        }
      }
      return Math.min(48, Math.max(12, maxLen + 2));
    });

    const stream = new PassThrough();
    const chunks: Buffer[] = [];
    const bufferPromise = new Promise<Buffer>((resolve, reject) => {
      stream.on('data', (chunk: Buffer) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });

    const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
      stream,
      useStyles: true,
      useSharedStrings: false,
    });
    workbook.creator = 'One Elo';
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet(sheetName, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    worksheet.columns = dto.columns.map((col, idx) => ({
      header: col.label,
      key: col.key,
      width: columnWidths[idx],
    }));

    const lastColumnLetter = getExcelColumnLetter(dto.columns.length);
    worksheet.autoFilter = `A1:${lastColumnLetter}1`;

    // Linha 1: Cabeçalho gerado pelo worksheet.columns
    const headerRow = worksheet.getRow(1);
    headerRow.height = 26;
    for (let colIdx = 1; colIdx <= dto.columns.length; colIdx++) {
      const cell = headerRow.getCell(colIdx);
      cell.font = HEADER_FONT;
      cell.fill = HEADER_FILL;
      cell.alignment = ALIGN_LEFT;
      cell.border = CELL_BORDER;
    }
    headerRow.commit();

    // Linhas de dados em streaming
    for (let rowIdx = 0; rowIdx < dto.rows.length; rowIdx++) {
      const sourceRow = dto.rows[rowIdx];
      const rowValues: ExcelJS.CellValue[] = [];
      const resolvedMeta: Array<ReturnType<typeof resolveCellValueAndStyle>> =
        [];

      for (let colIdx = 0; colIdx < dto.columns.length; colIdx++) {
        const col = dto.columns[colIdx];
        const rawCell = sourceRow[colIdx] ?? null;
        const resolved = resolveCellValueAndStyle(rawCell, col);
        rowValues.push(resolved.value);
        resolvedMeta.push(resolved);
      }

      const row = worksheet.addRow(rowValues);
      row.height = 20;
      const isZebra = rowIdx % 2 === 1;

      for (let colIdx = 1; colIdx <= dto.columns.length; colIdx++) {
        const meta = resolvedMeta[colIdx - 1];
        const cell = row.getCell(colIdx);
        cell.font = BODY_FONT;
        cell.border = CELL_BORDER;
        cell.alignment = meta.alignment;
        if (meta.numFmt) {
          cell.numFmt = meta.numFmt;
        }
        if (isZebra) {
          cell.fill = ZEBRA_FILL;
        }
      }

      row.commit();
    }

    await workbook.commit();
    const buffer = await bufferPromise;

    return { buffer, fileName };
  }
}
