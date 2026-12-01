import type { CellValue, DataRow, PipelineStep } from '../../types/pipeline';
import type { ColumnarTable, ColumnVector } from './types';

interface MetricAcc {
  numCount: number;
  sum: number;
  min: number;
  max: number;
  distinct: Set<CellValue> | null;
}

interface GroupBucket {
  keyValues: CellValue[];
  rowCount: number;
  metricAccs: MetricAcc[];
}

function readVecCell(vec: ColumnVector | undefined, rowIdx: number): CellValue {
  if (!vec) return null;
  if (vec.kind === 'number') return vec.nulls[rowIdx] === 1 ? null : vec.values[rowIdx];
  if (vec.kind === 'boolean') return vec.values[rowIdx] === 2 ? null : vec.values[rowIdx] === 1;
  const code = vec.codes[rowIdx];
  return code === -1 ? null : vec.dict[code];
}

/**
 * Vectorized aggregation over ColumnarTable without intermediate row object allocations.
 */
export function vectorAggregate(
  table: ColumnarTable,
  groupCols: string[],
  step: Extract<PipelineStep, { type: 'aggregate' }>
): DataRow[] {
  const metrics = step.config.metrics.filter((m) => m.alias.trim() !== '');
  const n = table.rowCount;
  const groupVecs = groupCols.map((g) => table.vectors.get(g));
  const metricVecs = metrics.map((m) => table.vectors.get(m.column));
  const groups = new Map<string, GroupBucket>();

  const createBucket = (keyValues: CellValue[]): GroupBucket => ({
    keyValues,
    rowCount: 0,
    metricAccs: metrics.map((m) => ({
      numCount: 0,
      sum: 0,
      min: Number.POSITIVE_INFINITY,
      max: Number.NEGATIVE_INFINITY,
      distinct: m.op === 'count_distinct' ? new Set<CellValue>() : null,
    })),
  });

  const singleGroupVec = groupCols.length === 1 ? groupVecs[0] : undefined;

  for (let i = 0; i < n; i++) {
    let bucket: GroupBucket | undefined;

    if (groupCols.length === 0) {
      bucket = groups.get('');
      if (!bucket) {
        bucket = createBucket([]);
        groups.set('', bucket);
      }
    } else if (singleGroupVec) {
      if (singleGroupVec.kind === 'string') {
        const code = singleGroupVec.codes[i];
        const keyStr = code === -1 ? '__null__' : String(code);
        bucket = groups.get(keyStr);
        if (!bucket) {
          bucket = createBucket([code === -1 ? null : singleGroupVec.dict[code]]);
          groups.set(keyStr, bucket);
        }
      } else if (singleGroupVec.kind === 'number') {
        const isNull = singleGroupVec.nulls[i] === 1;
        const val = singleGroupVec.values[i];
        const keyStr = isNull ? '__null__' : String(val);
        bucket = groups.get(keyStr);
        if (!bucket) {
          bucket = createBucket([isNull ? null : val]);
          groups.set(keyStr, bucket);
        }
      } else {
        const b = singleGroupVec.values[i];
        const keyStr = String(b);
        bucket = groups.get(keyStr);
        if (!bucket) {
          bucket = createBucket([b === 2 ? null : b === 1]);
          groups.set(keyStr, bucket);
        }
      }
    } else {
      const keyValues = new Array<CellValue>(groupVecs.length);
      let sig = '';
      for (let g = 0; g < groupVecs.length; g++) {
        const kv = readVecCell(groupVecs[g], i);
        keyValues[g] = kv;
        sig += (g > 0 ? '\x1f' : '') + (kv === null ? '\x00' : `${typeof kv}:${String(kv)}`);
      }
      bucket = groups.get(sig);
      if (!bucket) {
        bucket = createBucket(keyValues);
        groups.set(sig, bucket);
      }
    }

    bucket.rowCount++;

    for (let mIdx = 0; mIdx < metrics.length; mIdx++) {
      const m = metrics[mIdx];
      if (m.op === 'count') continue;
      const vec = metricVecs[mIdx];
      if (!vec) continue;
      const acc = bucket.metricAccs[mIdx];

      if (m.op === 'count_distinct') {
        const raw = readVecCell(vec, i);
        if (raw !== null && raw !== undefined && raw !== '') {
          acc.distinct?.add(raw);
        }
      } else if (vec.kind === 'number' && vec.nulls[i] === 0) {
        const val = vec.values[i];
        acc.numCount++;
        acc.sum += val;
        if (val < acc.min) acc.min = val;
        if (val > acc.max) acc.max = val;
      }
    }
  }

  if (groups.size === 0 && groupCols.length === 0) {
    groups.set('', createBucket([]));
  }

  const resultRows: DataRow[] = [];
  for (const bucket of groups.values()) {
    const out: DataRow = {};
    for (let g = 0; g < groupCols.length; g++) {
      out[groupCols[g]] = bucket.keyValues[g];
    }
    for (let mIdx = 0; mIdx < metrics.length; mIdx++) {
      const m = metrics[mIdx];
      const alias = m.alias.trim();
      const acc = bucket.metricAccs[mIdx];
      if (m.op === 'count') out[alias] = bucket.rowCount;
      else if (m.op === 'count_distinct') out[alias] = acc.distinct ? acc.distinct.size : 0;
      else if (acc.numCount === 0) out[alias] = null;
      else if (m.op === 'sum') out[alias] = Math.round(acc.sum * 10000) / 10000;
      else if (m.op === 'avg') out[alias] = Math.round((acc.sum / acc.numCount) * 100) / 100;
      else if (m.op === 'min') out[alias] = acc.min;
      else if (m.op === 'max') out[alias] = acc.max;
    }
    resultRows.push(out);
  }

  return resultRows;
}
