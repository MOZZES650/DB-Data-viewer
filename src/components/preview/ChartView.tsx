import { useMemo, useState } from 'react';
import type { ColumnSchema, DataRow } from '../../types/pipeline';

interface ChartViewProps {
  columns: ColumnSchema[];
  rows: DataRow[];
}

export function ChartView({ columns, rows }: ChartViewProps) {
  const stringCols = columns.filter((c) => c.type === 'string' || c.type === 'date');
  const numCols = columns.filter((c) => c.type === 'number');

  // Prefer a low-cardinality categorical dimension (2..25 unique values) over unique IDs
  const defaultDim = useMemo(() => {
    if (stringCols.length === 0) return columns[0]?.name ?? '';
    let bestCol = stringCols[0].name;
    let bestScore = Infinity;
    const sample = rows.slice(0, 120);
    for (const col of stringCols) {
      const uniq = new Set(sample.map((r) => String(r[col.name] ?? ''))).size;
      if (uniq >= 2 && uniq <= 25) {
        const score = Math.abs(uniq - 5);
        if (score < bestScore) {
          bestScore = score;
          bestCol = col.name;
        }
      }
    }
    return bestCol;
  }, [columns, rows, stringCols]);

  // Prefer monetary / aggregate / latency metrics over generic quantity/id columns
  const defaultMetric = useMemo(() => {
    if (numCols.length === 0) return '';
    const preferred = numCols.find((c) =>
      /(revenue|total|amount|mrr|arr|margin|latency|price|bytes)/i.test(c.name)
    );
    return preferred?.name ?? numCols[numCols.length - 1].name;
  }, [numCols]);

  const [dimension, setDimension] = useState(defaultDim);
  const [metric, setMetric] = useState(defaultMetric);
  const [aggOp, setAggOp] = useState<'sum' | 'avg' | 'count'>(defaultMetric ? 'sum' : 'count');

  const activeDim = columns.some((c) => c.name === dimension) ? dimension : defaultDim;
  const activeMetric = columns.some((c) => c.name === metric) ? metric : defaultMetric;
  const effectiveOp = activeMetric ? aggOp : 'count';

  const bars = useMemo(() => {
    if (!activeDim || rows.length === 0) return [];
    const groups = new Map<string, { sum: number; count: number }>();
    for (const row of rows) {
      const key = String(row[activeDim] ?? '(null)');
      let acc = groups.get(key);
      if (!acc) {
        acc = { sum: 0, count: 0 };
        groups.set(key, acc);
      }
      if (effectiveOp === 'count') {
        acc.count++;
      } else {
        const val = row[activeMetric];
        if (typeof val === 'number' && Number.isFinite(val)) {
          acc.sum += val;
          acc.count++;
        }
      }
    }

    const items = Array.from(groups.entries()).map(([label, acc]) => {
      let value = 0;
      if (effectiveOp === 'count') {
        value = acc.count;
      } else if (acc.count > 0) {
        value = effectiveOp === 'avg' ? acc.sum / acc.count : acc.sum;
      }
      return {
        label,
        value: Math.round(value * 100) / 100,
      };
    });

    return items.sort((a, b) => b.value - a.value).slice(0, 14);
  }, [rows, activeDim, activeMetric, effectiveOp]);

  const maxVal = Math.max(1, ...bars.map((b) => Math.abs(b.value)));
  const totalVal = Math.round(bars.reduce((acc, b) => acc + b.value, 0) * 100) / 100;

  if (columns.length === 0 || rows.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-white text-sm text-slate-500">
        No rows available to visualize.
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-white p-5 flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="chart-dim" className="block text-xs font-medium text-slate-600 mb-1">
              Group By Dimension
            </label>
            <select
              id="chart-dim"
              value={activeDim}
              onChange={(e) => setDimension(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
            >
              {columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="chart-op" className="block text-xs font-medium text-slate-600 mb-1">
              Aggregation
            </label>
            <select
              id="chart-op"
              value={effectiveOp}
              onChange={(e) => setAggOp(e.target.value as 'sum' | 'avg' | 'count')}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="count">Row Count</option>
              {numCols.length > 0 && <option value="sum">Sum</option>}
              {numCols.length > 0 && <option value="avg">Average</option>}
            </select>
          </div>

          {effectiveOp !== 'count' && numCols.length > 0 && (
            <div>
              <label
                htmlFor="chart-metric"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Numeric Metric
              </label>
              <select
                id="chart-metric"
                value={activeMetric}
                onChange={(e) => setMetric(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
              >
                {numCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="text-right">
          <div className="text-xs text-slate-500">
            Showing top {bars.length} groups · {effectiveOp.toUpperCase()}
            {effectiveOp !== 'count' && activeMetric ? `(${activeMetric})` : ''}
          </div>
          <div className="text-base font-mono tabular-nums font-semibold text-slate-900">
            Total: {totalVal.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="space-y-2.5 max-w-4xl">
        {bars.map((bar) => {
          const pct = Math.max(2, (Math.abs(bar.value) / maxVal) * 100);
          return (
            <div key={bar.label} className="grid grid-cols-[160px_1fr_110px] items-center gap-3">
              <div
                className="text-xs font-mono text-slate-700 truncate text-right"
                title={bar.label}
              >
                {bar.label}
              </div>
              <div className="h-6 bg-slate-100 rounded overflow-hidden flex items-center">
                <div
                  className="h-full bg-cyan-700 rounded transition-all duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="text-xs font-mono tabular-nums font-semibold text-slate-900 text-right">
                {bar.value.toLocaleString()}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
