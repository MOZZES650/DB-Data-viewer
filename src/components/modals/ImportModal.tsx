import { useRef, useState } from 'react';
import { FileSpreadsheet, Upload, X } from 'lucide-react';
import { formatByteSize, parseRawInput, streamParseFile, type StreamProgress } from '../../engine/io';
import type { Dataset } from '../../types/pipeline';

interface ImportModalProps {
  onImport: (dataset: Dataset) => void;
  onClose: () => void;
}

const SAMPLE_CSV = `id,service,region,latency_ms,status
101,checkout-api,us-east,42,ok
102,auth-edge,eu-west,19,ok
103,billing-core,us-west,184,degraded
104,search-index,ap-south,63,ok`;

export function ImportModal({ onImport, onClose }: ImportModalProps) {
  const [name, setName] = useState('Custom Dataset');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rowCap, setRowCap] = useState<number>(50_000);
  const [rawText, setRawText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [progress, setProgress] = useState<StreamProgress | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleFile = (file: File) => {
    setError(null);
    const cleanName =
      file.name
        .replace(/(\.(csv|tsv|json|ndjson|txt))?\.(gz|zst)$/i, '')
        .replace(/\.(csv|tsv|json|ndjson|parquet|pq|txt)$/i, '') || 'Uploaded Dataset';
    setName(cleanName);
    setSelectedFile(file);
    setRawText('');
    setRowCap(file.size > 15 * 1024 * 1024 ? 50_000 : 0);
  };

  const handleCancelOrClose = () => {
    abortRef.current?.abort();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isStreaming) return;
    setError(null);

    if (selectedFile) {
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);
      setProgress({ bytesRead: 0, totalBytes: selectedFile.size, rowsParsed: 0 });

      const res = await streamParseFile(selectedFile, {
        name: name.trim() || 'Imported Dataset',
        maxRows: rowCap,
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });

      setIsStreaming(false);
      abortRef.current = null;

      if (res.aborted) return;
      if (res.error || !res.dataset) {
        setError(res.error ?? 'Failed to parse file stream.');
        return;
      }
      onImport(res.dataset);
      onClose();
      return;
    }

    const res = parseRawInput(rawText, name.trim() || 'Imported Dataset');
    if (res.error || !res.dataset) {
      setError(res.error ?? 'Failed to parse input.');
      return;
    }
    onImport(res.dataset);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl shadow-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="import-modal-title" className="text-base font-semibold text-slate-900">
            Import CSV, TSV, JSON, NDJSON, or Parquet
          </h2>
          <button
            type="button"
            onClick={handleCancelOrClose}
            aria-label="Close import dialog"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          <div>
            <label htmlFor="import-name" className="block text-xs font-medium text-slate-700 mb-1">
              Dataset Name
            </label>
            <input
              id="import-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isStreaming}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-cyan-600 disabled:bg-slate-50"
            />
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFile(file);
            }}
            className={`border-2 border-dashed rounded-lg p-5 text-center transition-colors ${
              isDraggingFile ? 'border-cyan-600 bg-cyan-50' : 'border-slate-300 bg-slate-50'
            }`}
          >
            {selectedFile ? (
              <div className="space-y-3 text-left">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileSpreadsheet className="w-5 h-5 text-cyan-700 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {selectedFile.name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {formatByteSize(selectedFile.size)} ·{' '}
                        {/\.(parquet|pq)$/i.test(selectedFile.name)
                          ? 'Byte-range lazy Parquet scan (reads only requested row groups)'
                          : 'Stream-parsed in chunks (zero raw text copy)'}
                      </div>
                    </div>
                  </div>
                  {!isStreaming && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        if (fileRef.current) fileRef.current.value = '';
                      }}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800 shrink-0 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                  <label htmlFor="import-row-cap" className="text-xs font-medium text-slate-700">
                    In-Browser Row Budget
                  </label>
                  <select
                    id="import-row-cap"
                    value={rowCap}
                    disabled={isStreaming}
                    onChange={(e) => setRowCap(Number(e.target.value))}
                    className="px-2.5 py-1 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-cyan-600"
                  >
                    <option value={10000}>First 10,000 rows (Fastest)</option>
                    <option value={50000}>First 50,000 rows (Recommended for large files)</option>
                    <option value={200000}>First 200,000 rows (High memory)</option>
                    <option value={0}>All rows (Best for files under 50 MB)</option>
                  </select>
                </div>

                {selectedFile.size > 100 * 1024 * 1024 && rowCap === 0 && (
                  <p className="text-[11px] text-amber-700 font-medium">
                    Files over 100 MB can exhaust browser tab memory if loaded in full. Keeping a row cap streams only the leading slice safely.
                  </p>
                )}

                {isStreaming && progress && (
                  <div className="space-y-1 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600">
                      <span>Streaming {progress.rowsParsed.toLocaleString()} rows...</span>
                      <span>
                        {formatByteSize(progress.bytesRead)} / {formatByteSize(progress.totalBytes)}
                      </span>
                    </div>
                    <progress
                      aria-label="File streaming progress"
                      value={progress.bytesRead}
                      max={Math.max(1, progress.totalBytes)}
                      className="w-full h-1.5 accent-cyan-700 rounded-full overflow-hidden"
                    />
                  </div>
                )}
              </div>
            ) : (
              <>
                <Upload className="w-5 h-5 text-cyan-700 mx-auto mb-2" aria-hidden="true" />
                <p className="text-xs text-slate-600">
                  Drag and drop a <code>.csv</code>, <code>.tsv</code>, <code>.json</code>,{' '}
                  <code>.ndjson</code>, <code>.parquet</code>, <code>.gz</code>, or{' '}
                  <code>.zst</code> file here, or{' '}
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="font-semibold text-cyan-700 hover:underline cursor-pointer"
                  >
                    browse files
                  </button>
                </p>
              </>
            )}
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.tsv,.json,.ndjson,.parquet,.pq,.txt,.gz,.zst"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
          </div>

          {!selectedFile && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="import-raw" className="text-xs font-medium text-slate-700">
                  Or Paste Raw Data
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setRawText(SAMPLE_CSV);
                    setError(null);
                  }}
                  className="text-xs font-medium text-cyan-700 hover:underline cursor-pointer"
                >
                  Load Sample CSV
                </button>
              </div>
              <textarea
                id="import-raw"
                rows={7}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setError(null);
                }}
                placeholder="Paste CSV rows or JSON array of objects..."
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-cyan-600"
              />
            </div>
          )}

          {error && (
            <div role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleCancelOrClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isStreaming}
              className="px-4 py-2 text-xs font-semibold text-white bg-cyan-700 hover:bg-cyan-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              {isStreaming ? 'Streaming...' : 'Import & Preview'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
