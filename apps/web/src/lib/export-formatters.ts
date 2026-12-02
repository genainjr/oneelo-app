import { format, isValid, parseISO } from 'date-fns';
import { getCivilDateKey } from './utils';

export type ExportFormat = 'csv' | 'xlsx';
export type ExportFieldType =
  | 'text'
  | 'number'
  | 'currency'
  | 'date'
  | 'datetime'
  | 'phone';
export type ExportCellValue = string | number | boolean | null;

export interface ExportValuePair {
  csv: string;
  xlsx: ExportCellValue;
}

type DateInput = string | Date | null | undefined;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseInputDate(input: DateInput): Date | null {
  if (!input) return null;
  if (input instanceof Date) {
    return isValid(input) ? input : null;
  }
  if (typeof input === 'string') {
    const parsed = parseISO(input);
    if (isValid(parsed)) return parsed;
    const fallback = new Date(input);
    return isValid(fallback) ? fallback : null;
  }
  return null;
}

function formatCivilKeyPtBr(civilKey: string): string {
  const [y, m, d] = civilKey.split('-');
  if (!y || !m || !d) return civilKey;
  return `${d}/${m}/${y}`;
}

export function toExportDateValue(
  input: DateInput,
  mode: 'civil' | 'timestamp' = 'civil',
): ExportValuePair {
  if (!input) {
    return { csv: '', xlsx: null };
  }

  if (mode === 'civil') {
    const key = getCivilDateKey(input);
    if (!key) return { csv: '', xlsx: null };
    return {
      csv: formatCivilKeyPtBr(key),
      xlsx: key,
    };
  }

  const parsed = parseInputDate(input);
  if (!parsed) return { csv: '', xlsx: null };
  const localKey = `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
  return {
    csv: format(parsed, 'dd/MM/yyyy'),
    xlsx: localKey,
  };
}

export function toExportDateTimeValue(input: DateInput): ExportValuePair {
  const parsed = parseInputDate(input);
  if (!parsed) {
    return { csv: '', xlsx: null };
  }

  const localDateTime = `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}T${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
  return {
    csv: format(parsed, 'dd/MM/yyyy HH:mm'),
    xlsx: localDateTime,
  };
}
