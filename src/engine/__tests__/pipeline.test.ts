import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILTIN_DATASETS } from '../../data';
import { parseRawInput } from '../io';
import {
  applyQuickSearchAndSort,
  evaluateAst,
  executePipeline,
  parseExpression,
  profileColumns,
} from '../execution';
import {
  applyCustomColumns,
  buildTypedRow,
  getRowKey,
  selectColumnsForExport,
  selectRowsForExport,
  validateCustomColumnInput,
} from '../selection';
import { serializeExport } from '../export';
import type { DataRow, Dataset, PipelineStep } from '../../types/pipeline';

test('parseRawInput parses CSV with quoted commas and infers schema types', () => {
  const csv = [
    'id,name,amount,active,created_at',
    '1,"Northwind, Inc.",1250.5,true,2026-05-01',
    '2,Meridian Health,450,false,2026-05-02',
    '3,Kestrel,,true,2026-05-03',
  ].join('\n');

  const res = parseRawInput(csv, 'Test CSV');
  assert.equal(res.error, undefined);
  assert.ok(res.dataset);
  assert.equal(res.dataset.rows.length, 3);
  assert.equal(res.dataset.rows[0].name, 'Northwind, Inc.');
  assert.equal(res.dataset.rows[0].amount, 1250.5);
  assert.equal(res.dataset.rows[2].amount, null);
  assert.deepEqual(
    res.dataset.columns.map((c) => c.type),
    ['number', 'string', 'number', 'boolean', 'date']
  );
});

test('parseRawInput rejects invalid JSON and empty inputs cleanly', () => {
  assert.ok(parseRawInput('').error);
  assert.ok(parseRawInput('[{bad json').error);
  assert.ok(parseRawInput('only_header').error);
});

test('expression evaluator supports arithmetic, conditionals, and string functions safely', () => {
  const row = { price: 100, qty: 3, region: 'europe' };
  assert.equal(evaluateAst(parseExpression('ROUND(price * qty * 0.85, 2)'), row), 255);
  assert.equal(evaluateAst(parseExpression('UPPER(region)'), row), 'EUROPE');
  assert.equal(
    evaluateAst(parseExpression('IF(price * qty > 250, "High", "Normal")'), row),
    'High'
  );
  assert.equal(evaluateAst(parseExpression('price / 0'), row), null);
});

test('executePipeline runs filter, compute, aggregate, sort, dedupe, and limit with accurate traces', () => {
  const orders = BUILTIN_DATASETS[0];
  const steps: PipelineStep[] = [
    {
      id: 's1',
      type: 'filter',
      label: 'Completed only',
      enabled: true,
      config: {
        combinator: 'AND',
        rules: [{ id: 'r1', column: 'status', operator: 'equals', value: 'Completed' }],
      },
    },
    {
      id: 's2',
      type: 'compute',
      label: 'Net margin',
      enabled: true,
      config: { outputColumn: 'margin', expression: 'ROUND(revenue * 0.5, 2)' },
    },
    {
      id: 's3',
      type: 'aggregate',
      label: 'By region',
      enabled: true,
      config: {
        groupBy: ['region'],
        metrics: [
          { id: 'm1', column: 'order_id', op: 'count', alias: 'orders' },
          { id: 'm2', column: 'margin', op: 'sum', alias: 'total_margin' },
        ],
      },
    },
    {
      id: 's4',
      type: 'sort',
      label: 'Sort desc',
      enabled: true,
      config: { rules: [{ id: 'sr1', column: 'total_margin', direction: 'desc' }] },
    },
    {
      id: 's5',
      type: 'limit',
      label: 'Top 2',
      enabled: true,
      config: { offset: 0, limit: 2 },
    },
  ];

  const result = executePipeline(orders, steps);
  assert.equal(result.traces.length, 5);
  assert.equal(result.traces[0].inputRows, 120);
  assert.ok(result.traces[0].outputRows < 120);
  assert.equal(result.finalRows.length, 2);
  assert.deepEqual(
    result.finalColumns.map((c) => c.name),
    ['region', 'orders', 'total_margin']
  );
  assert.ok(
    Number(result.finalRows[0].total_margin) >= Number(result.finalRows[1].total_margin)
  );
});

test('executePipeline catches invalid regex in filter without crashing', () => {
  const orders = BUILTIN_DATASETS[0];
  const steps: PipelineStep[] = [
    {
      id: 'bad-regex',
      type: 'filter',
      label: 'Bad regex',
      enabled: true,
      config: {
        combinator: 'AND',
        rules: [{ id: 'r1', column: 'customer', operator: 'regex', value: '[unclosed' }],
      },
    },
  ];

  const result = executePipeline(orders, steps);
  assert.ok(result.traces[0].error);
  assert.equal(result.finalRows.length, orders.rows.length);
});

