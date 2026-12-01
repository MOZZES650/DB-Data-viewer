import { parquetWriteBuffer } from 'hyparquet-writer';
import type {
  CellValue,
  ColumnSchema,
  DataRow,
  Dataset,
  ExportFormat,
  PipelineStep,
} from '../../types/pipeline';
import { toParquetColumnData } from '../columnar';
import {
  buildSqlCreateTable,
  escapeCsvCell,
  escapeMarkdownCell,
  escapeSqlIdent,
  formatSqlValue,
  safeJsonStringify,
  sanitizeSqlTableName,
  serializeExport,
} from './serializers';

const EXPORT_CHUNK_ROWS = 2000;

export function buildExportBlob(
  format: ExportFormat,
  columns: ColumnSchema[],
  rows: DataRow[],
  dataset: Dataset,
  steps: PipelineStep[],
  mime: string
): Blob {
  if (format === 'parquet') {
    const columnData = toParquetColumnData(columns, rows);
    const buf = parquetWriteBuffer({ columnData });
    return new Blob([buf], { type: mime });
  }

  if (format === 'go' || format === 'spec' || rows.length <= EXPORT_CHUNK_ROWS) {
    return new Blob([serializeExport(format, columns, rows, dataset, steps)], { type: mime });
  }

  const colNames = columns.map((c) => c.name);
  const parts: string[] = [];

  if (format === 'csv' || format === 'tsv') {
    const sep = format === 'tsv' ? '\t' : ',';
    parts.push(colNames.map((n) => escapeCsvCell(n, sep)).join(sep));
    for (let i = 0; i < rows.length; i += EXPORT_CHUNK_ROWS) {
      const end = Math.min(rows.length, i + EXPORT_CHUNK_ROWS);
      const lines: string[] = [];
      for (let r = i; r < end; r++) {
        lines.push(colNames.map((c) => escapeCsvCell(rows[r][c] ?? null, sep)).join(sep));
      }
      parts.push(`\n${lines.join('\n')}`);
    }
    return new Blob(parts, { type: mime });
  }

  if (format === 'ndjson') {
    for (let i = 0; i < rows.length; i += EXPORT_CHUNK_ROWS) {
      const end = Math.min(rows.length, i + EXPORT_CHUNK_ROWS);
      const lines: string[] = [];
      for (let r = i; r < end; r++) {
        const obj: Record<string, CellValue> = {};
        for (const col of colNames) obj[col] = rows[r][col] ?? null;
        lines.push(safeJsonStringify(obj));
      }
      parts.push((i > 0 ? '\n' : '') + lines.join('\n'));
    }
    return new Blob(parts, { type: mime });
  }

  if (format === 'json') {
    parts.push('[\n');
    for (let i = 0; i < rows.length; i += EXPORT_CHUNK_ROWS) {
      const end = Math.min(rows.length, i + EXPORT_CHUNK_ROWS);
      const items: string[] = [];
      for (let r = i; r < end; r++) {
        const obj: Record<string, CellValue> = {};
        for (const col of colNames) obj[col] = rows[r][col] ?? null;
        items.push(
          safeJsonStringify(obj, 2)
            .split('\n')
            .map((line) => `  ${line}`)
            .join('\n')
        );
      }
      parts.push((i > 0 ? ',\n' : '') + items.join(',\n'));
    }
    parts.push('\n]');
    return new Blob(parts, { type: mime });
  }

  if (format === 'markdown') {
    if (colNames.length === 0) return new Blob([''], { type: mime });
    parts.push(`| ${colNames.map((c) => escapeMarkdownCell(c)).join(' | ')} |\n`);
    parts.push(`| ${colNames.map(() => '---').join(' | ')} |`);
    for (let i = 0; i < rows.length; i += EXPORT_CHUNK_ROWS) {
      const end = Math.min(rows.length, i + EXPORT_CHUNK_ROWS);
      const lines: string[] = [];
      for (let r = i; r < end; r++) {
        lines.push(
          `| ${colNames.map((c) => escapeMarkdownCell(rows[r][c] ?? null)).join(' | ')} |`
        );
      }
      parts.push(`\n${lines.join('\n')}`);
    }
    return new Blob(parts, { type: mime });
  }

  const tableName = sanitizeSqlTableName(dataset.name);
  parts.push(buildSqlCreateTable(tableName, columns));
  const identList = colNames.map(escapeSqlIdent).join(', ');
  for (let i = 0; i < rows.length; i += EXPORT_CHUNK_ROWS) {
    const end = Math.min(rows.length, i + EXPORT_CHUNK_ROWS);
    const lines: string[] = [];
    for (let r = i; r < end; r++) {
      lines.push(
        `INSERT INTO ${escapeSqlIdent(tableName)} (${identList}) VALUES (${colNames
          .map((c) => formatSqlValue(rows[r][c] ?? null))
          .join(', ')});`
      );
    }
    parts.push(`\n${lines.join('\n')}`);
  }
  return new Blob(parts, { type: mime });
}
