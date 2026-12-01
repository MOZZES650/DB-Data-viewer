import type { PipelineTemplate } from '../types/pipeline';

export const PIPELINE_TEMPLATES: PipelineTemplate[] = [
  {
    id: 'orders-active-sorted',
    name: 'Active High-Value Orders',
    datasetId: 'orders',
    description: 'Exclude cancelled orders, compute net margin, and sort by revenue descending.',
    steps: [
      {
        id: 'tpl-1-filter',
        type: 'filter',
        label: 'Exclude Cancelled',
        enabled: true,
        config: {
          combinator: 'AND',
          rules: [{ id: 'r1', column: 'status', operator: 'not_equals', value: 'Cancelled' }],
        },
      },
      {
        id: 'tpl-1-compute',
        type: 'compute',
        label: 'Net Margin Estimate',
        enabled: true,
        config: {
          outputColumn: 'est_margin',
          expression: 'ROUND(revenue * 0.68, 2)',
        },
      },
      {
        id: 'tpl-1-sort',
        type: 'sort',
        label: 'Highest Revenue First',
        enabled: true,
        config: {
          rules: [{ id: 's1', column: 'revenue', direction: 'desc' }],
        },
      },
    ],
  },
  {
    id: 'orders-regional-rollup',
    name: 'Regional Category Rollup',
    datasetId: 'orders',
    description: 'Filter completed orders, group by region & category, and rank total revenue.',
    steps: [
      {
        id: 'tpl-2-filter',
        type: 'filter',
        label: 'Completed Only',
        enabled: true,
        config: {
          combinator: 'AND',
          rules: [{ id: 'r1', column: 'status', operator: 'equals', value: 'Completed' }],
        },
      },
      {
        id: 'tpl-2-agg',
        type: 'aggregate',
        label: 'Rollup by Region & Category',
        enabled: true,
        config: {
          groupBy: ['region', 'category'],
          metrics: [
            { id: 'm1', column: 'order_id', op: 'count', alias: 'order_count' },
            { id: 'm2', column: 'revenue', op: 'sum', alias: 'total_revenue' },
            { id: 'm3', column: 'revenue', op: 'avg', alias: 'avg_order_value' },
          ],
        },
      },
      {
        id: 'tpl-2-sort',
        type: 'sort',
        label: 'Sort by Total Revenue',
        enabled: true,
        config: {
          rules: [{ id: 's1', column: 'total_revenue', direction: 'desc' }],
        },
      },
    ],
  },
  {
    id: 'telemetry-latency-audit',
    name: 'Slow Endpoint Audit',
    datasetId: 'telemetry',
    description: 'Isolate high-latency or failing traces and aggregate p-metrics by service.',
    steps: [
      {
        id: 'tpl-3-filter',
        type: 'filter',
        label: 'Slow or Failing Requests',
        enabled: true,
        config: {
          combinator: 'OR',
          rules: [
            { id: 'r1', column: 'latency_ms', operator: 'gte', value: '200' },
            { id: 'r2', column: 'status_code', operator: 'gte', value: '500' },
          ],
        },
      },
      {
        id: 'tpl-3-agg',
        type: 'aggregate',
        label: 'Group by Service',
        enabled: true,
        config: {
          groupBy: ['service'],
          metrics: [
            { id: 'm1', column: 'trace_id', op: 'count', alias: 'incident_count' },
            { id: 'm2', column: 'latency_ms', op: 'avg', alias: 'avg_latency_ms' },
            { id: 'm3', column: 'latency_ms', op: 'max', alias: 'max_latency_ms' },
          ],
        },
      },
      {
        id: 'tpl-3-sort',
        type: 'sort',
        label: 'Worst Avg Latency',
        enabled: true,
        config: {
          rules: [{ id: 's1', column: 'avg_latency_ms', direction: 'desc' }],
        },
      },
    ],
  },
  {
    id: 'saas-renewal-priority',
    name: 'High-MRR Churn Watchlist',
    datasetId: 'saas',
    description: 'Filter active accounts with elevated churn risk and compute annual ARR.',
    steps: [
      {
        id: 'tpl-4-filter',
        type: 'filter',
        label: 'Active & Medium/High Risk',
        enabled: true,
        config: {
          combinator: 'AND',
          rules: [
            { id: 'r1', column: 'active', operator: 'equals', value: 'true' },
            { id: 'r2', column: 'churn_risk', operator: 'not_equals', value: 'Low' },
          ],
        },
      },
      {
        id: 'tpl-4-compute',
        type: 'compute',
        label: 'Calculate ARR',
        enabled: true,
        config: {
          outputColumn: 'arr_usd',
          expression: 'mrr_usd * 12',
        },
      },
      {
        id: 'tpl-4-sort',
        type: 'sort',
        label: 'Sort by ARR Descending',
        enabled: true,
        config: {
          rules: [{ id: 's1', column: 'arr_usd', direction: 'desc' }],
        },
      },
    ],
  },
];
