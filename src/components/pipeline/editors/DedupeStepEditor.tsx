import type { PipelineStep } from '../../../types/pipeline';

interface DedupeStepEditorProps {
  step: Extract<PipelineStep, { type: 'dedupe' }>;
  colNames: string[];
  onUpdate: (updated: PipelineStep) => void;
}

export function DedupeStepEditor({ step, colNames, onUpdate }: DedupeStepEditorProps) {
  return (
    <div>
      <div className="text-xs text-slate-600 mb-1.5">
        Select key columns for uniqueness (if none selected, matches entire row):
      </div>
      <div className="flex flex-wrap gap-1.5">
        {colNames.map((col) => {
          const checked = step.config.columns.includes(col);
          return (
            <button
              key={col}
              type="button"
              onClick={() => {
                const next = checked
                  ? step.config.columns.filter((c) => c !== col)
                  : [...step.config.columns, col];
                onUpdate({ ...step, config: { columns: next } });
              }}
              className={`px-2.5 py-1 text-xs font-mono rounded-md border cursor-pointer ${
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
  );
}
