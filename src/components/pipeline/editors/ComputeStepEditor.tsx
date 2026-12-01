import type { PipelineStep } from '../../../types/pipeline';

interface ComputeStepEditorProps {
  step: Extract<PipelineStep, { type: 'compute' }>;
  colNames: string[];
  onUpdate: (updated: PipelineStep) => void;
}

export function ComputeStepEditor({ step, colNames, onUpdate }: ComputeStepEditorProps) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div>
        <label
          htmlFor={`comp-out-${step.id}`}
          className="block text-xs font-medium text-slate-600 mb-1"
        >
          Output Column Name
        </label>
        <input
          id={`comp-out-${step.id}`}
          type="text"
          value={step.config.outputColumn}
          onChange={(e) =>
            onUpdate({
              ...step,
              config: { ...step.config, outputColumn: e.target.value },
            })
          }
          className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md w-48"
        />
      </div>

      <div className="flex-1 min-w-[260px]">
        <label
          htmlFor={`comp-expr-${step.id}`}
          className="block text-xs font-medium text-slate-600 mb-1"
        >
          Expression (columns: {colNames.slice(0, 6).join(', ')}
          {colNames.length > 6 ? ', …' : ''})
        </label>
        <input
          id={`comp-expr-${step.id}`}
          type="text"
          value={step.config.expression}
          placeholder="e.g. ROUND(revenue * 0.85, 2) or UPPER(region)"
          onChange={(e) =>
            onUpdate({
              ...step,
              config: { ...step.config, expression: e.target.value },
            })
          }
          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
        />
      </div>
    </div>
  );
}
