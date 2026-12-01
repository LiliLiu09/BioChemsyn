import assert from 'node:assert/strict';
import test from 'node:test';
import XLSX from 'xlsx';
import { testLoader } from './ts-test-loader.mjs';

const { productExportCsv, downloadProductExport } = testLoader()('lib/product-export.ts');
const columns = [{ key: 'catalogNo', label: '产品编号' }, { key: 'details', label: '基本信息' }, { key: 'price', label: '价格' }];
const fixture = { id: 'p-1', catalogNo: '00123', cas: '58-86-6', nameCn: '木糖', price: 0, details: '<div>中文，说明 "quoted"</div><div>C<sub>6</sub>H<sub>12</sub>O<sub>6</sub> &amp; β</div>', translations: { en: { details: '<div>English</div>' } } };

test('CSV contains only selected columns in order, with UTF-8 BOM, escaped quotes and multiline plain text', () => {
  const before = JSON.stringify(fixture);
  const csv = productExportCsv([fixture], columns);
  assert.ok(csv.startsWith('\uFEFF"产品编号","基本信息","价格"\r\n'));
  const workbook = XLSX.read(Buffer.from(csv, 'utf8'), { type: 'buffer', raw: true });
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, blankrows: false });
  assert.deepEqual(rows, [['产品编号', '基本信息', '价格'], ['00123', '中文，说明 "quoted"\nC6H12O6 & β', '0']]);
  assert.equal(JSON.stringify(fixture), before);
  assert.ok(!csv.includes('58-86-6') && !csv.includes('translations') && !csv.includes('<div>'));
});

test('CSV keeps empty and long text, guards formulas and rejects empty selection', () => {
  const csv = productExportCsv([{ ...fixture, details: 'x'.repeat(40000), catalogNo: '=HYPERLINK("https://example.test")' }], columns);
  assert.ok(csv.includes('x'.repeat(40000)));
  assert.ok(csv.includes("\"'=HYPERLINK("));
  assert.equal(productExportCsv([{ ...fixture, price: undefined }], [{ key: 'price', label: '价格' }]), '\uFEFF"价格"\r\n""\r\n');
  assert.throws(() => productExportCsv([], columns), /NO_PRODUCTS_TO_EXPORT/);
  assert.throws(() => productExportCsv([fixture], []), /NO_COLUMNS_TO_EXPORT/);
});

test('download creates a CSV file with the correct MIME type and releases its temporary link', async () => {
  const previous = { document: global.document, create: URL.createObjectURL, revoke: URL.revokeObjectURL, timeout: global.setTimeout };
  let blob, clicked = false, removed = false, revoked;
  const link = { click() { clicked = true; }, remove() { removed = true; } };
  global.document = { createElement: () => link, body: { appendChild: () => {} } };
  URL.createObjectURL = value => { blob = value; return 'blob:test'; };
  URL.revokeObjectURL = value => { revoked = value; };
  global.setTimeout = fn => { fn(); return 0; };
  try {
    await downloadProductExport([fixture], 'filtered', columns);
    assert.match(link.download, /^kasons-products-filtered-\d{4}-\d{2}-\d{2}\.csv$/);
    assert.equal(blob.type, 'text/csv;charset=utf-8');
    assert.equal(clicked && removed, true);
    assert.equal(revoked, 'blob:test');
  } finally {
    global.document = previous.document;
    URL.createObjectURL = previous.create;
    URL.revokeObjectURL = previous.revoke;
    global.setTimeout = previous.timeout;
  }
});
