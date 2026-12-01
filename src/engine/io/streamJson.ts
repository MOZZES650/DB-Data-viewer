import { normalizeObjectToRow, type StreamCollector } from './types';

export class JsonArrayStreamScanner {
  private buffer = '';
  private cursor = 0;
  private depth = 0;
  private inString = false;
  private escaped = false;
  private objStart = -1;

  feed(chunkText: string, collector: StreamCollector): void {
    this.buffer += chunkText;
    let lastConsumed = 0;

    while (this.cursor < this.buffer.length) {
      if (collector.rows.length >= collector.effectiveLimit) {
        collector.truncated = true;
        break;
      }
      const ch = this.buffer[this.cursor];

      if (this.depth === 0) {
        if (ch === '{') {
          this.depth = 1;
          this.objStart = this.cursor;
        }
        this.cursor++;
        continue;
      }

      if (this.escaped) {
        this.escaped = false;
        this.cursor++;
        continue;
      }

      if (this.inString) {
        if (ch === '\\') this.escaped = true;
        else if (ch === '"') this.inString = false;
        this.cursor++;
        continue;
      }

      if (ch === '"') {
        this.inString = true;
      } else if (ch === '{') {
        this.depth++;
      } else if (ch === '}') {
        this.depth--;
        if (this.depth === 0 && this.objStart !== -1) {
          const objSlice = this.buffer.slice(this.objStart, this.cursor + 1);
          const parsed = JSON.parse(objSlice);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            collector.rows.push(
              normalizeObjectToRow(
                parsed as Record<string, unknown>,
                collector.colKeySet,
                collector.colNames
              )
            );
          }
          this.objStart = -1;
          lastConsumed = this.cursor + 1;
        }
      }
      this.cursor++;
    }

    if (this.depth === 0) {
      const dropUntil = Math.max(lastConsumed, this.cursor);
      if (dropUntil > 0) {
        this.buffer = this.buffer.slice(dropUntil);
        this.cursor = 0;
      }
    } else if (this.objStart > 0) {
      this.buffer = this.buffer.slice(this.objStart);
      this.cursor -= this.objStart;
      this.objStart = 0;
    }
  }
}

export class NdjsonStreamScanner {
  private buffer = '';

  feed(chunkText: string, isFinal: boolean, collector: StreamCollector): void {
    this.buffer += chunkText;
    let start = 0;

    while (true) {
      if (collector.rows.length >= collector.effectiveLimit) {
        collector.truncated = true;
        break;
      }
      const nl = this.buffer.indexOf('\n', start);
      if (nl === -1) break;
      const line = this.buffer.slice(start, nl).trim();
      start = nl + 1;
      if (line) {
        this.appendParsedLine(line, collector);
      }
    }

    this.buffer = this.buffer.slice(start);
    if (isFinal && !collector.truncated) {
      const tail = this.buffer.trim();
      this.buffer = '';
      if (tail) {
        this.appendParsedLine(tail, collector);
      }
    }
  }

  private appendParsedLine(line: string, collector: StreamCollector): void {
    const parsed = JSON.parse(line);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (collector.rows.length >= collector.effectiveLimit) {
          collector.truncated = true;
          break;
        }
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          collector.rows.push(
            normalizeObjectToRow(
              item as Record<string, unknown>,
              collector.colKeySet,
              collector.colNames
            )
          );
        }
      }
    } else if (parsed && typeof parsed === 'object') {
      collector.rows.push(
        normalizeObjectToRow(
          parsed as Record<string, unknown>,
          collector.colKeySet,
          collector.colNames
        )
      );
    }
  }
}
