import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GripHorizontal,
  Trash2,
} from 'lucide-react';
import { summarizeStep } from '../../engine/execution';
import type { PipelineStep, StepTrace } from '../../types/pipeline';

interface PipelineNodeProps {
  step: PipelineStep;
  index: number;
  totalSteps: number;
  trace?: StepTrace;
  isSelected: boolean;
  isInspected: boolean;
  isDragging: boolean;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onSelect: () => void;
  onToggle: () => void;
  onRemove: () => void;
  onMoveEarlier: () => void;
  onMoveLater: () => void;
}

export function PipelineNode({
  step,
  index,
  totalSteps,
  trace,
  isSelected,
  isInspected,
  isDragging,
  onDragStart,
  onDragEnd,
  onSelect,
  onToggle,
  onRemove,
  onMoveEarlier,
  onMoveLater,
}: PipelineNodeProps) {
  const hasError = Boolean(trace?.error);
  const delta = trace ? trace.outputRows - trace.inputRows : 0;

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={`w-[196px] shrink-0 rounded-lg border transition-colors flex flex-col justify-between p-2.5 ${
        isDragging
          ? 'opacity-50 border-dashed border-cyan-600 bg-slate-50'
          : hasError
            ? 'border-red-300 bg-red-50/40'
            : isSelected || isInspected
              ? 'border-cyan-600 bg-cyan-50/40'
              : step.enabled
                ? 'border-slate-200 bg-white hover:border-slate-300'
                : 'border-slate-200 bg-slate-50 opacity-65'
      }`}
    >
      <div className="flex items-start justify-between gap-1.5">
        <button
          type="button"
          onClick={onSelect}
          className="text-left min-w-0 flex-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-700 rounded"
        >
          <div className="flex items-center gap-1.5">
            <GripHorizontal className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-slate-900 truncate">
              {String(index + 1).padStart(2, '0')}. {step.label}
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-600 truncate mt-1">
            {summarizeStep(step)}
          </div>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onToggle}
            aria-label={step.enabled ? `Disable ${step.label}` : `Enable ${step.label}`}
            title={step.enabled ? 'Disable step' : 'Enable step'}
            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {step.enabled ? (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Delete ${step.label}`}
            title="Remove step"
            className="p-1 rounded text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 mt-2 pt-1.5 border-t border-slate-100">
        <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums min-w-0">
          {hasError ? (
            <span className="inline-flex items-center gap-1 text-red-700 font-medium truncate">
              <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Error</span>
            </span>
          ) : !step.enabled ? (
            <span className="text-slate-400">Bypassed</span>
          ) : (
            <>
              <span className="text-slate-700 font-medium">{trace?.outputRows ?? 0} rows</span>
              {delta !== 0 && (
                <span className={delta < 0 ? 'text-amber-700' : 'text-emerald-700'}>
                  ({delta > 0 ? `+${delta}` : delta})
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            disabled={index === 0}
            onClick={onMoveEarlier}
            aria-label={`Move ${step.label} earlier`}
            className="p-0.5 rounded text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer disabled:cursor-default"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={index === totalSteps - 1}
            onClick={onMoveLater}
            aria-label={`Move ${step.label} later`}
            className="p-0.5 rounded text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer disabled:cursor-default"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
