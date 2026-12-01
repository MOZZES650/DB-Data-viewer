import type { ColumnSchema } from '../../types/pipeline';

export type ColumnVector =
  | {
      kind: 'number';
      name: string;
      values: Float64Array;
      nulls: Uint8Array;
    }
  | {
      kind: 'boolean';
      name: string;
      /** 0 = false, 1 = true, 2 = null */
      values: Uint8Array;
    }
  | {
      kind: 'string';
      name: string;
      type: 'string' | 'date';
      /** Dictionary of unique strings; code -1 means null */
      dict: string[];
      codes: Int32Array;
    };

export interface ColumnarTable {
  rowCount: number;
  columns: ColumnSchema[];
  vectors: Map<string, ColumnVector>;
}
