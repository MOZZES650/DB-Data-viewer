import type { CellValue, DataRow } from '../../types/pipeline';
import type { AstNode } from './exprAst';

function toNum(v: CellValue): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const n = Number(v);
    return Number.isFinite(n) ? n : NaN;
  }
  return 0;
}

function toBool(v: CellValue): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') return v.length > 0 && v.toLowerCase() !== 'false';
  return false;
}

export function evaluateAst(ast: AstNode, row: DataRow): CellValue {
  switch (ast.kind) {
    case 'literal':
      return ast.value;
    case 'ident':
      return row[ast.name] ?? null;
    case 'unary': {
      const val = evaluateAst(ast.arg, row);
      if (ast.op === '!') return !toBool(val);
      const num = toNum(val);
      return Number.isFinite(num) ? -num : null;
    }
    case 'binary': {
      if (ast.op === '&&') return toBool(evaluateAst(ast.left, row)) && toBool(evaluateAst(ast.right, row));
      if (ast.op === '||') return toBool(evaluateAst(ast.left, row)) || toBool(evaluateAst(ast.right, row));

      const left = evaluateAst(ast.left, row);
      const right = evaluateAst(ast.right, row);

      switch (ast.op) {
        case '+':
          if (typeof left === 'string' || typeof right === 'string') {
            return `${left ?? ''}${right ?? ''}`;
          }
          return toNum(left) + toNum(right);
        case '-':
          return toNum(left) - toNum(right);
        case '*':
          return toNum(left) * toNum(right);
        case '/': {
          const denom = toNum(right);
          if (denom === 0 || Number.isNaN(denom)) return null;
          return toNum(left) / denom;
        }
        case '%': {
          const denom = toNum(right);
          if (denom === 0 || Number.isNaN(denom)) return null;
          return toNum(left) % denom;
        }
        case '==':
          return left === right || String(left ?? '') === String(right ?? '');
        case '!=':
          return left !== right && String(left ?? '') !== String(right ?? '');
        case '>':
          return typeof left === 'number' && typeof right === 'number'
            ? left > right
            : String(left ?? '') > String(right ?? '');
        case '>=':
          return typeof left === 'number' && typeof right === 'number'
            ? left >= right
            : String(left ?? '') >= String(right ?? '');
        case '<':
          return typeof left === 'number' && typeof right === 'number'
            ? left < right
            : String(left ?? '') < String(right ?? '');
        case '<=':
          return typeof left === 'number' && typeof right === 'number'
            ? left <= right
            : String(left ?? '') <= String(right ?? '');
        default:
          return null;
      }
    }
    case 'call': {
      const vals = ast.args.map((a) => evaluateAst(a, row));
      switch (ast.fn) {
        case 'UPPER':
          return vals[0] === null ? null : String(vals[0]).toUpperCase();
        case 'LOWER':
          return vals[0] === null ? null : String(vals[0]).toLowerCase();
        case 'TRIM':
          return vals[0] === null ? null : String(vals[0]).trim();
        case 'LEN':
          return vals[0] === null ? 0 : String(vals[0]).length;
        case 'ABS': {
          const n = toNum(vals[0] ?? null);
          return Number.isFinite(n) ? Math.abs(n) : null;
        }
        case 'ROUND': {
          const n = toNum(vals[0] ?? null);
          const digits = vals[1] !== undefined ? Math.max(0, Math.min(6, Math.round(toNum(vals[1])))) : 0;
          if (!Number.isFinite(n)) return null;
          const factor = 10 ** digits;
          return Math.round(n * factor) / factor;
        }
        case 'COALESCE':
          return vals.find((v) => v !== null && v !== '') ?? null;
        case 'CONCAT':
          return vals.map((v) => (v === null ? '' : String(v))).join('');
        case 'IF':
          return toBool(vals[0] ?? null) ? (vals[1] ?? null) : (vals[2] ?? null);
        case 'SUBSTR': {
          if (vals[0] === null) return null;
          const str = String(vals[0]);
          const start = Math.max(0, Math.trunc(toNum(vals[1] ?? 0)));
          const len = vals[2] !== undefined ? Math.max(0, Math.trunc(toNum(vals[2]))) : undefined;
          return len !== undefined ? str.slice(start, start + len) : str.slice(start);
        }
        default:
          throw new Error(`Unknown function: ${ast.fn}`);
      }
    }
  }
}
