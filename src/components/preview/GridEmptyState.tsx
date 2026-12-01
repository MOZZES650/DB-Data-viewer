import { RotateCcw } from 'lucide-react';

interface GridEmptyStateProps {
  stepError?: string;
  hasColumns: boolean;
  searchQuery: string;
  totalBeforeSearch: number;
  onClearSearch: () => void;
  onResetFilters?: () => void;
}

export function GridEmptyState({
  stepError,
  hasColumns,
  searchQuery,
  totalBeforeSearch,
  onClearSearch,
  onResetFilters,
}: GridEmptyStateProps) {
  if (stepError) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-white">
        <div className="max-w-md">
          <h3 className="text-sm font-semibold text-red-700">Step Execution Error</h3>
          <p className="text-sm text-slate-600 mt-1 font-mono">{stepError}</p>
          {onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Pipeline</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!hasColumns) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-white">
        <h3 className="text-sm font-semibold text-slate-900">No Columns Selected</h3>
        <p className="text-sm text-slate-500 mt-1">
          Include at least one column in your Select or Aggregate step to preview rows.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-white">
      <h3 className="text-sm font-semibold text-slate-900">No Matching Rows</h3>
      <p className="text-sm text-slate-500 mt-1 max-w-md">
        {searchQuery
          ? `No rows in the current step output match "${searchQuery}".`
          : totalBeforeSearch === 0
            ? 'All rows were filtered out by your active pipeline steps.'
            : 'No rows remain after transformation.'}
      </p>
      <div className="flex items-center gap-2 mt-4">
        {searchQuery && (
          <button
            type="button"
            onClick={onClearSearch}
            className="px-4 py-2 text-xs font-semibold text-white bg-cyan-700 hover:bg-cyan-800 rounded-lg cursor-pointer"
          >
            Clear Search
          </button>
        )}
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            Reset Pipeline
          </button>
        )}
      </div>
    </div>
  );
}
