import { useState } from 'react';
import { ArrowRight, Database, FileOutput, Plus } from 'lucide-react';
import type { Dataset, PipelineStep, StepTrace, StepType } from '../../types/pipeline';
import { PipelineNode } from './PipelineNode';

interface PipelineCanvasProps {
  dataset: Dataset;
  steps: PipelineStep[];
  traces: StepTrace[];
  finalRowCount: number;
  finalColCount: number;
  inspectTarget: 'source' | 'final' | string;
  selectedStepId: string | null;
  onInspect: (target: 'source' | 'final' | string) => void;
  onSelectStep: (stepId: string | null) => void;
  onInsertStep: (type: StepType, index: number) => void;
  onMoveStep: (fromIndex: number, toIndex: number) => void;
  onToggleStep: (stepId: string) => void;
  onRemoveStep: (stepId: string) => void;
  onClearPipeline: () => void;
}

export function PipelineCanvas({
  dataset,
  steps,
  traces,
  finalRowCount,
  finalColCount,
  inspectTarget,
  selectedStepId,
  onInspect,
  onSelectStep,
  onInsertStep,
  onMoveStep,
  onToggleStep,
  onRemoveStep,
  onClearPipeline,
}: PipelineCanvasProps) {
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);

  const handleSlotDrop = (e: React.DragEvent, insertIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    setHoverSlot(null);
    setDraggingIndex(null);

    const newType = e.dataTransfer.getData('application/x-goflow-new-step') as StepType | '';
    if (newType) {
      onInsertStep(newType, insertIndex);
      return;
    }

    const moveRaw = e.dataTransfer.getData('application/x-goflow-move-index');
    if (moveRaw !== '') {
      const fromIndex = Number(moveRaw);
      if (Number.isInteger(fromIndex) && fromIndex >= 0 && fromIndex < steps.length) {
        const target = insertIndex > fromIndex ? insertIndex - 1 : insertIndex;
        if (target !== fromIndex) {
          onMoveStep(fromIndex, target);
        }
      }
    }
  };

  const handleSlotDragOver = (e: React.DragEvent, slotIdx: number) => {
    if (
      e.dataTransfer.types.includes('application/x-goflow-new-step') ||
      e.dataTransfer.types.includes('application/x-goflow-move-index')
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect =
        e.dataTransfer.types.includes('application/x-goflow-move-index') ? 'move' : 'copy';
      if (hoverSlot !== slotIdx) setHoverSlot(slotIdx);
    }
  };

  return (
    <section
      aria-label="Visual transformation pipeline"
      className="bg-white border-b border-slate-200 px-5 py-3.5 shrink-0"
    >
      <div className="flex items-center justify-between gap-4 mb-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            Transformation Pipeline
          </h1>
          <span className="text-xs text-slate-500 font-mono tabular-nums truncate">
            {steps.length} {steps.length === 1 ? 'step' : 'steps'} · Click any node to inspect live data at that stage
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {steps.length > 0 && (
            <button
              type="button"
              onClick={onClearPipeline}
              className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Clear Pipeline
            </button>
          )}
        </div>
      </div>

      <div
        data-testid="pipeline-dropzone"
        onDragOver={(e) => {
          if (
            e.dataTransfer.types.includes('application/x-goflow-new-step') ||
            e.dataTransfer.types.includes('application/x-goflow-move-index')
          ) {
            e.preventDefault();
          }
        }}
        onDrop={(e) => handleSlotDrop(e, steps.length)}
        className="flex items-stretch gap-1.5 overflow-x-auto pb-1"
      >
        <button
          type="button"
          onClick={() => {
            onInspect('source');
            onSelectStep(null);
          }}
          className={`min-w-[144px] max-w-[162px] shrink-0 text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
            inspectTarget === 'source'
              ? 'border-cyan-600 bg-cyan-50/70'
              : 'border-slate-200 bg-slate-50 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Database className="w-3.5 h-3.5 text-cyan-700 shrink-0" aria-hidden="true" />
            <span className="truncate">Source</span>
          </div>
          <div className="text-xs text-slate-600 truncate mt-1">{dataset.name}</div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
            {dataset.rows.length} rows · {dataset.columns.length} cols
          </div>
        </button>

        <DropSlot
          index={0}
          isHovered={hoverSlot === 0}
          onDragOver={(e) => handleSlotDragOver(e, 0)}
          onDragLeave={() => setHoverSlot((cur) => (cur === 0 ? null : cur))}
          onDrop={(e) => handleSlotDrop(e, 0)}
        />

        {steps.length === 0 ? (
          <div
            onDragOver={(e) => handleSlotDragOver(e, 0)}
            onDragLeave={() => setHoverSlot(null)}
            onDrop={(e) => handleSlotDrop(e, 0)}
            className={`min-w-[260px] flex-1 px-4 py-2.5 rounded-lg border border-dashed flex items-center justify-center gap-2 text-xs transition-colors ${
              hoverSlot === 0
                ? 'border-cyan-600 bg-cyan-50 text-cyan-900'
                : 'border-slate-300 bg-slate-50/60 text-slate-500'
            }`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Drag a transform block here or click + in the sidebar</span>
          </div>
        ) : (
          steps.map((step, idx) => (
            <div key={step.id} className="flex items-stretch gap-1 shrink-0">
              <PipelineNode
                step={step}
                index={idx}
                totalSteps={steps.length}
                trace={traces[idx]}
                isSelected={selectedStepId === step.id}
                isInspected={inspectTarget === step.id}
                isDragging={draggingIndex === idx}
                onDragStart={(e) => {
                  setDraggingIndex(idx);
                  e.dataTransfer.setData('application/x-goflow-move-index', String(idx));
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  setDraggingIndex(null);
                  setHoverSlot(null);
                }}
                onSelect={() => {
                  onSelectStep(selectedStepId === step.id ? null : step.id);
                  onInspect(step.id);
                }}
                onToggle={() => onToggleStep(step.id)}
                onRemove={() => onRemoveStep(step.id)}
                onMoveEarlier={() => onMoveStep(idx, idx - 1)}
                onMoveLater={() => onMoveStep(idx, idx + 1)}
              />

              <DropSlot
                index={idx + 1}
                isHovered={hoverSlot === idx + 1}
                onDragOver={(e) => handleSlotDragOver(e, idx + 1)}
                onDragLeave={() => setHoverSlot((cur) => (cur === idx + 1 ? null : cur))}
                onDrop={(e) => handleSlotDrop(e, idx + 1)}
              />
            </div>
          ))
        )}

        <button
          type="button"
          onClick={() => {
            onInspect('final');
            onSelectStep(null);
          }}
          className={`min-w-[144px] max-w-[162px] shrink-0 text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
            inspectTarget === 'final'
              ? 'border-cyan-600 bg-cyan-50/70'
              : 'border-slate-200 bg-slate-50 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <FileOutput className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>Live Output</span>
          </div>
          <div className="text-xs text-slate-600 mt-1 truncate">Ready to export</div>
          <div className="text-[11px] font-mono tabular-nums text-slate-700 font-medium mt-1">
            {finalRowCount} rows · {finalColCount} cols
          </div>
        </button>
      </div>
    </section>
  );
}

function DropSlot({
  index,
  isHovered,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  index: number;
  isHovered: boolean;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
}) {
  return (
    <div
      data-slot-index={index}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`flex items-center justify-center transition-all shrink-0 rounded-md ${
        isHovered
          ? 'w-10 bg-cyan-50 border-2 border-dashed border-cyan-600'
          : 'w-3.5 border border-transparent'
      }`}
    >
      <ArrowRight
        className={`w-3.5 h-3.5 ${isHovered ? 'text-cyan-700' : 'text-slate-300'}`}
        aria-hidden="true"
      />
    </div>
  );
}