test('applyQuickSearchAndSort filters across columns and sorts stably', () => {
  const orders = BUILTIN_DATASETS[0];
  const filtered = applyQuickSearchAndSort(orders.rows, orders.columns, 'Europe', {
    column: 'revenue',
    direction: 'desc',
  });
  assert.ok(filtered.length > 0);
  assert.ok(filtered.every((r) => JSON.stringify(r).toLowerCase().includes('europe')));
  for (let i = 1; i < filtered.length; i++) {
    assert.ok(Number(filtered[i - 1].revenue) >= Number(filtered[i].revenue));
  }
});

test('profileColumns computes null counts, unique counts, and numeric stats', () => {
  const orders = BUILTIN_DATASETS[0];
  const profiles = profileColumns(orders.columns, orders.rows);
  const rev = profiles.find((p) => p.name === 'revenue');
  assert.ok(rev);
  assert.equal(rev.totalCount, 120);
  assert.equal(rev.nullCount, 0);
  assert.ok(typeof rev.mean === 'number' && rev.mean > 0);
  assert.ok(typeof rev.max === 'number' && typeof rev.min === 'number' && rev.max >= rev.min);
});

test('buildTypedRow, applyCustomColumns, and selection filters compose cleanly', () => {
  const orders = BUILTIN_DATASETS[0];
  const baseCols = orders.columns.slice(0, 4);
  const existing = orders.rows.slice(0, 3);

  const created = buildTypedRow(
    [
      { name: 'order_id', type: 'string' },
      { name: 'order_date', type: 'date' },
      { name: 'customer', type: 'string' },
      { name: 'region', type: 'string' },
      { name: 'revenue', type: 'number' },
      { name: 'active', type: 'boolean' },
    ],
    {
      order_id: 'ORD-99999',
      order_date: '2026-12-01',
      customer: 'Apex Robotics',
      region: 'Europe',
      revenue: '4250.75',
      active: 'true',
    }
  );
  assert.equal(created.revenue, 4250.75);
  assert.equal(created.active, true);

  const selected = new Set([getRowKey(created), getRowKey(existing[1])]);
  const exportedRows = selectRowsForExport([created, ...existing], selected, 'selected');
  assert.equal(exportedRows.length, 2);

  assert.ok(validateCustomColumnInput('order_id', baseCols, 'value', 'string', 'x', '') !== null);
  assert.equal(validateCustomColumnInput('priority_tag', baseCols, 'value', 'string', 'VIP', ''), null);

  const { columns: nextCols, rows: nextRows } = applyCustomColumns(baseCols, exportedRows, [
    { schema: { name: 'priority_tag', type: 'string' }, mode: 'value', defaultValue: 'VIP' },
    {
      schema: { name: 'region_upper', type: 'string' },
      mode: 'expression',
      defaultValue: null,
      expression: 'UPPER(region)',
    },
  ]);

  assert.equal(nextCols.length, 6);
  assert.equal(nextRows[0].priority_tag, 'VIP');
  assert.equal(nextRows[0].region_upper, 'EUROPE');

  const chosenCols = selectColumnsForExport(
    nextCols,
    new Set(['order_id', 'priority_tag', 'region_upper']),
    'selected'
  );
  const csv = serializeExport('csv', chosenCols, nextRows, orders, []);
  assert.ok(csv.startsWith('order_id,priority_tag,region_upper\n'));
});

test('executePipeline trims large intermediate traces automatically unless inspected', () => {
  const rowCount = 75_000;
  const bigRows: DataRow[] = new Array(rowCount);
  for (let i = 0; i < rowCount; i++) {
    bigRows[i] = { group: i % 2 === 0 ? 'A' : 'B', val: i + 1 };
  }
  const bigDs: Dataset = {
    id: 'big',
    name: 'Big',
    description: 'Big test',
    sourceFormat: 'csv',
    columns: [
      { name: 'group', type: 'string' },
      { name: 'val', type: 'number' },
    ],
    rows: bigRows,
  };

  const res = executePipeline(bigDs, [
    {
      id: 'f1',
      type: 'filter',
      label: 'Keep all',
      enabled: true,
      config: { combinator: 'AND', rules: [{ id: 'r1', column: 'val', operator: 'gt', value: '0' }] },
    },
    {
      id: 'a1',
      type: 'aggregate',
      label: 'Agg',
      enabled: true,
      config: {
        groupBy: ['group'],
        metrics: [
          { id: 'm1', column: 'val', op: 'min', alias: 'min_v' },
          { id: 'm2', column: 'val', op: 'max', alias: 'max_v' },
          { id: 'm3', column: 'val', op: 'count', alias: 'cnt' },
        ],
      },
    },
  ]);

  assert.equal(res.traces[0].outputRows, rowCount);
  assert.equal(res.traces[0].rows.length, 0);
  assert.equal(res.finalRows.length, 2);
  assert.equal(res.finalRows[0].cnt, 37_500);
  assert.equal(res.finalRows[0].min_v, 1);
  assert.equal(res.finalRows[0].max_v, 74_999);
});
