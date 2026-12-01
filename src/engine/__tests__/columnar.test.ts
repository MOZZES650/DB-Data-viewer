import test from 'node:test';
import assert from 'node:assert/strict';
import {
  takeRowIndices,
  toColumnarTable,
  vectorAggregate,
  vectorFilterIndices,
} from '../columnar';
import { executePipeline } from '../execution';
import type { DataRow, Dataset, PipelineStep } from '../../types/pipeline';

test('ColumnarTable vectorFilterIndices and vectorAggregate handle nulls, regex, dictionary strings, and metrics accurately', () => {
  const rowCount = 4500;
  const rows: DataRow[] = new Array(rowCount);
  for (let i = 0; i < rowCount; i++) {
    rows[i] = {
      region: i % 3 === 0 ? 'Europe' : i % 3 === 1 ? 'North America' : null,
      status: i % 5 === 0 ? 'Cancelled' : 'Completed',
      revenue: i % 10 === 0 ? null : (i % 100) + 10,
      active: i % 2 === 0,
    };
  }
  const ds: Dataset = {
    id: 'col-test',
    name: 'ColTest',
    description: 'Columnar test',
    sourceFormat: 'csv',
    columns: [
      { name: 'region', type: 'string' },
      { name: 'status', type: 'string' },
      { name: 'revenue', type: 'number' },
      { name: 'active', type: 'boolean' },
    ],
    rows,
  };

  const filterStep: Extract<PipelineStep, { type: 'filter' }> = {
    id: 'vf1',
    type: 'filter',
    label: 'Active Completed High Rev',
    enabled: true,
    config: {
      combinator: 'AND',
      rules: [
        { id: 'r1', column: 'status', operator: 'not_equals', value: 'Cancelled' },
        { id: 'r2', column: 'region', operator: 'regex', value: '^eu|north' },
        { id: 'r3', column: 'revenue', operator: 'gte', value: '50' },
      ],
    },
  };

  const aggStep: Extract<PipelineStep, { type: 'aggregate' }> = {
    id: 'va1',
    type: 'aggregate',
    label: 'Rollup',
    enabled: true,
    config: {
      groupBy: ['region'],
      metrics: [
        { id: 'm1', column: 'revenue', op: 'count', alias: 'cnt' },
        { id: 'm2', column: 'revenue', op: 'sum', alias: 'total_rev' },
        { id: 'm3', column: 'revenue', op: 'avg', alias: 'avg_rev' },
      ],
    },
  };

  const table = toColumnarTable(ds.columns, ds.rows);
  const indices = vectorFilterIndices(table, filterStep);
  const directFiltered = takeRowIndices(ds.rows, indices);
  assert.ok(directFiltered.length > 0);
  assert.ok(
    directFiltered.every(
      (r) =>
        r.status !== 'Cancelled' &&
        (r.region === 'Europe' || r.region === 'North America') &&
        typeof r.revenue === 'number' &&
        r.revenue >= 50
    )
  );

  const pipelineRes = executePipeline(ds, [filterStep, aggStep]);
  assert.equal(pipelineRes.finalRows.length, 2);

  const filteredTable = toColumnarTable(ds.columns, directFiltered);
  const directAgg = vectorAggregate(filteredTable, ['region'], aggStep);
  assert.deepEqual(pipelineRes.finalRows, directAgg);
});
