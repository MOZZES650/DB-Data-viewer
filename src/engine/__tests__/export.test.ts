import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILTIN_DATASETS } from '../../data';
import { buildExportBlob, generateGoCode, serializeExport } from '../export';
import { asyncBufferFromBlob, streamParseParquetBuffer } from '../io';
import type { DataRow, Dataset, PipelineStep } from '../../types/pipeline';

test('serializeExport produces valid CSV, JSON, SQL, Markdown, and Go CLI code', () => {
  const orders = BUILTIN_DATASETS[0];
  const subsetCols = orders.columns.slice(0, 3);
  const subsetRows = orders.rows.slice(0, 2);
  const steps: PipelineStep[] = [
    {
      id: 'f1',
      type: 'filter',
      label: 'Status filter',
      enabled: true,
      config: {
        combinator: 'AND',
        rules: [{ id: 'r1', column: 'status', operator: 'equals', value: 'Completed' }],
      },
    },
  ];

  const csvOut = serializeExport('csv', subsetCols, subsetRows, orders, steps);
  assert.ok(csvOut.startsWith('order_id,order_date,customer\n'));

  const jsonOut = serializeExport('json', subsetCols, subsetRows, orders, steps);
  assert.equal(JSON.parse(jsonOut).length, 2);

  const sqlOut = serializeExport('sql', subsetCols, subsetRows, orders, steps);
  assert.ok(sqlOut.includes('CREATE TABLE'));
  assert.ok(sqlOut.includes('INSERT INTO'));

  const goOut = generateGoCode(orders, steps);
  assert.ok(goOut.includes('package main'));
  assert.ok(goOut.includes('applyFilter'));
});

test('buildExportBlob chunks large CSV exports to match serializeExport', async () => {
  const rows: DataRow[] = Array.from({ length: 2500 }, (_, i) => ({
    id: i + 1,
    tag: `row_${i}`,
  }));
  const ds: Dataset = {
    id: 'chunk-csv',
    name: 'Chunk CSV',
    description: 'Chunk test',
    sourceFormat: 'csv',
    columns: [
      { name: 'id', type: 'number' },
      { name: 'tag', type: 'string' },
    ],
    rows,
  };

  const blob = buildExportBlob('csv', ds.columns, rows, ds, [], 'text/csv');
  assert.equal(await blob.text(), serializeExport('csv', ds.columns, rows, ds, []));
});

test('serializeExport and buildExportBlob escape U+2028/U+2029 in JSON/NDJSON and output valid Pipeline Spec', async () => {
  const ds: Dataset = {
    id: 'sep-test',
    name: 'Sep Test',
    description: 'Separator escaping test',
    sourceFormat: 'json',
    columns: [{ name: 'note', type: 'string' }],
    rows: [{ note: 'line1\u2028line2\u2029end' }],
  };
  const steps: PipelineStep[] = [
    {
      id: 'lim1',
      type: 'limit',
      label: 'Top 5',
      enabled: true,
      config: { offset: 0, limit: 5 },
    },
  ];

  const jsonText = serializeExport('json', ds.columns, ds.rows, ds, steps);
  assert.ok(!jsonText.includes('\u2028'));
  assert.ok(!jsonText.includes('\u2029'));
  assert.equal(JSON.parse(jsonText)[0].note, 'line1\u2028line2\u2029end');

  const ndjsonText = serializeExport('ndjson', ds.columns, ds.rows, ds, steps);
  assert.ok(!ndjsonText.includes('\u2028'));
  assert.equal(JSON.parse(ndjsonText).note, 'line1\u2028line2\u2029end');

  const specText = serializeExport('spec', ds.columns, ds.rows, ds, steps);
  const parsedSpec = JSON.parse(specText) as PipelineStep[];
  assert.equal(parsedSpec[0].type, 'limit');

  const specBlob = buildExportBlob('spec', ds.columns, ds.rows, ds, steps, 'application/json');
  assert.equal(await specBlob.text(), specText);
});

test('Apache Parquet binary export round-trips cleanly via lazy byte-range slice reader', async () => {
  const orders = BUILTIN_DATASETS[0];
  const cols = orders.columns.slice(0, 6);
  const parquetBlob = buildExportBlob(
    'parquet',
    cols,
    orders.rows,
    orders,
    [],
    'application/vnd.apache.parquet'
  );
  assert.ok(parquetBlob.size > 200);

  const sliceRes = await streamParseParquetBuffer(asyncBufferFromBlob(parquetBlob), {
    name: 'Orders Parquet Slice',
    maxRows: 25,
    totalBytes: parquetBlob.size,
  });
  assert.equal(sliceRes.error, undefined);
  assert.ok(sliceRes.dataset);
  assert.equal(sliceRes.dataset.sourceFormat, 'parquet');
  assert.equal(sliceRes.dataset.truncated, true);
  assert.equal(sliceRes.dataset.rows.length, 25);
  assert.equal(sliceRes.dataset.rows[0].order_id, orders.rows[0].order_id);

  const fullRes = await streamParseParquetBuffer(asyncBufferFromBlob(parquetBlob), {
    name: 'Orders Parquet Full',
    maxRows: 0,
    totalBytes: parquetBlob.size,
  });
  assert.equal(fullRes.error, undefined);
  assert.ok(fullRes.dataset);
  assert.equal(fullRes.dataset.truncated, false);
  assert.equal(fullRes.dataset.rows.length, 120);
  assert.equal(fullRes.dataset.rows[119].customer, orders.rows[119].customer);

  const previewText = serializeExport('parquet', cols, orders.rows.slice(0, 5), orders, []);
  assert.ok(previewText.includes('Apache Parquet Binary Output'));
  assert.ok(previewText.includes('order_id'));
});
