import { useMemo } from 'react';
import { profileColumns } from '../../engine/execution';
import type { ColumnSchema, DataRow } from '../../types/pipeline';

interface ProfilerViewProps {
  columns: ColumnSchema[];
  rows: DataRow[];
}

export function ProfilerView({ columns, rows }: ProfilerViewProps) {
  const profiles = useMemo(() => profileColumns(columns, rows), [columns, rows]);

  if (columns.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-white text-sm text-slate-500">
        No columns available to profile.
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-5">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {profiles.map((prof) => {
          const filledCount = prof.totalCount - prof.nullCount;
          const fillPct =
            prof.totalCount > 0 ? Math.round((filledCount / prof.totalCount) * 100) : 0;

          return (
            <div
              key={prof.name}
              className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-baseline justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <h3 className="text-sm font-semibold text-slate-900 font-mono truncate">
                    {prof.name}
                  </h3>
                  <span className="text-xs font-mono text-slate-500 shrink-0">
                    {prof.type}
                  </span>
                </div>

                {/* Key Metrics Row */}
                <div className="grid grid-cols-3 gap-2 py-3 border-b border-slate-100 text-xs">
                  <div>
                    <div className="text-slate-500">Unique</div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                      {prof.uniqueCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Missing</div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                      {prof.nullCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Filled</div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                      {fillPct}%
                    </div>
                  </div>
                </div>

                {/* Numeric or Range Summary */}
                {prof.type === 'number' && prof.min !== undefined && (
                  <div className="grid grid-cols-3 gap-2 py-2.5 border-b border-slate-100 text-xs">
                    <div>
                      <div className="text-slate-500">Min</div>
                      <div className="font-mono tabular-nums text-slate-800 mt-0.5">
                        {prof.min}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Mean</div>
                      <div className="font-mono tabular-nums text-slate-800 mt-0.5">
                        {prof.mean}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Max</div>
                      <div className="font-mono tabular-nums text-slate-800 mt-0.5">
                        {prof.max}
                      </div>
                    </div>
                  </div>
                )}

                {/* Top Values Distribution */}
                <div className="pt-3">
                  <div className="text-xs font-medium text-slate-500 mb-2">Top Values</div>
                  {prof.topValues.length === 0 ? (
                    <div className="text-xs text-slate-400">No non-null values</div>
                  ) : (
                    <div className="space-y-1.5">
                      {prof.topValues.map((tv) => (
                        <div key={tv.value} className="space-y-0.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono text-slate-700 truncate" title={tv.value}>
                              {tv.value}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 shrink-0">
                              {tv.count} ({tv.pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-cyan-600 rounded-full"
                              style={{ width: `${Math.max(4, tv.pct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
