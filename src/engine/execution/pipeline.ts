import type {
  ColumnSchema,
  DataRow,
  Dataset,
  PipelineExecutionResult,
  PipelineStep,
  StepTrace,
} from '../../types/pipeline';
import {
  applyAggregateStep,
  applyComputeStep,
  applyDedupeStep,
  applyFilterStep,
  applyLimitStep,
  applySelectStep,
  applySortStep,
  compareCells,
} from './transforms';

const TRACE_AUTO_RETENTION_LIMIT = 2000;

export interface ExecutePipelineOptions {
  inspectStepId?: string;
}

export function executePipeline(
  dataset: Dataset,
  steps: PipelineStep[],
  options?: ExecutePipelineOptions
): PipelineExecutionResult {
  const startTotal = performance.now();
  const inspectStepId = options?.inspectStepId;
  let currentCols: ColumnSchema[] = dataset.columns.map((c) => ({ ...c }));
  let currentRows: DataRow[] = dataset.rows;
  const traces: StepTrace[] = [];

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const stepStart = performance.now();
    const inputCount = currentRows.length;

    if (!step.enabled) {
      const retainRows =
        inspectStepId === step.id ||
        (!inspectStepId && currentRows.length <= TRACE_AUTO_RETENTION_LIMIT);
      traces.push({
        stepId: step.id,
        stepIndex: i,
        inputRows: inputCount,
        outputRows: currentRows.length,
        columns: currentCols.map((c) => ({ ...c })),
        rows: retainRows ? currentRows : [],
        durationMs: 0,
      });
      continue;
    }

    let stepError: string | undefined;

    try {
      switch (step.type) {
        case 'filter':
          currentRows = applyFilterStep(currentRows, currentCols, step);
          break;
        case 'select': {
          const res = applySelectStep(currentRows, currentCols, step);
          currentRows = res.rows;
          currentCols = res.cols;
          break;
        }
        case 'compute': {
          const res = applyComputeStep(currentRows, currentCols, step);
          currentRows = res.rows;
          currentCols = res.cols;
          break;
        }
        case 'aggregate': {
          const res = applyAggregateStep(currentRows, currentCols, step);
          currentRows = res.rows;
          currentCols = res.cols;
          break;
        }
        case 'sort':
          currentRows = applySortStep(currentRows, step);
          break;
        case 'dedupe':
          currentRows = applyDedupeStep(currentRows, currentCols, step);
          break;
        case 'limit':
          currentRows = applyLimitStep(currentRows, step);
          break;
      }
    } catch (err) {
      stepError = err instanceof Error ? err.message : 'Step execution failed';
    }

    const durationMs = Math.round((performance.now() - stepStart) * 100) / 100;
    const retainRows =
      inspectStepId === step.id ||
      (!inspectStepId && currentRows.length <= TRACE_AUTO_RETENTION_LIMIT);
    traces.push({
      stepId: step.id,
      stepIndex: i,
      inputRows: inputCount,
      outputRows: currentRows.length,
      columns: currentCols.map((c) => ({ ...c })),
      rows: retainRows ? currentRows : [],
      durationMs,
      error: stepError,
    });
  }

  return {
    traces,
    finalColumns: currentCols,
    finalRows: currentRows,
    totalDurationMs: Math.round((performance.now() - startTotal) * 100) / 100,
  };
}

export function applyQuickSearchAndSort(
  rows: DataRow[],
  columns: ColumnSchema[],
  searchQuery: string,
  quickSort: { column: string; direction: 'asc' | 'desc' } | null
): DataRow[] {
  let result = rows;
  const q = searchQuery.trim().toLowerCase();
  if (q) {
    const colNames = columns.map((c) => c.name);
    result = result.filter((row) =>
      colNames.some((col) => {
        const v = row[col];
        return v !== null && v !== undefined && String(v).toLowerCase().includes(q);
      })
    );
  }
  if (quickSort) {
    result = [...result].sort((a, b) => {
      const cmp = compareCells(a[quickSort.column] ?? null, b[quickSort.column] ?? null);
      return quickSort.direction === 'desc' ? -cmp : cmp;
    });
  }
  return result;
}
