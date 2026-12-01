import type { CellValue, ColumnSchema, DataRow } from '../../types/pipeline';

const rowKeyCache = new WeakMap<DataRow, string>();
let rowKeySeq = 0;

export function getRowKey(row: DataRow): string {
  let key = rowKeyCache.get(row);
  if (!key) {
    rowKeySeq += 1;
    key = `row-${rowKeySeq}`;
    rowKeyCache.set(row, key);
  }
  return key;
}

export function createDraftRowValues(columns: ColumnSchema[]): Record<string, string> {
  const draft: Record<string, string> = {};
  const today = new Date().toISOString().slice(0, 10);

  for (const col of columns) {
    if (col.type === 'boolean') draft[col.name] = 'true';
    else if (col.type === 'date') draft[col.name] = today;
    else if (col.type === 'number') draft[col.name] = '0';
    else draft[col.name] = '';
  }
  return draft;
}

export function buildTypedRow(
  columns: ColumnSchema[],
  draftValues: Record<string, string>
): DataRow {
  const row: DataRow = {};
  for (const col of columns) {
    const raw = (draftValues[col.name] ?? '').trim();
    if (raw === '' || raw.toLowerCase() === 'null') {
      row[col.name] = null;
      continue;
    }
    if (col.type === 'number') {
      const num = Number(raw);
      row[col.name] = Number.isFinite(num) ? num : raw;
    } else if (col.type === 'boolean') {
      if (raw.toLowerCase() === 'true') row[col.name] = true;
      else if (raw.toLowerCase() === 'false') row[col.name] = false;
      else row[col.name] = raw;
    } else {
      row[col.name] = raw;
    }
  }
  return row;
}

export function selectRowsForExport(
  rows: DataRow[],
  selectedKeys: Set<string>,
  mode: 'all' | 'selected'
): DataRow[] {
  if (mode === 'all') return rows;
  return rows.filter((row) => selectedKeys.has(getRowKey(row)));
}

export function summarizeRowForPicker(row: DataRow, columns: ColumnSchema[]): string {
  return columns
    .slice(0, 4)
    .map((c) => {
      const v: CellValue = row[c.name] ?? null;
      return v === null ? 'null' : String(v);
    })
    .join(' · ');
}
