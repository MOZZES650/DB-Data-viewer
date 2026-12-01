import { useMemo, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import { buildExportBlob, serializeExport } from '../../engine/export';
import {
  getRowKey,
  selectColumnsForExport,
  selectRowsForExport,
  type CustomColumnDef,
} from '../../engine/selection';
import type { ColumnSchema, DataRow, Dataset, ExportFormat, PipelineStep } from '../../types/pipeline';
import { ColumnScopeSection } from './export/ColumnScopeSection';
import { EXPORT_FORMATS, FormatSelector } from './export/FormatSelector';
import { RowScopeSection } from './export/RowScopeSection';

interface ExportModalProps {
  dataset: Dataset;
  steps: PipelineStep[];
  columns: ColumnSchema[];
  rows: DataRow[];
  selectedRowKeys: Set<string>;
  selectedColumnNames: Set<string>;
  initialScope?: 'all' | 'selected';
  initialColumnScope?: 'all' | 'selected';
  onToggleRow: (key: string) => void;
  onSelectAllRows: (keys: string[]) => void;
  onClearSelectedRows: () => void;
  onToggleColumn: (colName: string) => void;
  onSelectAllColumns: (colNames: string[]) => void;
  onClearSelectedColumns: () => void;
  onAddCustomRow: (row: DataRow) => void;
  onAddCustomColumn: (colDef: CustomColumnDef) => void;
  onClose: () => void;
}

export function ExportModal({
  dataset,
  steps,
  columns,
  rows,
  selectedRowKeys,
  selectedColumnNames,
  initialScope,
  initialColumnScope,
  onToggleRow,
  onSelectAllRows,
  onClearSelectedRows,
  onToggleColumn,
  onSelectAllColumns,
  onClearSelectedColumns,
  onAddCustomRow,
  onAddCustomColumn,
  onClose,
}: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>('csv');
  const [exportScope, setExportScope] = useState<'all' | 'selected'>(
    initialScope ?? (selectedRowKeys.size > 0 ? 'selected' : 'all')
  );
  const [colScope, setColScope] = useState<'all' | 'selected'>(
    initialColumnScope ?? (selectedColumnNames.size > 0 ? 'selected' : 'all')
  );
  const [showNewRow, setShowNewRow] = useState(false);
  const [showNewCol, setShowNewCol] = useState(false);
  const [filename, setFilename] = useState(
    dataset.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'export'
  );
  const [copied, setCopied] = useState(false);

  const activeMeta = EXPORT_FORMATS.find((f) => f.id === format) ?? EXPORT_FORMATS[0];

  const selectedInCurrentRows = useMemo(
    () => rows.filter((r) => selectedRowKeys.has(getRowKey(r))).length,
    [rows, selectedRowKeys]
  );

  const selectedInCurrentColumns = useMemo(
    () => columns.filter((c) => selectedColumnNames.has(c.name)).length,
    [columns, selectedColumnNames]
  );

  const exportRows = useMemo(
    () => selectRowsForExport(rows, selectedRowKeys, exportScope),
    [rows, selectedRowKeys, exportScope]
  );

  const exportColumns = useMemo(
    () => selectColumnsForExport(columns, selectedColumnNames, colScope),
    [columns, selectedColumnNames, colScope]
  );

  const previewOutput = useMemo(
    () => serializeExport(format, exportColumns, exportRows.slice(0, 16), dataset, steps),
    [format, exportColumns, exportRows, dataset, steps]
  );

  const previewLines = useMemo(() => previewOutput.split('\n').slice(0, 16).join('\n'), [previewOutput]);

  const isConfigOnlyFormat = format === 'go' || format === 'spec';

  const estimatedBytes = useMemo(() => {
    if (isConfigOnlyFormat) return previewOutput.length;
    if (exportRows.length === 0) return previewOutput.length;
    const sampleCount = Math.min(16, exportRows.length);
    return Math.round((previewOutput.length / sampleCount) * exportRows.length);
  }, [isConfigOnlyFormat, exportRows.length, previewOutput]);

  const isEmptyRows = !isConfigOnlyFormat && exportRows.length === 0;
  const isEmptyCols = !isConfigOnlyFormat && exportColumns.length === 0;
  const isEmptySelection = isEmptyRows || isEmptyCols;

  const handleCopy = async () => {
    if (isEmptySelection) return;
    try {
      const fullText = serializeExport(format, exportColumns, exportRows, dataset, steps);
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleDownload = () => {
    if (isEmptySelection) return;
    const cleanBase = filename.trim() || 'export';
    const targetName = format === 'go' ? 'pipeline.go' : `${cleanBase}.${activeMeta.ext}`;
    const blob = buildExportBlob(
      format,
      exportColumns,
      exportRows,
      dataset,
      steps,
      activeMeta.mime
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = targetName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl shadow-lg overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h2 id="export-modal-title" className="text-base font-semibold text-slate-900">
              Export Transformed View
            </h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {exportRows.length} of {rows.length} rows · {exportColumns.length} of {columns.length} columns · Ready to export
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <FormatSelector selectedFormat={format} onSelectFormat={setFormat} />

          {!isConfigOnlyFormat && (
            <RowScopeSection
              columns={columns}
              rows={rows}
              exportScope={exportScope}
              onChangeScope={setExportScope}
              selectedRowKeys={selectedRowKeys}
              selectedCount={selectedInCurrentRows}
              showNewRow={showNewRow}
              onToggleNewRow={() => {
                setShowNewRow((v) => !v);
                setShowNewCol(false);
              }}
              onCloseNewRow={() => setShowNewRow(false)}
              onToggleRow={onToggleRow}
              onSelectAllRows={onSelectAllRows}
              onClearSelectedRows={onClearSelectedRows}
              onAddCustomRow={onAddCustomRow}
            />
          )}

          {!isConfigOnlyFormat && (
            <ColumnScopeSection
              columns={columns}
              colScope={colScope}
              onChangeScope={setColScope}
              selectedColumnNames={selectedColumnNames}
              selectedCount={selectedInCurrentColumns}
              showNewCol={showNewCol}
              onToggleNewCol={() => {
                setShowNewCol((v) => !v);
                setShowNewRow(false);
              }}
              onCloseNewCol={() => setShowNewCol(false)}
              onToggleColumn={onToggleColumn}
              onSelectAllColumns={onSelectAllColumns}
              onClearSelectedColumns={onClearSelectedColumns}
              onAddCustomColumn={onAddCustomColumn}
            />
          )}

          {format !== 'go' && (
            <div>
              <label htmlFor="export-filename" className="block text-xs font-medium text-slate-700 mb-1">
                Output Filename
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="export-filename"
                  type="text"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  className="px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-cyan-600 w-64"
                />
                <span className="text-xs font-mono text-slate-500">.{activeMeta.ext}</span>
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-slate-700">
                {format === 'parquet' ? 'Parquet Binary Schema Preview' : 'Live Output Preview'}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {format === 'parquet'
                  ? `${exportRows.length.toLocaleString()} rows · Binary Snappy`
                  : `${(estimatedBytes / 1024).toFixed(1)} KB${exportRows.length > 16 && !isConfigOnlyFormat ? ' est.' : ''}`}
              </span>
            </div>
            {isEmptySelection ? (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
                {isEmptyRows && isEmptyCols
                  ? 'No rows or columns selected for export. Pick rows and columns above or create new ones.'
                  : isEmptyCols
                    ? 'No columns selected for export. Check columns in the picker above or click + New Column.'
                    : 'No rows selected for export. Check rows in the picker above or click + New Row.'}
              </div>
            ) : (
              <pre className="p-3.5 bg-slate-950 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto max-h-52 leading-relaxed">
                <code>{previewLines}</code>
              </pre>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={isEmptySelection || format === 'parquet'}
            title={
              format === 'parquet'
                ? 'Binary Parquet files are downloaded rather than copied as plain text'
                : undefined
            }
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-45 rounded-lg cursor-pointer disabled:cursor-not-allowed"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{format === 'parquet' ? 'Binary Format' : copied ? 'Copied to Clipboard' : 'Copy Output'}</span>
          </button>
          <button
            type="button"
            disabled={isEmptySelection}
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-cyan-700 hover:bg-cyan-800 disabled:opacity-45 rounded-lg cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Download {format === 'go' ? 'pipeline.go' : `.${activeMeta.ext}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
