export type ColumnType = 'string' | 'number' | 'boolean' | 'date';

export type CellValue = string | number | boolean | null;

export type DataRow = Record<string, CellValue>;

export interface ColumnSchema {
  name: string;
  type: ColumnType;
}

export interface Dataset {
  id: string;
  name: string;
  description: string;
  sourceFormat: 'csv' | 'tsv' | 'json' | 'ndjson' | 'parquet';
  columns: ColumnSchema[];
  rows: DataRow[];
  truncated?: boolean;
  bytesRead?: number;
  totalBytes?: number;
}

export type StepType =
  | 'filter'
  | 'select'
  | 'compute'
  | 'aggregate'
  | 'sort'
  | 'dedupe'
  | 'limit';

export type FilterOperator =
  | 'contains'
  | 'not_contains'
  | 'equals'
  | 'not_equals'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'regex'
  | 'is_empty'
  | 'not_empty';

export interface FilterRule {
  id: string;
  column: string;
  operator: FilterOperator;
  value: string;
}

export interface FilterConfig {
  combinator: 'AND' | 'OR';
  rules: FilterRule[];
}

export interface SelectColumnItem {
  source: string;
  alias: string;
  included: boolean;
}

export interface SelectConfig {
  columns: SelectColumnItem[];
}

export interface ComputeConfig {
  outputColumn: string;
  expression: string;
}

export type AggOp = 'count' | 'sum' | 'avg' | 'min' | 'max' | 'count_distinct';

export interface AggregationMetric {
  id: string;
  column: string;
  op: AggOp;
  alias: string;
}

export interface AggregateConfig {
  groupBy: string[];
  metrics: AggregationMetric[];
}

export interface SortRule {
  id: string;
  column: string;
  direction: 'asc' | 'desc';
}

export interface SortConfig {
  rules: SortRule[];
}

export interface DedupeConfig {
  columns: string[];
}

export interface LimitConfig {
  offset: number;
  limit: number;
}

export type PipelineStep =
  | {
      id: string;
      type: 'filter';
      label: string;
      enabled: boolean;
      config: FilterConfig;
    }
  | {
      id: string;
      type: 'select';
      label: string;
      enabled: boolean;
      config: SelectConfig;
    }
  | {
      id: string;
      type: 'compute';
      label: string;
      enabled: boolean;
      config: ComputeConfig;
    }
  | {
      id: string;
      type: 'aggregate';
      label: string;
      enabled: boolean;
      config: AggregateConfig;
    }
  | {
      id: string;
      type: 'sort';
      label: string;
      enabled: boolean;
      config: SortConfig;
    }
  | {
      id: string;
      type: 'dedupe';
      label: string;
      enabled: boolean;
      config: DedupeConfig;
    }
  | {
      id: string;
      type: 'limit';
      label: string;
      enabled: boolean;
      config: LimitConfig;
    };

export interface StepTrace {
  stepId: string;
  stepIndex: number;
  inputRows: number;
  outputRows: number;
  columns: ColumnSchema[];
  rows: DataRow[];
  durationMs: number;
  error?: string;
}

export interface PipelineExecutionResult {
  traces: StepTrace[];
  finalColumns: ColumnSchema[];
  finalRows: DataRow[];
  totalDurationMs: number;
}

export interface ColumnProfile {
  name: string;
  type: ColumnType;
  totalCount: number;
  nullCount: number;
  uniqueCount: number;
  min?: number | string;
  max?: number | string;
  mean?: number;
  sum?: number;
  topValues: { value: string; count: number; pct: number }[];
}

export type ExportFormat =
  | 'csv'
  | 'tsv'
  | 'json'
  | 'ndjson'
  | 'parquet'
  | 'markdown'
  | 'sql'
  | 'go'
  | 'spec';

export type PreviewTab = 'grid' | 'profile' | 'chart' | 'go';

export interface PipelineTemplate {
  id: string;
  name: string;
  datasetId: string;
  description: string;
  steps: PipelineStep[];
}
