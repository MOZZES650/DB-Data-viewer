import type { CellValue, ColumnSchema, ColumnType, DataRow, Dataset } from '../../types/pipeline';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?$/;

export function coerceScalar(raw: string): CellValue {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'nil') {
    return null;
  }
  const lower = trimmed.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }
  return trimmed;
}

export function inferColumnType(values: CellValue[]): ColumnType {
  const nonNull = values.filter((v) => v !== null && v !== '');
  if (nonNull.length === 0) return 'string';

  let allNumber = true;
  let allBool = true;
  let allDate = true;

  for (const val of nonNull) {
    if (typeof val === 'number') {
      allBool = false;
      allDate = false;
    } else if (typeof val === 'boolean') {
      allNumber = false;
      allDate = false;
    } else if (typeof val === 'string') {
      allNumber = false;
      allBool = false;
      if (!ISO_DATE_RE.test(val.trim())) {
        allDate = false;
      }
    }
  }

  if (allNumber) return 'number';
  if (allBool) return 'boolean';
  if (allDate) return 'date';
  return 'string';
}

export function inferSchema(columnNames: string[], rows: DataRow[]): ColumnSchema[] {
  return columnNames.map((name) => {
    const sample = rows.slice(0, 200).map((r) => r[name] ?? null);
    return {
      name,
      type: inferColumnType(sample),
    };
  });
}

export function detectDelimiter(text: string): ',' | '\t' | ';' {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '';
  const counts = {
    ',': (firstLine.match(/,/g) ?? []).length,
    '\t': (firstLine.match(/\t/g) ?? []).length,
    ';': (firstLine.match(/;/g) ?? []).length,
  };
  if (counts['\t'] > counts[','] && counts['\t'] >= counts[';']) return '\t';
  if (counts[';'] > counts[',']) return ';';
  return ',';
}

export function parseDelimitedRows(text: string, delimiter?: ',' | '\t' | ';'): string[][] {
  const sep = delimiter ?? detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

export interface ParseResult {
  dataset?: Dataset;
  error?: string;
}

export function parseRawInput(
  rawText: string,
  name = 'Imported Dataset',
  id = `custom-${Date.now()}`
): ParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { error: 'Input is empty. Paste CSV, TSV, JSON, or NDJSON data.' };
  }

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      let objects: Record<string, unknown>[];
      let format: 'json' | 'ndjson' = 'json';
      if (trimmed.startsWith('[')) {
        const parsed = JSON.parse(trimmed);
        if (!Array.isArray(parsed)) {
          return { error: 'JSON root must be an array of objects.' };
        }
        objects = parsed.filter(
          (item): item is Record<string, unknown> =>
            !!item && typeof item === 'object' && !Array.isArray(item)
        );
      } else {
        const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length === 1) {
          const single = JSON.parse(lines[0]);
          if (Array.isArray(single)) {
            objects = single;
          } else if (single && typeof single === 'object') {
            objects = [single as Record<string, unknown>];
          } else {
            return { error: 'JSON object root expected.' };
          }
        } else {
          format = 'ndjson';
          objects = lines.map((line) => JSON.parse(line));
        }
      }

      if (objects.length === 0) {
        return { error: 'No object records found in JSON input.' };
      }

      const keySet = new Set<string>();
      for (const obj of objects) {
        Object.keys(obj).forEach((k) => keySet.add(k));
      }
      const colNames = Array.from(keySet);
      const rows: DataRow[] = objects.map((obj) => {
        const row: DataRow = {};
        for (const col of colNames) {
          const val = obj[col];
          if (val === undefined || val === null) {
            row[col] = null;
          } else if (typeof val === 'number' || typeof val === 'boolean' || typeof val === 'string') {
            row[col] = val;
          } else {
            row[col] = JSON.stringify(val);
          }
        }
        return row;
      });

      const columns = inferSchema(colNames, rows);
      return {
        dataset: {
          id,
          name,
          description: `${rows.length} rows imported from ${format.toUpperCase()}`,
          sourceFormat: format,
          columns,
          rows,
        },
      };
    } catch (err) {
      return {
        error: `Invalid JSON format: ${err instanceof Error ? err.message : 'parse error'}`,
      };
    }
  }

  const sep = detectDelimiter(trimmed);
  const matrix = parseDelimitedRows(trimmed, sep);
  if (matrix.length < 2) {
    return {
      error: 'Delimited input needs at least a header row and one data row.',
    };
  }

  const rawHeaders = matrix[0].map((h, idx) => {
    const clean = h.trim();
    return clean || `column_${idx + 1}`;
  });

  const seen = new Map<string, number>();
  const headers = rawHeaders.map((h) => {
    const count = seen.get(h) ?? 0;
    seen.set(h, count + 1);
    return count === 0 ? h : `${h}_${count + 1}`;
  });

  const rows: DataRow[] = matrix.slice(1).map((cells) => {
    const row: DataRow = {};
    for (let i = 0; i < headers.length; i++) {
      row[headers[i]] = coerceScalar(cells[i] ?? '');
    }
    return row;
  });

  const columns = inferSchema(headers, rows);
  return {
    dataset: {
      id,
      name,
      description: `${rows.length} rows imported from ${sep === '\t' ? 'TSV' : 'CSV'}`,
      sourceFormat: sep === '\t' ? 'tsv' : 'csv',
      columns,
      rows,
    },
  };
}
