import type { ColumnSchema, DataRow } from '../../types/pipeline';
import type { ColumnarTable, ColumnVector } from './types';

/**
 * Projects row-oriented objects into compact columnar typed arrays
 * (Float64Array for numbers, Uint8Array for booleans, dictionary-encoded Int32Array for strings/dates).
 */
export function toColumnarTable(columns: ColumnSchema[], rows: DataRow[]): ColumnarTable {
  const n = rows.length;
  const vectors = new Map<string, ColumnVector>();

  for (const col of columns) {
    const colName = col.name;

    if (col.type === 'number') {
      const values = new Float64Array(n);
      const nulls = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        const v = rows[i][colName];
        if (typeof v === 'number' && Number.isFinite(v)) {
          values[i] = v;
        } else if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) {
          values[i] = Number(v);
        } else {
          values[i] = Number.NaN;
          nulls[i] = 1;
        }
      }
      vectors.set(colName, { kind: 'number', name: colName, values, nulls });
      continue;
    }

    if (col.type === 'boolean') {
      const values = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        const v = rows[i][colName];
        if (v === true || v === 'true' || v === 1) {
          values[i] = 1;
        } else if (v === false || v === 'false' || v === 0) {
          values[i] = 0;
        } else {
          values[i] = 2;
        }
      }
      vectors.set(colName, { kind: 'boolean', name: colName, values });
      continue;
    }

    const dict: string[] = [];
    const dictMap = new Map<string, number>();
    const codes = new Int32Array(n);

    for (let i = 0; i < n; i++) {
      const v = rows[i][colName];
      if (v === null || v === undefined) {
        codes[i] = -1;
      } else {
        const str = String(v);
        let code = dictMap.get(str);
        if (code === undefined) {
          code = dict.length;
          dict.push(str);
          dictMap.set(str, code);
        }
        codes[i] = code;
      }
    }

    vectors.set(colName, {
      kind: 'string',
      name: colName,
      type: col.type === 'date' ? 'date' : 'string',
      dict,
      codes,
    });
  }

  return {
    rowCount: n,
    columns: columns.map((c) => ({ ...c })),
    vectors,
  };
}

export function takeRowIndices(rows: DataRow[], indices: Int32Array): DataRow[] {
  const out = new Array<DataRow>(indices.length);
  for (let i = 0; i < indices.length; i++) {
    out[i] = rows[indices[i]];
  }
  return out;
}
