import { X } from 'lucide-react';
import type { ColumnSchema, PipelineStep } from '../../types/pipeline';
import { AggregateStepEditor } from './editors/AggregateStepEditor';
import { ComputeStepEditor } from './editors/ComputeStepEditor';
import { DedupeStepEditor } from './editors/DedupeStepEditor';
import { FilterStepEditor } from './editors/FilterStepEditor';
import { LimitStepEditor } from './editors/LimitStepEditor';
import { SelectStepEditor } from './editors/SelectStepEditor';
import { SortStepEditor } from './editors/SortStepEditor';

interface StepConfigPanelProps {
  step: PipelineStep;
  availableColumns: ColumnSchema[];
  stepError?: string;
  onUpdate: (updated: PipelineStep) => void;
  onClose: () => void;
}

export function StepConfigPanel({
  step,
  availableColumns,
  stepError,
  onUpdate,
  onClose,
}: StepConfigPanelProps) {
  const colNames = availableColumns.map((c) => c.name);

  return (
    <section
      aria-label={`Configure ${step.label}`}
      className="bg-slate-50 border-b border-slate-200 px-5 py-3.5 shrink-0"
    >
      <div className="flex items-center justify-between gap-4 mb-3">
        <div className="flex items-center gap-3">
          <label htmlFor="step-label-input" className="text-xs font-semibold text-slate-600">
            Step Name
          </label>
          <input
            id="step-label-input"
            type="text"
            value={step.label}
            onChange={(e) => onUpdate({ ...step, label: e.target.value })}
            className="px-2.5 py-1 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-cyan-600 w-52"
          />
          {stepError && (
            <span role="alert" className="text-xs font-medium text-red-700">
              {stepError}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close step editor"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-md cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Done</span>
        </button>
      </div>

      {step.type === 'filter' && (
        <FilterStepEditor step={step} colNames={colNames} onUpdate={onUpdate} />
      )}
      {step.type === 'select' && <SelectStepEditor step={step} onUpdate={onUpdate} />}
      {step.type === 'compute' && (
        <ComputeStepEditor step={step} colNames={colNames} onUpdate={onUpdate} />
      )}
      {step.type === 'aggregate' && (
        <AggregateStepEditor step={step} colNames={colNames} onUpdate={onUpdate} />
      )}
      {step.type === 'sort' && (
        <SortStepEditor step={step} colNames={colNames} onUpdate={onUpdate} />
      )}
      {step.type === 'dedupe' && (
        <DedupeStepEditor step={step} colNames={colNames} onUpdate={onUpdate} />
      )}
      {step.type === 'limit' && <LimitStepEditor step={step} onUpdate={onUpdate} />}
    </section>
  );
}
