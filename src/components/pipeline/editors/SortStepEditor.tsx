import { Plus, Trash2 } from 'lucide-react';
import { nextId } from '../../../engine/execution';
import type { PipelineStep } from '../../../types/pipeline';

interface SortStepEditorProps {
  step: Extract<PipelineStep, { type: 'sort' }>;
  colNames: string[];
  onUpdate: (updated: PipelineStep) => void;
}

export function SortStepEditor({ step, colNames, onUpdate }: SortStepEditorProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-3 mb-1">
        <span className="text-xs text-slate-600">Sort priority order:</span>
        <button
          type="button"
          onClick={() =>
            onUpdate({
              ...step,
              config: {
                rules: [
                  ...step.config.rules,
                  { id: nextId('sort'), column: colNames[0] ?? '', direction: 'asc' },
                ],
              },
            })
          }
          className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:underline cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Sort Key</span>
        </button>
      </div>
      {step.config.rules.map((rule, rIdx) => (
        <div key={rule.id} className="flex items-center gap-2">
          <select
            aria-label={`Sort key ${rIdx + 1} column`}
            value={rule.column}
            onChange={(e) => {
              const next = [...step.config.rules];
              next[rIdx] = { ...rule, column: e.target.value };
              onUpdate({ ...step, config: { rules: next } });
            }}
            className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
          >
            {colNames.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            aria-label={`Sort key ${rIdx + 1} direction`}
            value={rule.direction}
            onChange={(e) => {
              const next = [...step.config.rules];
              next[rIdx] = { ...rule, direction: e.target.value as 'asc' | 'desc' };
              onUpdate({ ...step, config: { rules: next } });
            }}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="asc">Ascending (A→Z / 0→9)</option>
            <option value="desc">Descending (Z→A / 9→0)</option>
          </select>
          {step.config.rules.length > 1 && (
            <button
              type="button"
              aria-label={`Remove sort key ${rIdx + 1}`}
              onClick={() => {
                const next = step.config.rules.filter((_, i) => i !== rIdx);
                onUpdate({ ...step, config: { rules: next } });
              }}
              className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
