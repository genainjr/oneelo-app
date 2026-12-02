const DANGEROUS_CSV_PREFIX_REGEX = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(cell: unknown): string {
  const raw = String(cell ?? '');
  if (!raw) return '';
  return DANGEROUS_CSV_PREFIX_REGEX.test(raw) ? `'${raw}` : raw;
}

export function buildCsvContent(headers: string[], rows: string[][]): string {
  const escape = (cell: unknown) =>
    `"${sanitizeCsvCell(cell).replace(/"/g, '""')}"`;

  const content = [headers, ...rows]
    .map((row) => row.map(escape).join(','))
    .join('\r\n');

  return '\uFEFF' + content;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: string[][],
) {
  const content = buildCsvContent(headers, rows);
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
