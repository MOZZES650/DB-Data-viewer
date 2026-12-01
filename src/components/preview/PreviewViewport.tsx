import { useState } from 'react';
import { Activity, BarChart3, Code2, Plus, Search, Table2, X } from 'lucide-react';
import type { CustomColumnDef } from '../../engine/selection';
import type { ColumnSchema, DataRow, Dataset, PipelineStep, PreviewTab } from '../../types/pipeline';
import { NewColumnForm } from '../modals/NewColumnForm';
import { NewRowForm } from '../modals/NewRowForm';
import { ChartView } from './ChartView';
import { DataGrid } from './DataGrid';
import { GoCodeView } from './GoCodeView';
import { ProfilerView } from './ProfilerView';

interface PreviewViewportProps {
  dataset: Dataset;
  steps: PipelineStep[];
  activeTab: PreviewTab;
  onSelectTab: (tab: PreviewTab) => void;
  columns: ColumnSchema[];
  rows: DataRow[];
  totalInputRows: number;
  totalBeforeSearch: number;
  durationMs: number;
  inspectLabel: string;
  isInspectingIntermediate: boolean;
  onJumpToFinal: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  quickSort: { column: string; direction: 'asc' | 'desc' } | null;
  selectedRowKeys: Set<string>;
  selectedColumnNames: Set<string>;
  onToggleRow: (key: string) => void;
  onToggleVisibleRows: (keys: string[], select: boolean) => void;
  onToggleColumn: (colName: string) => void;
  onClearSelection: () => void;
  onOpenExportSelected: () => void;
  onAddCustomRow: (row: DataRow) => void;
  onAddCustomColumn: (colDef: CustomColumnDef) => void;
  onToggleQuickSort: (column: string) => void;
  onQuickFilterColumn: (column: string, sampleValue: string) => void;
  onResetFilters: () => void;
  stepError?: string;
}

const TABS: { id: PreviewTab; label: string; Icon: typeof Table2 }[] = [
  { id: 'grid', label: 'Data Grid', Icon: Table2 },
  { id: 'profile', label: 'Column Profile', Icon: Activity },
  { id: 'chart', label: 'Visual Chart', Icon: BarChart3 },
  { id: 'go', label: 'Go Source', Icon: Code2 },
];

export function PreviewViewport({
  dataset,
  steps,
  activeTab,
  onSelectTab,
  columns,
  rows,
  totalInputRows,
  totalBeforeSearch,
  durationMs,
  inspectLabel,
  isInspectingIntermediate,
  onJumpToFinal,
  searchQuery,
  onSearchChange,
  quickSort,
  selectedRowKeys,
  selectedColumnNames,
  onToggleRow,
  onToggleVisibleRows,
  onToggleColumn,
  onClearSelection,
  onOpenExportSelected,
  onAddCustomRow,
  onAddCustomColumn,
  onToggleQuickSort,
  onQuickFilterColumn,
  onResetFilters,
  stepError,
}: PreviewViewportProps) {
  const [showNewRowForm, setShowNewRowForm] = useState(false);
  const [showNewColumnForm, setShowNewColumnForm] = useState(false);

  const selectionSummaryParts: string[] = [];
  if (selectedRowKeys.size > 0) {
    selectionSummaryParts.push(`${selectedRowKeys.size} ${selectedRowKeys.size === 1 ? 'row' : 'rows'}`);
  }
  if (selectedColumnNames.size > 0) {
    selectionSummaryParts.push(
      `${selectedColumnNames.size} ${selectedColumnNames.size === 1 ? 'col' : 'cols'}`
    );
  }
  const hasSelection = selectionSummaryParts.length > 0;

  return (
    <main className="flex-1 flex flex-col min-h-0 bg-white">
      <div className="px-5 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="text-xs font-mono tabular-nums text-slate-700">
            <span className="font-semibold text-slate-900">{inspectLabel}:</span>{' '}
            <span>{rows.length}</span> of <span>{totalInputRows}</span> rows ·{' '}
            <span>{columns.length}</span> cols · <span>{durationMs.toFixed(1)} ms</span>
          </div>

          {isInspectingIntermediate && (
            <button
              type="button"
              onClick={onJumpToFinal}
              className="text-xs font-medium text-cyan-700 hover:text-cyan-800 hover:underline cursor-pointer whitespace-nowrap"
            >
              Jump to Final Output
            </button>
          )}

          {activeTab === 'grid' && !isInspectingIntermediate && (
            <div className="flex items-center gap-2">
              {columns.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowNewRowForm((v) => !v);
                    setShowNewColumnForm(false);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-cyan-700 hover:bg-cyan-50 border border-cyan-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Row</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowNewColumnForm((v) => !v);
                  setShowNewRowForm(false);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-cyan-700 hover:bg-cyan-50 border border-cyan-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Column</span>
              </button>
            </div>
          )}

          {hasSelection && (
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <span className="text-xs font-mono tabular-nums font-semibold text-cyan-800">
                {selectionSummaryParts.join(' · ')} selected
              </span>
              <button
                type="button"
                onClick={onOpenExportSelected}
                className="px-2.5 py-1 text-xs font-semibold text-white bg-cyan-700 hover:bg-cyan-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                Export Selected
              </button>
              <button
                type="button"
                onClick={onClearSelection}
                className="text-xs text-slate-500 hover:text-slate-800 whitespace-nowrap cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {activeTab === 'grid' && (
            <div className="relative flex items-center">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search visible rows"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Quick search rows..."
                className="pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-cyan-600 w-52"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear quick search"
                  className="absolute right-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          <div
            role="tablist"
            aria-label="Preview view mode"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {TABS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => onSelectTab(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {showNewRowForm && activeTab === 'grid' && !isInspectingIntermediate && (
        <NewRowForm
          columns={columns}
          submitLabel="Add Row & Select"
          onAdd={(row) => {
            onAddCustomRow(row);
            setShowNewRowForm(false);
          }}
          onCancel={() => setShowNewRowForm(false)}
        />
      )}

      {showNewColumnForm && activeTab === 'grid' && !isInspectingIntermediate && (
        <NewColumnForm
          existingColumns={columns}
          submitLabel="Add Column & Select"
          onAdd={(colDef) => {
            onAddCustomColumn(colDef);
            setShowNewColumnForm(false);
          }}
          onCancel={() => setShowNewColumnForm(false)}
        />
      )}

      {activeTab === 'grid' && (
        <DataGrid
          columns={columns}
          rows={rows}
          totalBeforeSearch={totalBeforeSearch}
          searchQuery={searchQuery}
          quickSort={quickSort}
          selectedRowKeys={selectedRowKeys}
          selectedColumnNames={selectedColumnNames}
          selectable={!isInspectingIntermediate}
          onToggleRow={onToggleRow}
          onToggleVisibleRows={onToggleVisibleRows}
          onToggleColumn={onToggleColumn}
          onToggleQuickSort={onToggleQuickSort}
          onQuickFilterColumn={onQuickFilterColumn}
          onClearSearch={() => onSearchChange('')}
          onResetFilters={onResetFilters}
          stepError={stepError}
        />
      )}
      {activeTab === 'profile' && <ProfilerView columns={columns} rows={rows} />}
      {activeTab === 'chart' && <ChartView columns={columns} rows={rows} />}
      {activeTab === 'go' && <GoCodeView dataset={dataset} steps={steps} />}
    </main>
  );
}
