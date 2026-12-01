import type {
  CellValue,
  ColumnSchema,
  DataRow,
  FilterRule,
  PipelineStep,
} from '../../types/pipeline';
import {
  takeRowIndices,
  toColumnarTable,
  vectorAggregate,
  vectorFilterIndices,
} from '../columnar';
import { inferColumnType, inferSchema } from '../io';
import { evaluateAst } from './expression';
import { parseExpression } from './exprAst';

const CELL_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const COLUMNAR_VECTOR_THRESHOLD = 2000;

export function compareCells(a: CellValue, b: CellValue): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return a === b ? 0 : a ? 1 : -1;
  return CELL_COLLATOR.compare(String(a), String(b));
}

function matchesRule(row: DataRow, rule: FilterRule, compiledRegex?: RegExp): boolean {
  const val = row[rule.column] ?? null;
  const target = rule.value;

  switch (rule.operator) {
    case 'is_empty':
      return val === null || val === '';
    case 'not_empty':
      return val !== null && val !== '';
    case 'equals': {
      if (val === null) return target.trim().toLowerCase() === 'null' || target === '';
      if (typeof val === 'number') {
        const num = Number(target);
        if (target.trim() !== '' && Number.isFinite(num)) return val === num;
      }
      return String(val).toLowerCase() === target.toLowerCase();
    }
    case 'not_equals': {
      if (val === null) return target.trim().toLowerCase() !== 'null' && target !== '';
      if (typeof val === 'number') {
        const num = Number(target);
        if (target.trim() !== '' && Number.isFinite(num)) return val !== num;
      }
      return String(val).toLowerCase() !== target.toLowerCase();
    }
    case 'contains':
      return val !== null && String(val).toLowerCase().includes(target.toLowerCase());
    case 'not_contains':
      return val === null || !String(val).toLowerCase().includes(target.toLowerCase());
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      if (val === null) return false;
      if (typeof val === 'number') {
        const num = Number(target);
        if (!Number.isFinite(num)) return false;
        if (rule.operator === 'gt') return val > num;
        if (rule.operator === 'gte') return val >= num;
        if (rule.operator === 'lt') return val < num;
        return val <= num;
      }
      const s = String(val);
      if (rule.operator === 'gt') return s > target;
      if (rule.operator === 'gte') return s >= target;
      if (rule.operator === 'lt') return s < target;
      return s <= target;
    }
    case 'regex':
      return !compiledRegex || (val !== null && compiledRegex.test(String(val)));
    default:
      return true;
  }
}

export function applyFilterStep(
  rows: DataRow[],
  cols: ColumnSchema[],
  step: Extract<PipelineStep, { type: 'filter' }>
): DataRow[] {
  const activeRules = step.config.rules.filter((r) => r.column);
  if (activeRules.length === 0) return rows;

  if (rows.length >= COLUMNAR_VECTOR_THRESHOLD) {
    const referencedCols = cols.filter((c) => activeRules.some((r) => r.column === c.name));
    const table = toColumnarTable(referencedCols, rows);
    return takeRowIndices(rows, vectorFilterIndices(table, step));
  }

  const regexMap = new Map<string, RegExp>();
  for (const rule of activeRules) {
    if (rule.operator === 'regex' && rule.value) {
      try {
        regexMap.set(rule.id, new RegExp(rule.value, 'i'));
      } catch (err) {
        throw new Error(
          `Invalid regex "${rule.value}": ${err instanceof Error ? err.message : 'syntax error'}`
        );
      }
    }
  }

  return rows.filter((row) =>
    step.config.combinator === 'OR'
      ? activeRules.some((rule) => matchesRule(row, rule, regexMap.get(rule.id)))
      : activeRules.every((rule) => matchesRule(row, rule, regexMap.get(rule.id)))
  );
}

export function applySelectStep(
  rows: DataRow[],
  cols: ColumnSchema[],
  step: Extract<PipelineStep, { type: 'select' }>
): { rows: DataRow[]; cols: ColumnSchema[] } {
  const included = step.config.columns.filter((c) => c.included);
  if (included.length === 0) return { rows, cols };

  const colTypeMap = new Map(cols.map((c) => [c.name, c.type]));
  const nextRows = rows.map((row) => {
    const next: DataRow = {};
    for (const item of included) {
      const targetName = item.alias.trim() || item.source;
      next[targetName] = row[item.source] ?? null;
    }
    return next;
  });
  const nextCols = included.map((item) => ({
    name: item.alias.trim() || item.source,
    type: colTypeMap.get(item.source) ?? 'string',
  }));
  return { rows: nextRows, cols: nextCols };
}

