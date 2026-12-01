import type { ExportFormat } from '../../../types/pipeline';

export interface FormatMeta {
  id: ExportFormat;
  label: string;
  ext: string;
  mime: string;
  note: string;
}

export const EXPORT_FORMATS: FormatMeta[] = [
  { id: 'csv', label: 'CSV', ext: 'csv', mime: 'text/csv;charset=utf-8', note: 'Comma-separated RFC 4180' },
  { id: 'tsv', label: 'TSV', ext: 'tsv', mime: 'text/tab-separated-values;charset=utf-8', note: 'Tab-separated values' },
  { id: 'json', label: 'JSON', ext: 'json', mime: 'application/json;charset=utf-8', note: 'Formatted object array' },
  { id: 'ndjson', label: 'NDJSON', ext: 'ndjson', mime: 'application/x-ndjson;charset=utf-8', note: 'Newline JSON stream' },
  { id: 'parquet', label: 'Parquet', ext: 'parquet', mime: 'application/vnd.apache.parquet', note: 'Columnar Snappy binary' },
  { id: 'sql', label: 'SQL', ext: 'sql', mime: 'text/sql;charset=utf-8', note: 'DDL + INSERT statements' },
  { id: 'markdown', label: 'Markdown', ext: 'md', mime: 'text/markdown;charset=utf-8', note: 'GitHub-flavored table' },
  { id: 'go', label: 'Go CLI (.go)', ext: 'go', mime: 'text/x-go;charset=utf-8', note: 'Stand-alone Go binary' },
  { id: 'spec', label: 'Pipeline Spec', ext: 'spec.json', mime: 'application/json;charset=utf-8', note: 'Go CLI -spec recipe' },
];

interface FormatSelectorProps {
  selectedFormat: ExportFormat;
  onSelectFormat: (format: ExportFormat) => void;
}

export function FormatSelector({ selectedFormat, onSelectFormat }: FormatSelectorProps) {
  return (
    <div>
      <div className="text-xs font-medium text-slate-700 mb-2">Export Format</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {EXPORT_FORMATS.map((f) => {
          const selected = f.id === selectedFormat;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onSelectFormat(f.id)}
              className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                selected
                  ? 'border-cyan-600 bg-cyan-50 text-cyan-950'
                  : 'border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <div className="text-xs font-semibold">{f.label}</div>
              <div className="text-[11px] text-slate-500 truncate">{f.note}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
