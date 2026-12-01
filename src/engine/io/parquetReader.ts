import { parquetMetadataAsync, parquetReadObjects, type AsyncBuffer } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';
import type { DataRow } from '../../types/pipeline';
import { inferSchema } from './parser';
import {
  formatByteSize,
  normalizeObjectToRow,
  type StreamParseOptions,
  type StreamParseResult,
} from './types';

export function asyncBufferFromBlob(blob: Blob): AsyncBuffer {
  return {
    byteLength: blob.size,
    slice(start: number, end?: number) {
      return blob.slice(start, end).arrayBuffer();
    },
  };
}

export async function streamParseParquetBuffer(
  buffer: AsyncBuffer,
  options: StreamParseOptions = {}
): Promise<StreamParseResult> {
  const {
    name = 'Parquet Dataset',
    id = `parquet-${Date.now()}`,
    maxRows = 50_000,
    totalBytes = buffer.byteLength,
    onProgress,
    signal,
  } = options;

  try {
    if (signal?.aborted) return { aborted: true };

    onProgress?.({
      bytesRead: Math.min(totalBytes, 4096),
      totalBytes,
      rowsParsed: 0,
    });

    const metadata = await parquetMetadataAsync(buffer);
    if (signal?.aborted) return { aborted: true };

    const totalFileRows = Number(metadata.num_rows ?? 0);
    if (totalFileRows === 0) {
      return { error: 'Parquet file contains 0 rows.' };
    }

    const effectiveLimit = maxRows > 0 ? maxRows : totalFileRows;
    const rowEnd = Math.min(totalFileRows, effectiveLimit);
    const truncated = rowEnd < totalFileRows;

    const rawRows = await parquetReadObjects({
      file: buffer,
      compressors,
      rowStart: 0,
      rowEnd,
    });

    if (signal?.aborted) return { aborted: true };

    const colNames: string[] = [];
    const colKeySet = new Set<string>();
    const rows: DataRow[] = new Array(rawRows.length);

    for (let i = 0; i < rawRows.length; i++) {
      rows[i] = normalizeObjectToRow(rawRows[i] as Record<string, unknown>, colKeySet, colNames);
    }

    const approxBytesRead = truncated
      ? Math.max(4096, Math.round((totalBytes * rowEnd) / Math.max(1, totalFileRows)))
      : totalBytes;

    onProgress?.({
      bytesRead: approxBytesRead,
      totalBytes,
      rowsParsed: rows.length,
    });

    const columns = inferSchema(colNames, rows.slice(0, 200));
    const sizeText = totalBytes > 0 ? ` (${formatByteSize(totalBytes)})` : '';
    const countLabel = truncated
      ? `${rows.length.toLocaleString()} of ${totalFileRows.toLocaleString()} rows [lazy row-group slice]`
      : `${rows.length.toLocaleString()} rows`;

    return {
      dataset: {
        id,
        name,
        description: `${countLabel} imported from PARQUET${sizeText}`,
        sourceFormat: 'parquet',
        columns,
        rows,
        truncated,
        bytesRead: approxBytesRead,
        totalBytes,
      },
    };
  } catch (err) {
    if (signal?.aborted) return { aborted: true };
    return {
      error: `Failed to read Parquet file: ${err instanceof Error ? err.message : 'parse error'}`,
    };
  }
}
