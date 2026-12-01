import type { CellValue, ColumnSchema, ColumnType, DataRow } from '../../types/pipeline';
import { evaluateAst, parseExpression } from '../execution';

export interface CustomColumnDef {
  schema: ColumnSchema;
  mode: 'value' | 'expression';
  defaultValue: CellValue;
  expression?: string;
}

export function coerceCellByType(raw: string, type: ColumnType): CellValue {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed.toLowerCase() === 'null') return null;
  if (type === 'number') {
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : trimmed;
  }
  if (type === 'boolean') {
    if (trimmed.toLowerCase() === 'true') return true;
    if (trimmed.toLowerCase() === 'false') return false;
    return trimmed;
  }
  return trimmed;
}

export function validateCustomColumnInput(
  name: string,
  existingColumns: ColumnSchema[],
  mode: 'value' | 'expression',
  type: ColumnType,
  rawValue: string,
  expression: string
): string | null {
  const clean = name.trim();
  if (!clean) return 'Column name is required.';
  if (!/^[A-Za-z_][A-Za-z0-9_ ]*$/.test(clean)) {
    return 'Column name must start with a letter or underscore.';
  }
  if (existingColumns.some((c) => c.name.toLowerCase() === clean.toLowerCase())) {
    return `Column "${clean}" already exists.`;
  }
  if (mode === 'value') {
    const trimmed = rawValue.trim();
    if (type === 'number' && trimmed !== '' && trimmed.toLowerCase() !== 'null') {
      if (!Number.isFinite(Number(trimmed))) {
        return 'Default value must be a valid number.';
      }
    }
  } else {
    if (!expression.trim()) return 'Expression is required.';
    try {
      parseExpression(expression.trim());
    } catch (err) {
      return err instanceof Error ? err.message : 'Invalid expression syntax.';
    }
  }
  return null;
}

export function applyCustomColumns(
  columns: ColumnSchema[],
  rows: DataRow[],
  customColumns: CustomColumnDef[]
): { columns: ColumnSchema[]; rows: DataRow[] } {
  if (customColumns.length === 0) return { columns, rows };

  const existingNames = new Set(columns.map((c) => c.name));
  const activeCustom = customColumns.filter((cc) => !existingNames.has(cc.schema.name));
  if (activeCustom.length === 0) return { columns, rows };

  const compiledAsts = new Map<string, ReturnType<typeof parseExpression> | null>();
  for (const cc of activeCustom) {
    if (cc.mode === 'expression' && cc.expression) {
      try {
        compiledAsts.set(cc.schema.name, parseExpression(cc.expression));
      } catch {
        compiledAsts.set(cc.schema.name, null);
      }
    }
  }

  const nextColumns = [...columns, ...activeCustom.map((cc) => cc.schema)];
  const nextRows = rows.map((row) => {
    const copy: DataRow = { ...row };
    for (const cc of activeCustom) {
      if (Object.prototype.hasOwnProperty.call(copy, cc.schema.name)) continue;
      if (cc.mode === 'expression') {
        const ast = compiledAsts.get(cc.schema.name);
        copy[cc.schema.name] = ast ? evaluateAst(ast, copy) : null;
      } else {
        copy[cc.schema.name] = cc.defaultValue;
      }
    }
    return copy;
  });

  return { columns: nextColumns, rows: nextRows };
}

export function selectColumnsForExport(
  columns: ColumnSchema[],
  selectedNames: Set<string>,
  mode: 'all' | 'selected'
): ColumnSchema[] {
  if (mode === 'all') return columns;
  return columns.filter((col) => selectedNames.has(col.name));
}
