import type { PreviewTab } from '../../types/pipeline';

interface HeaderProps {
  activeTab: PreviewTab;
  onSelectTab: (tab: PreviewTab) => void;
  onOpenImport: () => void;
  onOpenTemplates: () => void;
  onOpenExport: () => void;
}

export function Header({
  activeTab,
  onSelectTab,
  onOpenImport,
  onOpenTemplates,
  onOpenExport,
}: HeaderProps) {
  return (
    <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8 shrink-0">
      <a
        href="#top"
        onClick={(e) => {
          e.preventDefault();
          onSelectTab('grid');
        }}
        className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-700 rounded"
      >
        GoFlow
      </a>

      <nav aria-label="Primary workspace navigation" className="hidden md:flex items-center gap-6">
        <button
          type="button"
          onClick={onOpenImport}
          className="text-sm font-medium text-slate-600 hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Import Data
        </button>
        <button
          type="button"
          onClick={onOpenTemplates}
          className="text-sm font-medium text-slate-600 hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Templates
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('profile')}
          className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:underline underline-offset-4 ${
            activeTab === 'profile' ? 'text-cyan-700 underline' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Profiler
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('go')}
          className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:underline underline-offset-4 ${
            activeTab === 'go' ? 'text-cyan-700 underline' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Go CLI
        </button>
      </nav>

      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenExport}
          className="px-4 py-2 text-sm font-semibold text-white bg-cyan-700 hover:bg-cyan-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700"
        >
          Export Data
        </button>
      </div>
    </header>
  );
}
