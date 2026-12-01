import type { CellValue } from '../../types/pipeline';

type Token =
  | { type: 'number'; value: number }
  | { type: 'string'; value: string }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'comma' };

export type AstNode =
  | { kind: 'literal'; value: CellValue }
  | { kind: 'ident'; name: string }
  | { kind: 'unary'; op: string; arg: AstNode }
  | { kind: 'binary'; op: string; left: AstNode; right: AstNode }
  | { kind: 'call'; fn: string; args: AstNode[] };

export function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }

    const two = expr.slice(i, i + 2);
    if (['==', '!=', '>=', '<=', '&&', '||'].includes(two)) {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }

    if (['+', '-', '*', '/', '%', '>', '<', '!'].includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      let str = '';
      i++;
      while (i < expr.length && expr[i] !== quote) {
        if (expr[i] === '\\' && i + 1 < expr.length) {
          str += expr[i + 1];
          i += 2;
        } else {
          str += expr[i];
          i++;
        }
      }
      if (expr[i] !== quote) {
        throw new Error('Unterminated string literal');
      }
      i++;
      tokens.push({ type: 'string', value: str });
      continue;
    }

    if (/\d/.test(ch) || (ch === '.' && /\d/.test(expr[i + 1] ?? ''))) {
      let numStr = '';
      while (i < expr.length && /[\d.]/.test(expr[i])) {
        numStr += expr[i];
        i++;
      }
      const num = Number(numStr);
      if (!Number.isFinite(num)) throw new Error(`Invalid number: ${numStr}`);
      tokens.push({ type: 'number', value: num });
      continue;
    }

    if (ch === '[') {
      i++;
      let ident = '';
      while (i < expr.length && expr[i] !== ']') {
        ident += expr[i];
        i++;
      }
      if (expr[i] !== ']') throw new Error('Unterminated bracketed column name');
      i++;
      tokens.push({ type: 'ident', value: ident });
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[A-Za-z0-9_.]/.test(expr[i])) {
        ident += expr[i];
        i++;
      }
      tokens.push({ type: 'ident', value: ident });
      continue;
    }

    throw new Error(`Unexpected character "${ch}" in expression`);
  }

  return tokens;
}

export function parseExpression(expr: string): AstNode {
  const tokens = tokenize(expr);
  if (tokens.length === 0) {
    throw new Error('Expression cannot be empty');
  }
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseBinaryLeft(next: () => AstNode, ops: string[]): AstNode {
    let left = next();
    while (peek()?.type === 'op' && ops.includes((peek() as { type: 'op'; value: string }).value)) {
      const op = (consume() as { type: 'op'; value: string }).value;
      left = { kind: 'binary', op, left, right: next() };
    }
    return left;
  }

  function parseOr(): AstNode {
    return parseBinaryLeft(parseAnd, ['||']);
  }

  function parseAnd(): AstNode {
    return parseBinaryLeft(parseEq, ['&&']);
  }

  function parseEq(): AstNode {
    return parseBinaryLeft(parseRel, ['==', '!=']);
  }

  function parseRel(): AstNode {
    return parseBinaryLeft(parseAdd, ['>', '>=', '<', '<=']);
  }

  function parseAdd(): AstNode {
    return parseBinaryLeft(parseMul, ['+', '-']);
  }

  function parseMul(): AstNode {
    return parseBinaryLeft(parseUnary, ['*', '/', '%']);
  }

  function parseUnary(): AstNode {
    const t = peek();
    if (t?.type === 'op' && (t.value === '-' || t.value === '!')) {
      consume();
      return { kind: 'unary', op: t.value, arg: parseUnary() };
    }
    return parsePrimary();
  }

  function parsePrimary(): AstNode {
    const t = peek();
    if (!t) throw new Error('Unexpected end of expression');

    if (t.type === 'number' || t.type === 'string') {
      consume();
      return { kind: 'literal', value: t.value };
    }

    if (t.type === 'ident') {
      consume();
      if (peek()?.type === 'paren' && (peek() as { type: 'paren'; value: string }).value === '(') {
        consume();
        const args: AstNode[] = [];
        if (!(peek()?.type === 'paren' && (peek() as { type: 'paren'; value: string }).value === ')')) {
          args.push(parseOr());
          while (peek()?.type === 'comma') {
            consume();
            args.push(parseOr());
          }
        }
        const close = consume();
        if (!close || close.type !== 'paren' || close.value !== ')') {
          throw new Error(`Expected closing ")" after arguments to ${t.value}`);
        }
        return { kind: 'call', fn: t.value.toUpperCase(), args };
      }
      if (t.value === 'true') return { kind: 'literal', value: true };
      if (t.value === 'false') return { kind: 'literal', value: false };
      if (t.value === 'null') return { kind: 'literal', value: null };
      return { kind: 'ident', name: t.value };
    }

    if (t.type === 'paren' && t.value === '(') {
      consume();
      const inner = parseOr();
      const close = consume();
      if (!close || close.type !== 'paren' || close.value !== ')') {
        throw new Error('Expected closing ")"');
      }
      return inner;
    }

    throw new Error('Invalid expression syntax');
  }

  const ast = parseOr();
  if (pos < tokens.length) {
    throw new Error('Unexpected trailing tokens in expression');
  }
  return ast;
}
