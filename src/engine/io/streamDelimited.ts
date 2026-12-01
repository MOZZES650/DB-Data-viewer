import type { DataRow } from '../../types/pipeline';
import { coerceScalar, detectDelimiter } from './parser';
import { deduplicateHeaders, type StreamCollector } from './types';

export class DelimitedStreamScanner {
  delim: ',' | '\t' | ';';
  private detectBuf = '';
  private ready = false;
  private headers: string[] | null = null;
  private currentCells: string[] = [];
  private currentField = '';
  private inQuotes = false;
  private pendingQuoteInQuotes = false;

  constructor(initialDelim: ',' | '\t' | ';') {
    this.delim = initialDelim;
  }

  feed(text: string, isFinal: boolean, collector: StreamCollector): void {
    if (!this.ready) {
      this.detectBuf += text;
      if (!this.detectBuf.includes('\n') && !isFinal) {
        return;
      }
      this.delim = detectDelimiter(this.detectBuf);
      this.ready = true;
      const buffered = this.detectBuf;
      this.detectBuf = '';
      this.processText(buffered, collector);
    } else if (text) {
      this.processText(text, collector);
    }

    if (isFinal && !collector.truncated) {
      if (this.pendingQuoteInQuotes) {
        this.inQuotes = false;
        this.pendingQuoteInQuotes = false;
      }
      if (this.currentField.length > 0 || this.currentCells.length > 0) {
        this.currentCells.push(this.currentField);
        this.pushRecord(this.currentCells, collector);
        this.currentCells = [];
        this.currentField = '';
      }
    }
  }

  private pushRecord(cells: string[], collector: StreamCollector): void {
    if (!cells.some((c) => c.trim() !== '')) return;
    if (!this.headers) {
      this.headers = deduplicateHeaders(cells);
      for (const h of this.headers) {
        if (!collector.colKeySet.has(h)) {
          collector.colKeySet.add(h);
          collector.colNames.push(h);
        }
      }
      return;
    }
    if (collector.rows.length >= collector.effectiveLimit) {
      collector.truncated = true;
      return;
    }
    const row: DataRow = {};
    for (let i = 0; i < this.headers.length; i++) {
      row[this.headers[i]] = coerceScalar(cells[i] ?? '');
    }
    collector.rows.push(row);
  }

  private processText(text: string, collector: StreamCollector): void {
    for (let i = 0; i < text.length; i++) {
      if (collector.rows.length >= collector.effectiveLimit) {
        collector.truncated = true;
        return;
      }
      const ch = text[i];

      if (this.pendingQuoteInQuotes) {
        this.pendingQuoteInQuotes = false;
        if (ch === '"') {
          this.currentField += '"';
          continue;
        }
        this.inQuotes = false;
      }

      if (this.inQuotes) {
        if (ch === '"') {
          this.pendingQuoteInQuotes = true;
        } else {
          this.currentField += ch;
        }
      } else if (ch === '"') {
        this.inQuotes = true;
      } else if (ch === this.delim) {
        this.currentCells.push(this.currentField);
        this.currentField = '';
      } else if (ch === '\r') {
        this.currentCells.push(this.currentField);
        this.pushRecord(this.currentCells, collector);
        this.currentCells = [];
        this.currentField = '';
      } else if (ch === '\n') {
        if (this.currentField.length > 0 || this.currentCells.length > 0) {
          this.currentCells.push(this.currentField);
          this.pushRecord(this.currentCells, collector);
          this.currentCells = [];
          this.currentField = '';
        }
      } else {
        this.currentField += ch;
      }
    }
  }
}
