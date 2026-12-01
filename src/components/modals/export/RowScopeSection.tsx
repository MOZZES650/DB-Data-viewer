import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { getRowKey, summarizeRowForPicker } from '../../../engine/selection';
import type { ColumnSchema, DataRow } from '../../../types/pipeline';
import { NewRowForm } from '../NewRowForm';

interface RowScopeSectionProps {
  columns: ColumnSchema[];
  rows: DataRow[];
  exportScope: 'all' | 'selected';
  onChangeScope: (scope: 'all' | 'selected') => void;
  selectedRowKeys: Set<string>;
  selectedCount: number;
  showNewRow: boolean;
  onToggleNewRow: () => void;
  onCloseNewRow: () => void;
  onToggleRow: (key: string) => void;
  onSelectAllRows: (keys: string[]) => void;
  onClearSelectedRows: () => void;
  onAddCustomRow: (row: DataRow) => void;
}

export function RowScopeSection({
  columns,
  rows,
  exportScope,
  onChangeScope,
  selectedRowKeys,
  selectedCount,
  showNewRow,
  onToggleNewRow,
  onCloseNewRow,
  onToggleRow,
  onSelectAllRows,
  onClearSelectedRows,
  onAddCustomRow,
}: RowScopeSectionProps) {
  const [rowSearch, setRowSearch] = useState('');

  const filteredPickerRows = useMemo(() => {
    const q = rowSearch.trim().toLowerCase();
    return rows
      .map((row, idx) => ({ row, idx, key: getRowKey(row) }))
      .filter(({ row }) => {
        if (!q) return true;
        return columns.some((c) => {
          const val = row[c.name];
          return val !== null && val !== undefined && String(val).toLowerCase().includes(q);
        });
      });
  }, [rows, columns, rowSearch]);

  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-slate-700">Rows to Export</span>
          <div className="inline-flex p-0.5 bg-slate-200/70 rounded-md">
            <button
              type="button"
              onClick={() => onChangeScope('all')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                exportScope === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Rows ({rows.length})
            </button>
            <button
              type="button"
              onClick={() => onChangeScope('selected')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                exportScope === 'selected'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pick Rows ({selectedCount})
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleNewRow}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 border border-cyan-200 bg-white rounded-md cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New Row</span>
        </button>
      </div>

      {showNewRow && (
        <NewRowForm
          columns={columns}
          submitLabel="Create & Select Row"
          onAdd={(newRow) => {
            onAddCustomRow(newRow);
            onCloseNewRow();
          }}
          onCancel={onCloseNewRow}
        />
      )}

      {exportScope === 'selected' && (
        <div className="bg-white">
          <div className="px-3.5 py-2 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex items-center">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Filter rows in export picker"
                value={rowSearch}
                onChange={(e) => setRowSearch(e.target.value)}
                placeholder="Filter rows to pick..."
                className="pl-8 pr-3 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-cyan-600 w-56"
              />
            </div>

            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => onSelectAllRows(filteredPickerRows.map((item) => item.key))}
                className="font-medium text-cyan-700 hover:underline cursor-pointer"
              >
                Select Shown ({filteredPickerRows.length})
              </button>
              <button
                type="button"
                onClick={onClearSelectedRows}
                className="font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Clear All
              </button>
            </div>
          </div>

          <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
            {filteredPickerRows.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">
                No rows match "{rowSearch}".
              </div>
            ) : (
              <>
                {filteredPickerRows.slice(0, 300).map(({ row, idx, key }) => {
                  const checked = selectedRowKeys.has(key);
                  const checkboxId = `export-pick-row-${idx}`;
                  return (
                    <label
                      key={key}
                      htmlFor={checkboxId}
                      className={`flex items-center gap-3 px-3.5 py-2 text-xs cursor-pointer transition-colors ${
                        checked ? 'bg-cyan-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <input
                        id={checkboxId}
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleRow(key)}
                        className="accent-cyan-700 cursor-pointer shrink-0"
                      />
                      <span className="font-mono tabular-nums text-slate-400 w-8 text-right shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-mono text-slate-700 truncate">
                        {summarizeRowForPicker(row, columns)}
                      </span>
                    </label>
                  );
                })}
                {filteredPickerRows.length > 300 && (
                  <div className="px-3.5 py-2 text-[11px] font-mono text-slate-500 bg-slate-50">
                    Showing first 300 of {filteredPickerRows.length.toLocaleString()} matching rows. Use filter above to narrow.
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
