import { Plus, Trash2 } from 'lucide-react';
import { nextId } from '../../../engine/execution';
import type { FilterOperator, PipelineStep } from '../../../types/pipeline';

const OPERATORS: { value: FilterOperator; label: string }[] = [
  { value: 'contains', label: 'contains' },
  { value: 'not_contains', label: 'does not contain' },
  { value: 'equals', label: 'equals' },
  { value: 'not_equals', label: 'not equals' },
  { value: 'gt', label: '>' },
  { value: 'gte', label: '>=' },
  { value: 'lt', label: '<' },
  { value: 'lte', label: '<=' },
  { value: 'regex', label: 'matches regex' },
  { value: 'is_empty', label: 'is empty' },
  { value: 'not_empty', label: 'is not empty' },
];

interface FilterStepEditorProps {
  step: Extract<PipelineStep, { type: 'filter' }>;
  colNames: string[];
  onUpdate: (updated: PipelineStep) => void;
}

export function FilterStepEditor({ step, colNames, onUpdate }: FilterStepEditorProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <span className="text-xs text-slate-600">Match</span>
        <div className="inline-flex p-0.5 bg-slate-200/70 rounded-md">
          {(['AND', 'OR'] as const).map((comb) => (
            <button
              key={comb}
              type="button"
              onClick={() =>
                onUpdate({
                  ...step,
                  config: { ...step.config, combinator: comb },
                })
              }
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                step.config.combinator === comb
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {comb === 'AND' ? 'All rules (AND)' : 'Any rule (OR)'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            onUpdate({
              ...step,
              config: {
                ...step.config,
                rules: [
                  ...step.config.rules,
                  {
                    id: nextId('rule'),
                    column: colNames[0] ?? '',
                    operator: 'contains',
                    value: '',
                  },
                ],
              },
            })
          }
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-cyan-700 hover:bg-cyan-50 rounded-md cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Rule</span>
        </button>
      </div>

      <div className="space-y-1.5">
        {step.config.rules.map((rule, rIdx) => {
          const needsValue = rule.operator !== 'is_empty' && rule.operator !== 'not_empty';
          return (
            <div key={rule.id} className="flex flex-wrap items-center gap-2">
              <select
                aria-label={`Filter rule ${rIdx + 1} column`}
                value={rule.column}
                onChange={(e) => {
                  const next = [...step.config.rules];
                  next[rIdx] = { ...rule, column: e.target.value };
                  onUpdate({ ...step, config: { ...step.config, rules: next } });
                }}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 font-mono"
              >
                {colNames.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                aria-label={`Filter rule ${rIdx + 1} operator`}
                value={rule.operator}
                onChange={(e) => {
                  const next = [...step.config.rules];
                  next[rIdx] = { ...rule, operator: e.target.value as FilterOperator };
                  onUpdate({ ...step, config: { ...step.config, rules: next } });
                }}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900"
              >
                {OPERATORS.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </select>

              {needsValue && (
                <input
                  aria-label={`Filter rule ${rIdx + 1} value`}
                  type="text"
                  value={rule.value}
                  placeholder="Value..."
                  onChange={(e) => {
                    const next = [...step.config.rules];
                    next[rIdx] = { ...rule, value: e.target.value };
                    onUpdate({ ...step, config: { ...step.config, rules: next } });
                  }}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 font-mono min-w-[180px]"
                />
              )}

              <button
                type="button"
                aria-label={`Remove filter rule ${rIdx + 1}`}
                onClick={() => {
                  const next = step.config.rules.filter((_, i) => i !== rIdx);
                  onUpdate({ ...step, config: { ...step.config, rules: next } });
                }}
                className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
