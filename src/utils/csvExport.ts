export type CsvCellValue = string | number | boolean | null | undefined;

function formatCsvCell(val: CsvCellValue): string {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return String(val);
  }
  const text = val === null || val === undefined ? '' : String(val);
  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * Builds Excel-compatible UTF-8 BOM CSV content with CRLF line endings.
 * Finite numeric values are written unquoted so Excel recognizes currency/quantity columns as numbers.
 */
export function buildCsvContent(
  headers: readonly string[],
  rows: readonly (readonly CsvCellValue[])[]
): string {
  const headerLine = headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(';');
  const dataLines = rows.map((row) => row.map(formatCsvCell).join(';'));
  return `\uFEFFsep=;\r\n${[headerLine, ...dataLines].join('\r\n')}`;
}

export function buildReportCsvFilename(prefix: string, dateLabel?: string): string {
  const safePrefix = prefix
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'report';
  const safeDate = (dateLabel || new Date().toISOString().slice(0, 10))
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-');
  return `${safePrefix}-${safeDate}.csv`;
}

export function downloadCsvFile(
  filename: string,
  headers: readonly string[],
  rows: readonly (readonly CsvCellValue[])[]
): void {
  const csvContent = buildCsvContent(headers, rows);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