export function applyComputeStep(
  rows: DataRow[],
  cols: ColumnSchema[],
  step: Extract<PipelineStep, { type: 'compute' }>
): { rows: DataRow[]; cols: ColumnSchema[] } {
  const outCol = step.config.outputColumn.trim();
  const expr = step.config.expression.trim();
  if (!outCol || !expr) return { rows, cols };

  const ast = parseExpression(expr);
  const nextRows = rows.map((row) => ({ ...row, [outCol]: evaluateAst(ast, row) }));
  const inferredType = inferColumnType(nextRows.slice(0, 200).map((r) => r[outCol] ?? null));
  const existingIdx = cols.findIndex((c) => c.name === outCol);
  const nextCols =
    existingIdx >= 0
      ? cols.map((c, idx) => (idx === existingIdx ? { name: outCol, type: inferredType } : c))
      : [...cols, { name: outCol, type: inferredType }];

  return { rows: nextRows, cols: nextCols };
}

export function applyAggregateStep(
  rows: DataRow[],
  cols: ColumnSchema[],
  step: Extract<PipelineStep, { type: 'aggregate' }>
): { rows: DataRow[]; cols: ColumnSchema[] } {
  const groupCols = step.config.groupBy.filter((g) => cols.some((c) => c.name === g));
  const metrics = step.config.metrics.filter((m) => m.alias.trim() !== '');
  if (metrics.length === 0 && groupCols.length === 0) return { rows, cols };

  const nextColNames = [...groupCols, ...metrics.map((m) => m.alias.trim())];

  if (rows.length >= COLUMNAR_VECTOR_THRESHOLD) {
    const neededNames = new Set([...groupCols, ...metrics.map((m) => m.column)]);
    const neededCols = cols.filter((c) => neededNames.has(c.name));
    const resultRows = vectorAggregate(toColumnarTable(neededCols, rows), groupCols, step);
    return { rows: resultRows, cols: inferSchema(nextColNames, resultRows) };
  }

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

  for (const row of rows) {
    const keyValues = groupCols.map((col) => row[col] ?? null);
    const keyStr =
      groupCols.length === 0
        ? ''
        : groupCols.length === 1
          ? `${typeof keyValues[0]}:${String(keyValues[0])}`
          : JSON.stringify(keyValues);

    let bucket = groups.get(keyStr);
    if (!bucket) {
      bucket = createBucket(keyValues);
      groups.set(keyStr, bucket);
    }
    bucket.rowCount++;

    for (let mIdx = 0; mIdx < metrics.length; mIdx++) {
      const m = metrics[mIdx];
      if (m.op === 'count') continue;
      const acc = bucket.metricAccs[mIdx];
      const rawVal = row[m.column];
      if (m.op === 'count_distinct') {
        if (rawVal !== null && rawVal !== undefined && rawVal !== '') acc.distinct?.add(rawVal);
      } else if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
        acc.numCount++;
        acc.sum += rawVal;
        if (rawVal < acc.min) acc.min = rawVal;
        if (rawVal > acc.max) acc.max = rawVal;
      }
    }
  }

  if (groups.size === 0 && groupCols.length === 0) {
    groups.set('', createBucket([]));
  }

  const resultRows: DataRow[] = [];
  for (const bucket of groups.values()) {
    const out: DataRow = {};
    groupCols.forEach((col, idx) => {
      out[col] = bucket.keyValues[idx];
    });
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

  return { rows: resultRows, cols: inferSchema(nextColNames, resultRows) };
}

export function applySortStep(
  rows: DataRow[],
  step: Extract<PipelineStep, { type: 'sort' }>
): DataRow[] {
  const activeRules = step.config.rules.filter((r) => r.column);
  if (activeRules.length === 0) return rows;
  return [...rows].sort((a, b) => {
    for (const rule of activeRules) {
      const cmp = compareCells(a[rule.column] ?? null, b[rule.column] ?? null);
      if (cmp !== 0) return rule.direction === 'desc' ? -cmp : cmp;
    }
    return 0;
  });
}

export function applyDedupeStep(
  rows: DataRow[],
  cols: ColumnSchema[],
  step: Extract<PipelineStep, { type: 'dedupe' }>
): DataRow[] {
  const keys = step.config.columns.length > 0 ? step.config.columns : cols.map((c) => c.name);
  const seen = new Set<string>();
  return rows.filter((row) => {
    const sig = JSON.stringify(keys.map((k) => row[k] ?? null));
    if (seen.has(sig)) return false;
    seen.add(sig);
    return true;
  });
}

export function applyLimitStep(
  rows: DataRow[],
  step: Extract<PipelineStep, { type: 'limit' }>
): DataRow[] {
  const offset = Math.max(0, Math.trunc(step.config.offset || 0));
  const limit = Math.max(1, Math.trunc(step.config.limit || 1));
  return rows.slice(offset, offset + limit);
}
