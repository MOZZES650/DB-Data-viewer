import { Plus, Trash2 } from 'lucide-react';
import { nextId } from '../../../engine/execution';
import type { AggOp, PipelineStep } from '../../../types/pipeline';

const AGG_OPS: { value: AggOp; label: string }[] = [
  { value: 'count', label: 'COUNT' },
  { value: 'sum', label: 'SUM' },
  { value: 'avg', label: 'AVG' },
  { value: 'min', label: 'MIN' },
  { value: 'max', label: 'MAX' },
  { value: 'count_distinct', label: 'COUNT DISTINCT' },
];

interface AggregateStepEditorProps {
  step: Extract<PipelineStep, { type: 'aggregate' }>;
  colNames: string[];
  onUpdate: (updated: PipelineStep) => void;
}

export function AggregateStepEditor({ step, colNames, onUpdate }: AggregateStepEditorProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div>
        <div className="text-xs font-medium text-slate-600 mb-1.5">Group By Columns</div>
        <div className="flex flex-wrap gap-1.5">
          {colNames.map((col) => {
            const checked = step.config.groupBy.includes(col);
            return (
              <button
                key={col}
                type="button"
                onClick={() => {
                  const next = checked
                    ? step.config.groupBy.filter((g) => g !== col)
                    : [...step.config.groupBy, col];
                  onUpdate({ ...step, config: { ...step.config, groupBy: next } });
                }}
                className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-colors cursor-pointer ${
                  checked
                    ? 'bg-cyan-700 text-white border-cyan-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                }`}
              >
                {col}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-medium text-slate-600">Aggregations</span>
          <button
            type="button"
            onClick={() =>
              onUpdate({
                ...step,
                config: {
                  ...step.config,
                  metrics: [
                    ...step.config.metrics,
                    {
                      id: nextId('agg'),
                      column: colNames[0] ?? '',
                      op: 'count',
                      alias: `metric_${step.config.metrics.length + 1}`,
                    },
                  ],
                },
              })
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:underline cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Metric</span>
          </button>
        </div>
        <div className="space-y-1.5">
          {step.config.metrics.map((m, mIdx) => (
            <div key={m.id} className="flex flex-wrap items-center gap-2">
              <select
                aria-label={`Metric ${mIdx + 1} operation`}
                value={m.op}
                onChange={(e) => {
                  const next = [...step.config.metrics];
                  next[mIdx] = { ...m, op: e.target.value as AggOp };
                  onUpdate({ ...step, config: { ...step.config, metrics: next } });
                }}
                className="px-2 py-1 text-xs bg-white border border-slate-300 rounded-md font-medium"
              >
                {AGG_OPS.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </select>

              <select
                aria-label={`Metric ${mIdx + 1} column`}
                value={m.column}
                onChange={(e) => {
                  const next = [...step.config.metrics];
                  next[mIdx] = { ...m, column: e.target.value };
                  onUpdate({ ...step, config: { ...step.config, metrics: next } });
                }}
                className="px-2 py-1 text-xs bg-white border border-slate-300 rounded-md font-mono"
              >
                {colNames.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <span className="text-xs text-slate-500">as</span>

              <input
                aria-label={`Metric ${mIdx + 1} output alias`}
                type="text"
                value={m.alias}
                onChange={(e) => {
                  const next = [...step.config.metrics];
                  next[mIdx] = { ...m, alias: e.target.value };
                  onUpdate({ ...step, config: { ...step.config, metrics: next } });
                }}
                className="px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded-md w-36"
              />

              <button
                type="button"
                aria-label={`Remove metric ${mIdx + 1}`}
                onClick={() => {
                  const next = step.config.metrics.filter((_, i) => i !== mIdx);
                  onUpdate({ ...step, config: { ...step.config, metrics: next } });
                }}
                className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
