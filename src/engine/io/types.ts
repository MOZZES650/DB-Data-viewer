import type { CellValue, DataRow, Dataset } from '../../types/pipeline';

export interface StreamProgress {
  bytesRead: number;
  totalBytes: number;
  rowsParsed: number;
}

export interface StreamParseOptions {
  name?: string;
  id?: string;
  maxRows?: number;
  totalBytes?: number;
  fileName?: string;
  onProgress?: (progress: StreamProgress) => void;
  signal?: AbortSignal;
}

export interface StreamParseResult {
  dataset?: Dataset;
  error?: string;
  aborted?: boolean;
}

export interface StreamCollector {
  rows: DataRow[];
  colNames: string[];
  colKeySet: Set<string>;
  effectiveLimit: number;
  truncated: boolean;
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function normalizeCellValue(val: unknown): CellValue {
  if (val === undefined || val === null) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'boolean' || typeof val === 'string') return val;
  if (typeof val === 'bigint') {
    const abs = val < 0n ? -val : val;
    return abs <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(val) : val.toString();
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString();
  }
  if (val instanceof Uint8Array) {
    return new TextDecoder().decode(val);
  }
  return JSON.stringify(val, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
}

export function normalizeObjectToRow(
  obj: Record<string, unknown>,
  keySet: Set<string>,
  colNames: string[]
): DataRow {
  const row: DataRow = {};
  for (const [k, val] of Object.entries(obj)) {
    if (!keySet.has(k)) {
      keySet.add(k);
      colNames.push(k);
    }
    row[k] = normalizeCellValue(val);
  }
  return row;
}

export function deduplicateHeaders(rawHeaders: string[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((raw, idx) => {
    const clean = raw.trim() || `column_${idx + 1}`;
    const count = seen.get(clean) ?? 0;
    seen.set(clean, count + 1);
    return count === 0 ? clean : `${clean}_${count + 1}`;
  });
}

export function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
