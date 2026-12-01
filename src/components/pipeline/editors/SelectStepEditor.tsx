import type { PipelineStep } from '../../../types/pipeline';

interface SelectStepEditorProps {
  step: Extract<PipelineStep, { type: 'select' }>;
  onUpdate: (updated: PipelineStep) => void;
}

export function SelectStepEditor({ step, onUpdate }: SelectStepEditorProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <span className="text-xs text-slate-600">
          Toggle columns to keep and edit optional aliases:
        </span>
        <button
          type="button"
          onClick={() =>
            onUpdate({
              ...step,
              config: {
                columns: step.config.columns.map((c) => ({ ...c, included: true })),
              },
            })
          }
          className="text-xs font-medium text-cyan-700 hover:underline cursor-pointer"
        >
          Select All
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-40 overflow-y-auto pr-1">
        {step.config.columns.map((col, idx) => (
          <div
            key={col.source}
            className="flex items-center gap-2 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md"
          >
            <input
              id={`sel-${step.id}-${col.source}`}
              type="checkbox"
              checked={col.included}
              onChange={(e) => {
                const next = [...step.config.columns];
                next[idx] = { ...col, included: e.target.checked };
                onUpdate({ ...step, config: { columns: next } });
              }}
              className="accent-cyan-700 cursor-pointer"
            />
            <label
              htmlFor={`sel-${step.id}-${col.source}`}
              className="text-xs font-mono text-slate-600 truncate shrink-0 max-w-[90px]"
              title={col.source}
            >
              {col.source}
            </label>
            <input
              type="text"
              aria-label={`Alias for ${col.source}`}
              value={col.alias}
              disabled={!col.included}
              onChange={(e) => {
                const next = [...step.config.columns];
                next[idx] = { ...col, alias: e.target.value };
                onUpdate({ ...step, config: { columns: next } });
              }}
              className="w-full min-w-0 px-1.5 py-0.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded disabled:opacity-40"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
