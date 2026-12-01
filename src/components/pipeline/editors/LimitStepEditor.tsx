import type { PipelineStep } from '../../../types/pipeline';

interface LimitStepEditorProps {
  step: Extract<PipelineStep, { type: 'limit' }>;
  onUpdate: (updated: PipelineStep) => void;
}

export function LimitStepEditor({ step, onUpdate }: LimitStepEditorProps) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div>
        <label
          htmlFor={`limit-offset-${step.id}`}
          className="block text-xs font-medium text-slate-600 mb-1"
        >
          Skip Rows (Offset)
        </label>
        <input
          id={`limit-offset-${step.id}`}
          type="number"
          min={0}
          value={step.config.offset}
          onChange={(e) =>
            onUpdate({
              ...step,
              config: { ...step.config, offset: Math.max(0, Number(e.target.value) || 0) },
            })
          }
          className="px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md w-28"
        />
      </div>
      <div>
        <label
          htmlFor={`limit-count-${step.id}`}
          className="block text-xs font-medium text-slate-600 mb-1"
        >
          Max Rows (Limit)
        </label>
        <input
          id={`limit-count-${step.id}`}
          type="number"
          min={1}
          value={step.config.limit}
          onChange={(e) =>
            onUpdate({
              ...step,
              config: { ...step.config, limit: Math.max(1, Number(e.target.value) || 1) },
            })
          }
          className="px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md w-28"
        />
      </div>
    </div>
  );
}
