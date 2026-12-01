import type { ColumnProfile, ColumnSchema, DataRow } from '../../types/pipeline';

const PROFILE_COLLATOR = new Intl.Collator(undefined, { sensitivity: 'base' });

export function profileColumns(columns: ColumnSchema[], rows: DataRow[]): ColumnProfile[] {
  const totalCount = rows.length;

  return columns.map((col) => {
    let nullCount = 0;
    const freq = new Map<string, number>();
    let numCount = 0;
    let minVal = Number.POSITIVE_INFINITY;
    let maxVal = Number.NEGATIVE_INFINITY;
    let sumVal = 0;
    let minStr: string | undefined;
    let maxStr: string | undefined;

    for (const row of rows) {
      const val = row[col.name];
      if (val === null || val === undefined || val === '') {
        nullCount++;
        continue;
      }
      const key = String(val);
      freq.set(key, (freq.get(key) ?? 0) + 1);

      if (col.type === 'number' && typeof val === 'number' && Number.isFinite(val)) {
        if (val < minVal) minVal = val;
        if (val > maxVal) maxVal = val;
        sumVal += val;
        numCount++;
      } else if (col.type !== 'number') {
        if (minStr === undefined || PROFILE_COLLATOR.compare(key, minStr) < 0) minStr = key;
        if (maxStr === undefined || PROFILE_COLLATOR.compare(key, maxStr) > 0) maxStr = key;
      }
    }

    const sortedFreq = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([value, count]) => ({
        value,
        count,
        pct: totalCount > 0 ? Math.round((count / totalCount) * 1000) / 10 : 0,
      }));

    let min: number | string | undefined;
    let max: number | string | undefined;
    let mean: number | undefined;
    let sum: number | undefined;

    if (col.type === 'number' && numCount > 0) {
      min = minVal;
      max = maxVal;
      sum = Math.round(sumVal * 100) / 100;
      mean = Math.round((sumVal / numCount) * 100) / 100;
    } else if (minStr !== undefined) {
      min = minStr;
      max = maxStr;
    }

    return {
      name: col.name,
      type: col.type,
      totalCount,
      nullCount,
      uniqueCount: freq.size,
      min,
      max,
      mean,
      sum,
      topValues: sortedFreq,
    };
  });
}
