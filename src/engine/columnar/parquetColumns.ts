import type { ColumnSource } from 'hyparquet-writer';
import type { ColumnSchema, DataRow } from '../../types/pipeline';

/**
 * Converts DataRow[] into ColumnSource[] ready for hyparquet-writer's parquetWriteBuffer.
 */
export function toParquetColumnData(columns: ColumnSchema[], rows: DataRow[]): ColumnSource[] {
  const n = rows.length;
  return columns.map((col) => {
    if (col.type === 'number') {
      let hasNull = false;
      let allInt32 = true;
      const arr: (number | null)[] = new Array(n);

      for (let i = 0; i < n; i++) {
        const raw = rows[i][col.name];
        if (raw === null || raw === undefined || raw === '') {
          arr[i] = null;
          hasNull = true;
        } else {
          const num = typeof raw === 'number' ? raw : Number(raw);
          if (!Number.isFinite(num)) {
            arr[i] = null;
            hasNull = true;
          } else {
            arr[i] = num;
            if (
              allInt32 &&
              (!Number.isInteger(num) || num < -2147483648 || num > 2147483647)
            ) {
              allInt32 = false;
            }
          }
        }
      }

      if (!hasNull) {
        if (allInt32) {
          const typed = new Int32Array(n);
          for (let i = 0; i < n; i++) typed[i] = arr[i] as number;
          return { name: col.name, data: typed, type: 'INT32', nullable: false };
        }
        const typed = new Float64Array(n);
        for (let i = 0; i < n; i++) typed[i] = arr[i] as number;
        return { name: col.name, data: typed, type: 'DOUBLE', nullable: false };
      }

      return {
        name: col.name,
        data: arr,
        type: allInt32 ? 'INT32' : 'DOUBLE',
        nullable: true,
      };
    }

    if (col.type === 'boolean') {
      const data: (boolean | null)[] = new Array(n);
      let hasNull = false;
      for (let i = 0; i < n; i++) {
        const raw = rows[i][col.name];
        if (raw === null || raw === undefined || raw === '') {
          data[i] = null;
          hasNull = true;
        } else {
          data[i] = Boolean(raw === true || raw === 'true' || raw === 1);
        }
      }
      return { name: col.name, data, type: 'BOOLEAN', nullable: hasNull };
    }

    const data: (string | null)[] = new Array(n);
    let hasNull = false;
    for (let i = 0; i < n; i++) {
      const raw = rows[i][col.name];
      if (raw === null || raw === undefined) {
        data[i] = null;
        hasNull = true;
      } else {
        data[i] = String(raw);
      }
    }
    return { name: col.name, data, type: 'STRING', nullable: hasNull };
  });
}
