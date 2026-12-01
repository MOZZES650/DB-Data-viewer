import type { ColumnSchema, PipelineStep, StepType } from '../../types/pipeline';

let seq = 1;
export function nextId(prefix = 'id'): string {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

export function createDefaultStep(type: StepType, columns: ColumnSchema[]): PipelineStep {
  const firstCol = columns[0]?.name ?? 'column_1';
  const numCol = columns.find((c) => c.type === 'number')?.name ?? firstCol;
  const strCol = columns.find((c) => c.type === 'string')?.name ?? firstCol;

  switch (type) {
    case 'filter':
      return {
        id: nextId('step'),
        type: 'filter',
        label: 'Filter Rows',
        enabled: true,
        config: {
          combinator: 'AND',
          rules: [{ id: nextId('rule'), column: strCol, operator: 'not_empty', value: '' }],
        },
      };

    case 'select':
      return {
        id: nextId('step'),
        type: 'select',
        label: 'Select & Rename',
        enabled: true,
        config: {
          columns: columns.map((c) => ({ source: c.name, alias: c.name, included: true })),
        },
      };

    case 'compute':
      return {
        id: nextId('step'),
        type: 'compute',
        label: 'Compute Column',
        enabled: true,
        config: {
          outputColumn: 'computed_value',
          expression: numCol !== strCol ? `${numCol} * 1.1` : `UPPER(${strCol})`,
        },
      };

    case 'aggregate':
      return {
        id: nextId('step'),
        type: 'aggregate',
        label: 'Group & Aggregate',
        enabled: true,
        config: {
          groupBy: strCol ? [strCol] : [],
          metrics: [
            { id: nextId('agg'), column: firstCol, op: 'count', alias: 'row_count' },
            ...(numCol
              ? [{ id: nextId('agg'), column: numCol, op: 'sum' as const, alias: `sum_${numCol}` }]
              : []),
          ],
        },
      };

    case 'sort':
      return {
        id: nextId('step'),
        type: 'sort',
        label: 'Sort Rows',
        enabled: true,
        config: {
          rules: [{ id: nextId('sort'), column: numCol || firstCol, direction: 'desc' }],
        },
      };

    case 'dedupe':
      return {
        id: nextId('step'),
        type: 'dedupe',
        label: 'Deduplicate',
        enabled: true,
        config: { columns: [firstCol] },
      };

    case 'limit':
      return {
        id: nextId('step'),
        type: 'limit',
        label: 'Limit Rows',
        enabled: true,
        config: { offset: 0, limit: 25 },
      };
  }
}

export function summarizeStep(step: PipelineStep): string {
  switch (step.type) {
    case 'filter': {
      const count = step.config.rules.length;
      if (count === 0) return 'No rules configured';
      const first = step.config.rules[0];
      const opLabel: Record<string, string> = {
        contains: 'contains',
        not_contains: '!contains',
        equals: '=',
        not_equals: '!=',
        gt: '>',
        gte: '>=',
        lt: '<',
        lte: '<=',
        regex: '~',
        is_empty: 'is empty',
        not_empty: 'not empty',
      };
      const base =
        first.operator === 'is_empty' || first.operator === 'not_empty'
          ? `${first.column} ${opLabel[first.operator]}`
          : `${first.column} ${opLabel[first.operator] ?? first.operator} "${first.value}"`;
      return count > 1 ? `${base} (+${count - 1} ${step.config.combinator})` : base;
    }
    case 'select': {
      const kept = step.config.columns.filter((c) => c.included).length;
      return `${kept} of ${step.config.columns.length} columns`;
    }
    case 'compute':
      return `${step.config.outputColumn || 'col'} = ${step.config.expression || '…'}`;
    case 'aggregate': {
      const grp = step.config.groupBy.length > 0 ? step.config.groupBy.join(', ') : 'All rows';
      return `By ${grp} · ${step.config.metrics.length} metric${step.config.metrics.length === 1 ? '' : 's'}`;
    }
    case 'sort':
      return step.config.rules.map((r) => `${r.column} ${r.direction}`).join(', ') || 'No sort key';
    case 'dedupe':
      return step.config.columns.length > 0
        ? `Unique by ${step.config.columns.join(', ')}`
        : 'Unique across all columns';
    case 'limit':
      return step.config.offset > 0
        ? `Rows ${step.config.offset + 1}–${step.config.offset + step.config.limit}`
        : `First ${step.config.limit} rows`;
  }
}
