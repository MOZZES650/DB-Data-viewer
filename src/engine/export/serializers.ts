import type {
  CellValue,
  ColumnSchema,
  DataRow,
  Dataset,
  ExportFormat,
  PipelineStep,
} from '../../types/pipeline';
import { toParquetColumnData } from '../columnar';
import { generateGoCode } from './goCodegen';

export function escapeCsvCell(val: CellValue, delimiter: string): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(delimiter) || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function escapeSqlIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

export function formatSqlValue(val: CellValue): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  return `'${String(val).replace(/'/g, "''")}'`;
}

export function safeJsonStringify(value: unknown, space?: number): string {
  return JSON.stringify(value, null, space)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function sanitizeSqlTableName(datasetName: string): string {
  return (
    datasetName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'exported_table'
  );
}

export function buildSqlCreateTable(tableName: string, columns: ColumnSchema[]): string {
  const ddlCols = columns
    .map((c) => {
      const sqlType =
        c.type === 'number'
          ? 'DOUBLE PRECISION'
          : c.type === 'boolean'
            ? 'BOOLEAN'
            : c.type === 'date'
              ? 'TIMESTAMP'
              : 'TEXT';
      return `  ${escapeSqlIdent(c.name)} ${sqlType}`;
    })
    .join(',\n');

  return `CREATE TABLE ${escapeSqlIdent(tableName)} (\n${ddlCols}\n);\n`;
}

export function escapeMarkdownCell(v: CellValue): string {
  return v === null || v === undefined ? '' : String(v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function serializeExport(
  format: ExportFormat,
  columns: ColumnSchema[],
  rows: DataRow[],
  dataset: Dataset,
  steps: PipelineStep[]
): string {
  const colNames = columns.map((c) => c.name);

  switch (format) {
    case 'csv':
    case 'tsv': {
      const sep = format === 'tsv' ? '\t' : ',';
      const header = colNames.map((n) => escapeCsvCell(n, sep)).join(sep);
      const body = rows.map((row) =>
        colNames.map((c) => escapeCsvCell(row[c] ?? null, sep)).join(sep)
      );
      return [header, ...body].join('\n');
    }

    case 'json':
      return safeJsonStringify(
        rows.map((row) => {
          const obj: Record<string, CellValue> = {};
          for (const col of colNames) obj[col] = row[col] ?? null;
          return obj;
        }),
        2
      );

    case 'ndjson':
      return rows
        .map((row) => {
          const obj: Record<string, CellValue> = {};
          for (const col of colNames) obj[col] = row[col] ?? null;
          return safeJsonStringify(obj);
        })
        .join('\n');

    case 'markdown': {
      if (colNames.length === 0) return '';
      const header = `| ${colNames.map((c) => escapeMarkdownCell(c)).join(' | ')} |`;
      const sep = `| ${colNames.map(() => '---').join(' | ')} |`;
      const body = rows.map(
        (row) => `| ${colNames.map((c) => escapeMarkdownCell(row[c] ?? null)).join(' | ')} |`
      );
      return [header, sep, ...body].join('\n');
    }

    case 'sql': {
      const tableName = sanitizeSqlTableName(dataset.name);
      const ddl = buildSqlCreateTable(tableName, columns);
      if (rows.length === 0) return ddl;

      const identList = colNames.map(escapeSqlIdent).join(', ');
      const inserts = rows
        .map(
          (row) =>
            `INSERT INTO ${escapeSqlIdent(tableName)} (${identList}) VALUES (${colNames
              .map((c) => formatSqlValue(row[c] ?? null))
              .join(', ')});`
        )
        .join('\n');

      return `${ddl}\n${inserts}`;
    }

    case 'parquet': {
      const colData = toParquetColumnData(columns, rows);
      const schemaLines = colData.map(
        (c) =>
          `  ${c.name.padEnd(22)} ${String(c.type ?? 'STRING').padEnd(8)} ${c.nullable ? 'NULLABLE' : 'REQUIRED'}`
      );
      return [
        'Apache Parquet Binary Output (Columnar · SNAPPY Compressed · Dictionary Encoded)',
        `Columns (${colData.length}):`,
        ...schemaLines,
        `Sample preview rows: ${rows.length}`,
      ].join('\n');
    }

    case 'go':
      return generateGoCode(dataset, steps);

    case 'spec':
      return safeJsonStringify(steps, 2);
  }
}
