import { ArrowRight, X } from 'lucide-react';
import type { Dataset, PipelineTemplate } from '../../types/pipeline';

interface TemplatesModalProps {
  templates: PipelineTemplate[];
  datasets: Dataset[];
  onApply: (tpl: PipelineTemplate) => void;
  onClose: () => void;
}

export function TemplatesModal({
  templates,
  datasets,
  onApply,
  onClose,
}: TemplatesModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="templates-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl shadow-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="templates-modal-title" className="text-base font-semibold text-slate-900">
              Pipeline Workflow Templates
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Load a multi-step transformation pipeline and customize any block.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates dialog"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[70vh] overflow-y-auto">
          {templates.map((tpl) => {
            const ds = datasets.find((d) => d.id === tpl.datasetId);
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  onApply(tpl);
                  onClose();
                }}
                className="text-left p-4 rounded-lg border border-slate-200 hover:border-cyan-600 hover:bg-cyan-50/40 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">{tpl.name}</div>
                  <div className="text-xs text-slate-500 mt-1">{tpl.description}</div>
                </div>
                <div className="flex items-center justify-between text-xs font-mono text-slate-600 pt-2 border-t border-slate-100">
                  <span>
                    {ds?.name ?? tpl.datasetId} · {tpl.steps.length} steps
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-cyan-700" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
