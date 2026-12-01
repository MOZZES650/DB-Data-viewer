import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { getRowKey } from '../../engine/selection';
import type { ColumnSchema, DataRow } from '../../types/pipeline';
import { GridEmptyState } from './GridEmptyState';

interface DataGridProps {
  columns: ColumnSchema[];
  rows: DataRow[];
  totalBeforeSearch: number;
  searchQuery: string;
  quickSort: { column: string; direction: 'asc' | 'desc' } | null;
  selectedRowKeys: Set<string>;
  selectedColumnNames: Set<string>;
  selectable?: boolean;
  onToggleRow: (key: string) => void;
  onToggleVisibleRows: (keys: string[], select: boolean) => void;
  onToggleColumn: (colName: string) => void;
  onToggleQuickSort: (column: string) => void;
  onQuickFilterColumn: (column: string, sampleValue: string) => void;
  onClearSearch: () => void;
  onResetFilters?: () => void;
  stepError?: string;
}

const TYPE_LABEL: Record<ColumnSchema['type'], string> = {
  string: 'str',
  number: 'num',
  boolean: 'bool',
  date: 'date',
};

export function DataGrid({
  columns,
  rows,
  totalBeforeSearch,
  searchQuery,
  quickSort,
  selectedRowKeys,
  selectedColumnNames,
  selectable = true,
  onToggleRow,
  onToggleVisibleRows,
  onToggleColumn,
  onToggleQuickSort,
  onQuickFilterColumn,
  onClearSearch,
  onResetFilters,
  stepError,
}: DataGridProps) {
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(50);

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);

  const visibleRows = useMemo(() => {
    const start = safePage * pageSize;
    return rows.slice(start, start + pageSize);
  }, [rows, safePage, pageSize]);

  const visibleKeys = useMemo(() => visibleRows.map((r) => getRowKey(r)), [visibleRows]);
  const allVisibleSelected =
    visibleKeys.length > 0 && visibleKeys.every((k) => selectedRowKeys.has(k));

  if (stepError || columns.length === 0 || rows.length === 0) {
    return (
      <GridEmptyState
        stepError={stepError}
        hasColumns={columns.length > 0}
        searchQuery={searchQuery}
        totalBeforeSearch={totalBeforeSearch}
        onClearSearch={onClearSearch}
        onResetFilters={onResetFilters}
      />
    );
  }

  const startNum = safePage * pageSize + 1;
  const endNum = Math.min(rows.length, (safePage + 1) * pageSize);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white">
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
            <tr>
              {selectable && (
                <th
                  scope="col"
                  className="w-10 px-3 py-2.5 border-r border-slate-200 text-center"
                >
                  <input
                    type="checkbox"
                    aria-label="Select all visible rows"
                    checked={allVisibleSelected}
                    onChange={(e) => onToggleVisibleRows(visibleKeys, e.target.checked)}
                    className="accent-cyan-700 cursor-pointer align-middle"
                  />
                </th>
              )}
              <th
                scope="col"
                className="w-12 px-3 py-2.5 text-[11px] font-mono font-medium text-slate-400 border-r border-slate-200 text-right select-none"
              >
                #
              </th>
              {columns.map((col) => {
                const sorted = quickSort?.column === col.name ? quickSort.direction : null;
                const firstSample = visibleRows.find((r) => r[col.name] !== null)?.[col.name];
                const isColSelected = selectable && selectedColumnNames.has(col.name);
                return (
                  <th
                    key={col.name}
                    scope="col"
                    className={`px-3 py-2 border-r border-slate-200 last:border-r-0 min-w-[148px] max-w-[260px] transition-colors ${
                      isColSelected ? 'bg-cyan-50/80' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {selectable && (
                          <input
                            type="checkbox"
                            aria-label={`Select column ${col.name}`}
                            checked={isColSelected}
                            onChange={() => onToggleColumn(col.name)}
                            className="accent-cyan-700 cursor-pointer shrink-0"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleQuickSort(col.name)}
                          aria-label={`Sort by ${col.name}`}
                          className="flex items-center gap-1.5 min-w-0 text-left group cursor-pointer"
                        >
                          <span className="text-xs font-semibold text-slate-800 truncate group-hover:text-cyan-700">
                            {col.name}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {TYPE_LABEL[col.type]}
                          </span>
                          {sorted === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-cyan-700 shrink-0" aria-hidden="true" />
                          ) : sorted === 'desc' ? (
                            <ArrowDown className="w-3 h-3 text-cyan-700 shrink-0" aria-hidden="true" />
                          ) : (
                            <ArrowUpDown
                              className="w-3 h-3 text-slate-300 group-hover:text-slate-500 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          onQuickFilterColumn(
                            col.name,
                            firstSample !== undefined && firstSample !== null
                              ? String(firstSample)
                              : ''
                          )
                        }
                        aria-label={`Add filter for ${col.name}`}
                        title={`Add filter step on ${col.name}`}
                        className="p-1 rounded text-slate-300 hover:text-cyan-700 hover:bg-cyan-50 shrink-0 cursor-pointer"
                      >
                        <Filter className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {visibleRows.map((row, rIdx) => {
              const rowNumber = safePage * pageSize + rIdx + 1;
              const rowKey = getRowKey(row);
              const isSelected = selectable && selectedRowKeys.has(rowKey);
              return (
                <tr
                  key={rowKey}
                  className={`transition-colors ${
                    isSelected ? 'bg-cyan-50/70 hover:bg-cyan-50' : 'hover:bg-cyan-50/35'
                  }`}
                >
                  {selectable && (
                    <td className="px-3 py-2 border-r border-slate-100 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Select row ${rowNumber}`}
                        checked={isSelected}
                        onChange={() => onToggleRow(rowKey)}
                        className="accent-cyan-700 cursor-pointer align-middle"
                      />
                    </td>
                  )}
                  <td className="px-3 py-2 text-xs font-mono tabular-nums text-slate-400 border-r border-slate-100 text-right select-none">
                    {rowNumber}
                  </td>
                  {columns.map((col) => {
                    const val = row[col.name];
                    const isNum = col.type === 'number' || typeof val === 'number';
                    const isColSelected = selectable && selectedColumnNames.has(col.name);
                    return (
                      <td
                        key={col.name}
                        className={`px-3 py-2 text-xs border-r border-slate-100 last:border-r-0 max-w-[260px] truncate ${
                          isColSelected && !isSelected ? 'bg-cyan-50/30' : ''
                        } ${
                          isNum ? 'text-right font-mono tabular-nums text-slate-800' : 'text-slate-700'
                        }`}
                        title={val === null || val === undefined ? 'null' : String(val)}
                      >
                        {val === null || val === undefined ? (
                          <span className="font-mono text-slate-400 italic">null</span>
                        ) : typeof val === 'boolean' ? (
                          <span
                            className={`font-mono font-medium ${
                              val ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {String(val)}
                          </span>
                        ) : (
                          String(val)
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="border-t border-slate-200 px-4 py-2 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="text-xs font-mono tabular-nums text-slate-600">
          Showing {startNum}–{endNum} of {rows.length} rows
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <label htmlFor="grid-page-size" className="text-xs text-slate-500">
              Rows per page
            </label>
            <select
              id="grid-page-size"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(0);
              }}
              className="px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded-md"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              aria-label="Previous page"
              className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <span className="px-2 text-xs font-mono tabular-nums text-slate-600">
              {safePage + 1} / {pageCount}
            </span>
            <button
              type="button"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
              aria-label="Next page"
              className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
