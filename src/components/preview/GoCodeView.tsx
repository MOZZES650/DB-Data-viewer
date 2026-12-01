import { useMemo, useState } from 'react';
import { Check, Copy, Download, Terminal } from 'lucide-react';
import { generateGoCode } from '../../engine/export';
import type { Dataset, PipelineStep } from '../../types/pipeline';

interface GoCodeViewProps {
  dataset: Dataset;
  steps: PipelineStep[];
}

export function GoCodeView({ dataset, steps }: GoCodeViewProps) {
  const [copied, setCopied] = useState(false);

  const code = useMemo(() => generateGoCode(dataset, steps), [dataset, steps]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored in restricted environments
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/x-go;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pipeline.go';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-950 text-slate-100">
      <div className="px-5 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Terminal className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-100">
              Generated Stand-Alone Go CLI (pipeline.go)
            </div>
            <div className="text-[11px] font-mono text-slate-400 truncate">
              go run pipeline.go -in data.csv -out export.csv -format csv
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{copied ? 'Copied' : 'Copy Go Source'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-cyan-700 hover:bg-cyan-600 rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download pipeline.go</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-5">
        <pre className="text-xs font-mono leading-relaxed text-slate-200 whitespace-pre">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
}
