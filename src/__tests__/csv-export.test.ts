import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCsvContent,
  buildReportCsvFilename,
} from '@/utils/csvExport';

test('buildCsvContent emits UTF-8 BOM, CRLF rows, escaped cells, and raw numeric amounts', () => {
  const csv = buildCsvContent(
    ['Mã Đơn', 'Ghi chú', 'Tổng Tiền (VND)'],
    [
      ['CB-001', 'Bánh "mới", cắt lát', 185000],
      ['CB-002', 'Line 1\nLine 2', 0],
    ]
  );

  assert.equal(csv.startsWith('\uFEFF'), true);
  const lines = csv.slice(1).split('\r\n');
  assert.equal(lines[0], 'sep=;');
  assert.equal(lines[1], '"Mã Đơn";"Ghi chú";"Tổng Tiền (VND)"');
  assert.equal(lines[2], '"CB-001";"Bánh ""mới"", cắt lát";185000');
  assert.equal(lines[3], '"CB-002";"Line 1\nLine 2";0');
});

test('buildReportCsvFilename includes sanitized prefix and ISO date', () => {
  const filename = buildReportCsvFilename('cobi-bread-staff-orders', '2026-12-23');
  assert.equal(filename, 'cobi-bread-staff-orders-2026-12-23.csv');

  const dated = buildReportCsvFilename('POS Report / VN', '2026-12-20_2026-12-23');
  assert.equal(dated, 'pos-report-vn-2026-12-20_2026-12-23.csv');
});
