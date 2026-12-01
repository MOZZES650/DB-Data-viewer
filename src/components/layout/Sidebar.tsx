import {
  ArrowDownUp,
  Calculator,
  Columns3,
  CopyCheck,
  Database,
  Filter,
  GripVertical,
  Layers,
  ListFilter,
  Plus,
  Upload,
} from 'lucide-react';
import type { Dataset, PipelineTemplate, StepType } from '../../types/pipeline';

interface SidebarProps {
  datasets: Dataset[];
  activeDatasetId: string;
  onSelectDataset: (id: string) => void;
  onOpenImport: () => void;
  onAddStep: (type: StepType) => void;
  templates: PipelineTemplate[];
  onApplyTemplate: (template: PipelineTemplate) => void;
}

export const STEP_PALETTE: {
  type: StepType;
  label: string;
  hint: string;
  Icon: typeof Filter;
}[] = [
  { type: 'filter', label: 'Filter Rows', hint: 'AND/OR & regex rules', Icon: Filter },
  { type: 'select', label: 'Select & Rename', hint: 'Pick, reorder & alias', Icon: Columns3 },
  { type: 'compute', label: 'Compute Column', hint: 'ROUND, IF, UPPER', Icon: Calculator },
  { type: 'aggregate', label: 'Group & Aggregate', hint: 'Group + SUM, AVG, COUNT', Icon: Layers },
  { type: 'sort', label: 'Sort Rows', hint: 'Multi-column asc/desc', Icon: ArrowDownUp },
  { type: 'dedupe', label: 'Deduplicate', hint: 'Unique by key columns', Icon: CopyCheck },
  { type: 'limit', label: 'Limit & Offset', hint: 'Top N or offset slice', Icon: ListFilter },
];

export function Sidebar({
  datasets,
  activeDatasetId,
  onSelectDataset,
  onOpenImport,
  onAddStep,
  templates,
  onApplyTemplate,
}: SidebarProps) {
  return (
    <aside
      aria-label="Dataset and pipeline tools"
      className="w-full lg:w-[272px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col lg:h-full overflow-y-auto"
    >
      <div className="p-4 border-b border-slate-200">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-xs font-semibold tracking-wide text-slate-500">Data Sources</h2>
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:text-cyan-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import File</span>
          </button>
        </div>

        <div className="space-y-1">
          {datasets.map((ds) => {
            const active = ds.id === activeDatasetId;
            return (
              <button
                key={ds.id}
                type="button"
                onClick={() => onSelectDataset(ds.id)}
                className={`w-full text-left px-3 py-2 rounded-lg transition-colors cursor-pointer flex items-start gap-2.5 ${
                  active
                    ? 'bg-cyan-50 text-cyan-950 border border-cyan-200'
                    : 'hover:bg-slate-50 text-slate-700 border border-transparent'
                }`}
              >
                <Database
                  className={`w-4 h-4 mt-0.5 shrink-0 ${active ? 'text-cyan-700' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{ds.name}</div>
                  <div className="text-xs text-slate-500 tabular-nums font-mono">
                    {ds.rows.length} rows · {ds.columns.length} cols · {ds.sourceFormat.toUpperCase()}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-4 border-b border-slate-200">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h2 className="text-xs font-semibold tracking-wide text-slate-500">Transform Steps</h2>
          <span className="text-xs text-slate-400">Drag or click</span>
        </div>

        <div className="space-y-1.5">
          {STEP_PALETTE.map(({ type, label, hint, Icon }) => (
            <div
              key={type}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/x-goflow-new-step', type);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              className="group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-slate-200 bg-white hover:border-cyan-300 hover:bg-slate-50/70 transition-colors cursor-grab active:cursor-grabbing"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <GripVertical
                  className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 shrink-0"
                  aria-hidden="true"
                />
                <Icon className="w-4 h-4 text-cyan-700 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-800 truncate">{label}</div>
                  <div className="text-[11px] text-slate-500 truncate">{hint}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onAddStep(type)}
                aria-label={`Add ${label} step`}
                className="p-1.5 rounded-md text-slate-400 hover:text-cyan-700 hover:bg-cyan-50 transition-colors shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="p-4">
        <h2 className="text-xs font-semibold tracking-wide text-slate-500 mb-2">Quick Templates</h2>
        <div className="space-y-1.5">
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onApplyTemplate(tpl)}
              className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-cyan-300 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <div className="text-xs font-semibold text-slate-800">{tpl.name}</div>
              <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{tpl.description}</div>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
