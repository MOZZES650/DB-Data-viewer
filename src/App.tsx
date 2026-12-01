import { useState } from 'react';
import { PIPELINE_TEMPLATES } from './data';
import { useWorkbenchState } from './hooks/useWorkbenchState';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { ExportModal } from './components/modals/ExportModal';
import { ImportModal } from './components/modals/ImportModal';
import { TemplatesModal } from './components/modals/TemplatesModal';
import { PipelineCanvas } from './components/pipeline/PipelineCanvas';
import { StepConfigPanel } from './components/pipeline/StepConfigPanel';
import { PreviewViewport } from './components/preview/PreviewViewport';

export default function App() {
  const wb = useWorkbenchState();

  const [showImport, setShowImport] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [exportInitialScope, setExportInitialScope] = useState<'all' | 'selected' | undefined>(
    undefined
  );
  const [exportInitialColScope, setExportInitialColScope] = useState<
    'all' | 'selected' | undefined
  >(undefined);

  return (
    <div className="h-screen w-full flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      <Header
        activeTab={wb.activeTab}
        onSelectTab={wb.setActiveTab}
        onOpenImport={() => setShowImport(true)}
        onOpenTemplates={() => setShowTemplates(true)}
        onOpenExport={() => {
          setExportInitialScope(undefined);
          setExportInitialColScope(undefined);
          setShowExport(true);
        }}
      />

      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        <Sidebar
          datasets={wb.datasets}
          activeDatasetId={wb.activeDataset.id}
          onSelectDataset={wb.handleSelectDataset}
          onOpenImport={() => setShowImport(true)}
          onAddStep={(type) => wb.handleInsertStep(type, wb.steps.length)}
          templates={PIPELINE_TEMPLATES}
          onApplyTemplate={wb.handleApplyTemplate}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <PipelineCanvas
            dataset={wb.activeDataset}
            steps={wb.steps}
            traces={wb.execution.traces}
            finalRowCount={wb.finalRowsWithCustom.length}
            finalColCount={wb.finalColumnsWithCustom.length}
            inspectTarget={wb.inspectTarget}
            selectedStepId={wb.selectedStepId}
            onInspect={wb.setInspectTarget}
            onSelectStep={wb.setSelectedStepId}
            onInsertStep={wb.handleInsertStep}
            onMoveStep={wb.handleMoveStep}
            onToggleStep={wb.handleToggleStep}
            onRemoveStep={wb.handleRemoveStep}
            onClearPipeline={wb.handleClearPipeline}
          />

          {wb.selectedStep && (
            <StepConfigPanel
              step={wb.selectedStep}
              availableColumns={wb.selectedStepInputColumns}
              stepError={wb.execution.traces[wb.selectedStepIndex]?.error}
              onUpdate={wb.handleUpdateStep}
              onClose={() => wb.setSelectedStepId(null)}
            />
          )}

          <PreviewViewport
            dataset={wb.activeDataset}
            steps={wb.steps}
            activeTab={wb.activeTab}
            onSelectTab={wb.setActiveTab}
            columns={wb.inspectedView.columns}
            rows={wb.displayedRows}
            totalInputRows={wb.activeDataset.rows.length + wb.customRowsCount}
            totalBeforeSearch={wb.inspectedView.rows.length}
            durationMs={wb.execution.totalDurationMs}
            inspectLabel={wb.inspectedView.label}
            isInspectingIntermediate={wb.inspectedView.isIntermediate}
            onJumpToFinal={() => wb.setInspectTarget('final')}
            searchQuery={wb.searchQuery}
            onSearchChange={wb.setSearchQuery}
            quickSort={wb.quickSort}
            selectedRowKeys={wb.selectedRowKeys}
            selectedColumnNames={wb.selectedColumnNames}
            onToggleRow={wb.handleToggleRow}
            onToggleVisibleRows={wb.handleToggleVisibleRows}
            onToggleColumn={wb.handleToggleColumn}
            onClearSelection={wb.clearSelection}
            onOpenExportSelected={() => {
              setExportInitialScope(wb.selectedRowKeys.size > 0 ? 'selected' : 'all');
              setExportInitialColScope(wb.selectedColumnNames.size > 0 ? 'selected' : 'all');
              setShowExport(true);
            }}
            onAddCustomRow={wb.handleAddCustomRow}
            onAddCustomColumn={wb.handleAddCustomColumn}
            onToggleQuickSort={wb.handleToggleQuickSort}
            onQuickFilterColumn={wb.handleQuickFilterColumn}
            onResetFilters={wb.resetPipelineView}
            stepError={wb.inspectedView.error}
          />
        </div>
      </div>

      {showImport && (
        <ImportModal onImport={wb.handleImportDataset} onClose={() => setShowImport(false)} />
      )}
      {showExport && (
        <ExportModal
          dataset={wb.activeDataset}
          steps={wb.steps}
          columns={wb.finalColumnsWithCustom}
          rows={wb.exportableRows}
          selectedRowKeys={wb.selectedRowKeys}
          selectedColumnNames={wb.selectedColumnNames}
          initialScope={exportInitialScope}
          initialColumnScope={exportInitialColScope}
          onToggleRow={wb.handleToggleRow}
          onSelectAllRows={wb.handleSelectAllRows}
          onClearSelectedRows={() => wb.setSelectedRowKeys(new Set())}
          onToggleColumn={wb.handleToggleColumn}
          onSelectAllColumns={wb.handleSelectAllColumns}
          onClearSelectedColumns={() => wb.setSelectedColumnNames(new Set())}
          onAddCustomRow={wb.handleAddCustomRow}
          onAddCustomColumn={wb.handleAddCustomColumn}
          onClose={() => setShowExport(false)}
        />
      )}
      {showTemplates && (
        <TemplatesModal
          templates={PIPELINE_TEMPLATES}
          datasets={wb.datasets}
          onApply={wb.handleApplyTemplate}
          onClose={() => setShowTemplates(false)}
        />
      )}
    </div>
  );
}
