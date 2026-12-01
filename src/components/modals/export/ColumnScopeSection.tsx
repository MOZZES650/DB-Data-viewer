import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { CustomColumnDef } from '../../../engine/selection';
import type { ColumnSchema } from '../../../types/pipeline';
import { NewColumnForm } from '../NewColumnForm';

interface ColumnScopeSectionProps {
  columns: ColumnSchema[];
  colScope: 'all' | 'selected';
  onChangeScope: (scope: 'all' | 'selected') => void;
  selectedColumnNames: Set<string>;
  selectedCount: number;
  showNewCol: boolean;
  onToggleNewCol: () => void;
  onCloseNewCol: () => void;
  onToggleColumn: (colName: string) => void;
  onSelectAllColumns: (colNames: string[]) => void;
  onClearSelectedColumns: () => void;
  onAddCustomColumn: (colDef: CustomColumnDef) => void;
}

export function ColumnScopeSection({
  columns,
  colScope,
  onChangeScope,
  selectedColumnNames,
  selectedCount,
  showNewCol,
  onToggleNewCol,
  onCloseNewCol,
  onToggleColumn,
  onSelectAllColumns,
  onClearSelectedColumns,
  onAddCustomColumn,
}: ColumnScopeSectionProps) {
  const [colSearch, setColSearch] = useState('');

  const filteredPickerColumns = useMemo(() => {
    const q = colSearch.trim().toLowerCase();
    return columns.filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.type.toLowerCase().includes(q)
    );
  }, [columns, colSearch]);

  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-slate-700">Columns to Export</span>
          <div className="inline-flex p-0.5 bg-slate-200/70 rounded-md">
            <button
              type="button"
              onClick={() => onChangeScope('all')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                colScope === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Columns ({columns.length})
            </button>
            <button
              type="button"
              onClick={() => onChangeScope('selected')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                colScope === 'selected'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pick Columns ({selectedCount})
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleNewCol}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 border border-cyan-200 bg-white rounded-md cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New Column</span>
        </button>
      </div>

      {showNewCol && (
        <NewColumnForm
          existingColumns={columns}
          submitLabel="Create & Select Column"
          onAdd={(colDef) => {
            onAddCustomColumn(colDef);
            onCloseNewCol();
          }}
          onCancel={onCloseNewCol}
        />
      )}

      {colScope === 'selected' && (
        <div className="bg-white">
          <div className="px-3.5 py-2 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex items-center">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Filter columns in export picker"
                value={colSearch}
                onChange={(e) => setColSearch(e.target.value)}
                placeholder="Filter columns to pick..."
                className="pl-8 pr-3 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-cyan-600 w-56"
              />
            </div>

            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => onSelectAllColumns(filteredPickerColumns.map((c) => c.name))}
                className="font-medium text-cyan-700 hover:underline cursor-pointer"
              >
                Select Shown ({filteredPickerColumns.length})
              </button>
              <button
                type="button"
                onClick={onClearSelectedColumns}
                className="font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Clear All
              </button>
            </div>
          </div>

          {filteredPickerColumns.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-500">
              No columns match "{colSearch}".
            </div>
          ) : (
            <div className="p-2.5 max-h-40 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {filteredPickerColumns.map((col, idx) => {
                const checked = selectedColumnNames.has(col.name);
                const checkboxId = `export-pick-col-${idx}`;
                return (
                  <label
                    key={col.name}
                    htmlFor={checkboxId}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'border-cyan-300 bg-cyan-50/70 text-cyan-950'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        id={checkboxId}
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleColumn(col.name)}
                        className="accent-cyan-700 cursor-pointer shrink-0"
                      />
                      <span className="font-mono font-medium truncate">{col.name}</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {col.type}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
