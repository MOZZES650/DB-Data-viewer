import type { Dataset } from '../../types/pipeline';
import { wrapCompressedFileStream } from './compression';
import { inferSchema } from './parser';
import { asyncBufferFromBlob, streamParseParquetBuffer } from './parquetReader';
import { DelimitedStreamScanner } from './streamDelimited';
import { JsonArrayStreamScanner, NdjsonStreamScanner } from './streamJson';
import {
  formatByteSize,
  yieldToEventLoop,
  type StreamCollector,
  type StreamParseOptions,
  type StreamParseResult,
} from './types';

export async function streamParseFile(
  file: File,
  options: Omit<StreamParseOptions, 'totalBytes' | 'fileName'> = {}
): Promise<StreamParseResult> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.parquet') || lowerName.endsWith('.pq')) {
    return streamParseParquetBuffer(asyncBufferFromBlob(file), {
      ...options,
      totalBytes: file.size,
      fileName: file.name,
    });
  }

  const wrapped = wrapCompressedFileStream(file);
  if (wrapped.error) {
    return { error: wrapped.error };
  }

  return streamParseReadable(wrapped.readable, {
    ...options,
    totalBytes: file.size,
    fileName: wrapped.effectiveFileName,
  });
}

export async function streamParseReadable(
  stream: ReadableStream<Uint8Array>,
  options: StreamParseOptions = {}
): Promise<StreamParseResult> {
  const {
    name = 'Imported Dataset',
    id = `custom-${Date.now()}`,
    maxRows = 50_000,
    totalBytes = 0,
    fileName = '',
    onProgress,
    signal,
  } = options;

  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8');
  const collector: StreamCollector = {
    rows: [],
    colNames: [],
    colKeySet: new Set<string>(),
    effectiveLimit: maxRows > 0 ? maxRows : Number.POSITIVE_INFINITY,
    truncated: false,
  };

  type StreamMode = 'detect' | 'json-array' | 'ndjson' | 'delimited';

  let bytesRead = 0;
  const state: { mode: StreamMode } = { mode: 'detect' };
  let detectBuf = '';
  let lastYield = performance.now();

  const jsonScanner = new JsonArrayStreamScanner();
  const ndjsonScanner = new NdjsonStreamScanner();
  const delimitedScanner = new DelimitedStreamScanner(
    fileName.toLowerCase().endsWith('.tsv') ? '\t' : ','
  );

  const emitProgress = () => {
    onProgress?.({
      bytesRead,
      totalBytes,
      rowsParsed: collector.rows.length,
    });
  };

  const feedText = (text: string, isFinal: boolean) => {
    if (!text && !isFinal) return;

    if (state.mode === 'detect') {
      detectBuf += text;
      const trimmed = detectBuf.trimStart();
      if (!trimmed && !isFinal) return;
      if (!trimmed && isFinal) {
        throw new Error('Input file is empty.');
      }
      if (trimmed.startsWith('[')) {
        state.mode = 'json-array';
        const bracketIdx = trimmed.indexOf('[');
        detectBuf = '';
        jsonScanner.feed(trimmed.slice(bracketIdx + 1), collector);
        return;
      }
      if (trimmed.startsWith('{')) {
        state.mode = 'ndjson';
        detectBuf = '';
        ndjsonScanner.feed(trimmed, isFinal, collector);
        return;
      }
      state.mode = 'delimited';
      const initial = detectBuf;
      detectBuf = '';
      delimitedScanner.feed(initial, isFinal, collector);
      return;
    }

    if (state.mode === 'json-array') {
      jsonScanner.feed(text, collector);
    } else if (state.mode === 'ndjson') {
      ndjsonScanner.feed(text, isFinal, collector);
    } else {
      delimitedScanner.feed(text, isFinal, collector);
    }
  };

  try {
    while (true) {
      if (signal?.aborted) {
        await reader.cancel().catch(() => {});
        return { aborted: true };
      }

      const { done, value } = await reader.read();
      if (done) {
        feedText(decoder.decode(), true);
        break;
      }

      bytesRead += value.byteLength;
      feedText(decoder.decode(value, { stream: true }), false);

      if (collector.truncated || collector.rows.length >= collector.effectiveLimit) {
        collector.truncated = true;
        emitProgress();
        await reader.cancel().catch(() => {});
        break;
      }

      const now = performance.now();
      if (now - lastYield >= 16) {
        emitProgress();
        await yieldToEventLoop();
        lastYield = performance.now();
      }
    }

    emitProgress();

    if (collector.rows.length === 0) {
      return {
        error:
          state.mode === 'delimited'
            ? 'Delimited file needs a header row and at least one data row.'
            : 'No object records found in file.',
      };
    }

    const columns = inferSchema(collector.colNames, collector.rows.slice(0, 200));
    const sourceFormat: Dataset['sourceFormat'] =
      state.mode === 'json-array'
        ? 'json'
        : state.mode === 'ndjson'
          ? 'ndjson'
          : delimitedScanner.delim === '\t'
            ? 'tsv'
            : 'csv';

    const sizeSummary =
      totalBytes > 0
        ? collector.truncated
          ? ` (streamed ${formatByteSize(bytesRead)} of ${formatByteSize(totalBytes)})`
          : ` (${formatByteSize(totalBytes)})`
        : '';

    return {
      dataset: {
        id,
        name,
        description: `${collector.rows.length.toLocaleString()} rows${collector.truncated ? ' [preview cap]' : ''} imported from ${sourceFormat.toUpperCase()}${sizeSummary}`,
        sourceFormat,
        columns,
        rows: collector.rows,
        truncated: collector.truncated,
        bytesRead,
        totalBytes,
      },
    };
  } catch (err) {
    await reader.cancel().catch(() => {});
    if (signal?.aborted) {
      return { aborted: true };
    }
    return {
      error: `Failed to parse file: ${err instanceof Error ? err.message : 'parse error'}`,
    };
  }
}
