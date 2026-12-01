import { useMemo, useState } from 'react';
import { BUILTIN_DATASETS, PIPELINE_TEMPLATES } from '../data';
import { applyQuickSearchAndSort, createDefaultStep, executePipeline, nextId } from '../engine/execution';
import { applyCustomColumns, getRowKey, type CustomColumnDef } from '../engine/selection';
import type {
  DataRow,
  Dataset,
  PipelineStep,
  PipelineTemplate,
  PreviewTab,
  StepType,
} from '../types/pipeline';

function cloneSteps(steps: PipelineStep[]): PipelineStep[] {
  return JSON.parse(JSON.stringify(steps)) as PipelineStep[];
}

export function useWorkbenchState() {
  const [datasets, setDatasets] = useState<Dataset[]>(BUILTIN_DATASETS);
  const [activeDatasetId, setActiveDatasetId] = useState<string>(BUILTIN_DATASETS[0].id);
  const [steps, setSteps] = useState<PipelineStep[]>(() =>
    cloneSteps(PIPELINE_TEMPLATES[0].steps)
  );
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [inspectTarget, setInspectTarget] = useState<'source' | 'final' | string>('final');
  const [activeTab, setActiveTab] = useState<PreviewTab>('grid');

  const [searchQuery, setSearchQuery] = useState('');
  const [quickSort, setQuickSort] = useState<{ column: string; direction: 'asc' | 'desc' } | null>(
    null
  );

  const [customRowsByDataset, setCustomRowsByDataset] = useState<Record<string, DataRow[]>>({});
  const [customColumnsByDataset, setCustomColumnsByDataset] = useState<
    Record<string, CustomColumnDef[]>
  >({});
  const [selectedRowKeys, setSelectedRowKeys] = useState<Set<string>>(() => new Set());
  const [selectedColumnNames, setSelectedColumnNames] = useState<Set<string>>(() => new Set());

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === activeDatasetId) ?? datasets[0],
    [datasets, activeDatasetId]
  );

  const customRows = customRowsByDataset[activeDataset.id] ?? [];
  const customColumns = customColumnsByDataset[activeDataset.id] ?? [];

  const inspectStepId =
    inspectTarget !== 'source' && inspectTarget !== 'final' ? inspectTarget : undefined;

  const execution = useMemo(
    () => executePipeline(activeDataset, steps, { inspectStepId }),
    [activeDataset, steps, inspectStepId]
  );

  const combinedRowsBeforeCustomCols = useMemo(
    () => [...customRows, ...execution.finalRows],
    [customRows, execution.finalRows]
  );

  const withCustomCols = useMemo(
    () => applyCustomColumns(execution.finalColumns, combinedRowsBeforeCustomCols, customColumns),
    [execution.finalColumns, combinedRowsBeforeCustomCols, customColumns]
  );

  const finalColumnsWithCustom = withCustomCols.columns;
  const finalRowsWithCustom = withCustomCols.rows;

  const inspectedView = useMemo(() => {
    if (inspectTarget === 'source') {
      return {
        columns: activeDataset.columns,
        rows: activeDataset.rows,
        label: 'Source Data',
        isIntermediate: steps.length > 0,
        error: undefined as string | undefined,
      };
    }

    if (inspectTarget !== 'final') {
      const idx = steps.findIndex((s) => s.id === inspectTarget);
      if (idx !== -1 && execution.traces[idx]) {
        const trace = execution.traces[idx];
        return {
          columns: trace.columns,
          rows: trace.rows,
          label: `Step ${String(idx + 1).padStart(2, '0')} (${steps[idx].label})`,
          isIntermediate: idx < steps.length - 1,
          error: trace.error,
        };
      }
    }

    const lastTraceWithError = execution.traces.find((t) => t.error);
    return {
      columns: finalColumnsWithCustom,
      rows: finalRowsWithCustom,
      label: 'Live Output',
      isIntermediate: false,
      error: lastTraceWithError?.error,
    };
  }, [inspectTarget, activeDataset, steps, execution, finalColumnsWithCustom, finalRowsWithCustom]);

  const displayedRows = useMemo(
    () => applyQuickSearchAndSort(inspectedView.rows, inspectedView.columns, searchQuery, quickSort),
    [inspectedView.rows, inspectedView.columns, searchQuery, quickSort]
  );

  const exportableRows = useMemo(
    () =>
      applyQuickSearchAndSort(finalRowsWithCustom, finalColumnsWithCustom, searchQuery, quickSort),
    [finalRowsWithCustom, finalColumnsWithCustom, searchQuery, quickSort]
  );

  const selectedStepIndex = useMemo(
    () => (selectedStepId ? steps.findIndex((s) => s.id === selectedStepId) : -1),
    [steps, selectedStepId]
  );

  const selectedStep = selectedStepIndex >= 0 ? steps[selectedStepIndex] : null;

  const selectedStepInputColumns = useMemo(() => {
    if (selectedStepIndex <= 0) return activeDataset.columns;
    return execution.traces[selectedStepIndex - 1]?.columns ?? activeDataset.columns;
  }, [selectedStepIndex, activeDataset.columns, execution.traces]);

  const clearSelection = () => {
    setSelectedRowKeys(new Set());
    setSelectedColumnNames(new Set());
  };

  const resetPipelineView = () => {
    setSteps([]);
    setSearchQuery('');
    setQuickSort(null);
    setSelectedStepId(null);
    setInspectTarget('final');
    clearSelection();
  };

  const handleSelectDataset = (id: string) => {
    setActiveDatasetId(id);
    resetPipelineView();
  };

  const handleInsertStep = (type: StepType, index: number) => {
    const inputCols =
      index > 0 && execution.traces[index - 1]
        ? execution.traces[index - 1].columns
        : activeDataset.columns;
    const newStep = createDefaultStep(type, inputCols);
    setSteps((prev) => {
      const next = [...prev];
      const clamped = Math.max(0, Math.min(index, next.length));
      next.splice(clamped, 0, newStep);
      return next;
    });
    setSelectedStepId(newStep.id);
    setInspectTarget('final');
    setSelectedRowKeys(new Set());
  };

  const handleMoveStep = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    setSteps((prev) => {
      const next = [...prev];
      const [item] = next.splice(fromIndex, 1);
      if (!item) return prev;
      next.splice(toIndex, 0, item);
      return next;
    });
    setSelectedRowKeys(new Set());
  };

  const handleUpdateStep = (updated: PipelineStep) => {
    setSteps((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleToggleStep = (stepId: string) => {
    setSteps((prev) => prev.map((s) => (s.id === stepId ? { ...s, enabled: !s.enabled } : s)));
    setSelectedRowKeys(new Set());
  };

  const handleRemoveStep = (stepId: string) => {
    setSteps((prev) => prev.filter((s) => s.id !== stepId));
    if (selectedStepId === stepId) setSelectedStepId(null);
    if (inspectTarget === stepId) setInspectTarget('final');
    setSelectedRowKeys(new Set());
  };

  const handleClearPipeline = () => {
    setSteps([]);
    setSelectedStepId(null);
    setInspectTarget('final');
    clearSelection();
  };

  const handleApplyTemplate = (tpl: PipelineTemplate) => {
    setActiveDatasetId(tpl.datasetId);
    setSteps(cloneSteps(tpl.steps));
    setSelectedStepId(null);
    setInspectTarget('final');
    setSearchQuery('');
    setQuickSort(null);
    clearSelection();
    setActiveTab('grid');
  };

  const handleToggleQuickSort = (column: string) => {
    setQuickSort((prev) => {
      if (!prev || prev.column !== column) return { column, direction: 'asc' };
      if (prev.direction === 'asc') return { column, direction: 'desc' };
      return null;
    });
  };

  const handleQuickFilterColumn = (column: string, sampleValue: string) => {
    const newStep: PipelineStep = {
      id: nextId('step'),
      type: 'filter',
      label: `Filter ${column}`,
      enabled: true,
      config: {
        combinator: 'AND',
        rules: [{ id: nextId('rule'), column, operator: 'equals', value: sampleValue }],
      },
    };
    setSteps((prev) => [...prev, newStep]);
    setSelectedStepId(newStep.id);
    setInspectTarget('final');
    setSelectedRowKeys(new Set());
  };

  const handleImportDataset = (ds: Dataset) => {
    setDatasets((prev) => [ds, ...prev]);
    setActiveDatasetId(ds.id);
    resetPipelineView();
    setActiveTab('grid');
  };

  const handleToggleRow = (key: string) => {
    setSelectedRowKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleToggleVisibleRows = (keys: string[], select: boolean) => {
    setSelectedRowKeys((prev) => {
      const next = new Set(prev);
      for (const k of keys) {
        if (select) next.add(k);
        else next.delete(k);
      }
      return next;
    });
  };

  const handleSelectAllRows = (keys: string[]) => {
    setSelectedRowKeys((prev) => {
      const next = new Set(prev);
      for (const k of keys) next.add(k);
      return next;
    });
  };

  const handleToggleColumn = (colName: string) => {
    setSelectedColumnNames((prev) => {
      const next = new Set(prev);
      if (next.has(colName)) next.delete(colName);
      else next.add(colName);
      return next;
    });
  };

  const handleSelectAllColumns = (colNames: string[]) => {
    setSelectedColumnNames((prev) => {
      const next = new Set(prev);
      for (const name of colNames) next.add(name);
      return next;
    });
  };

  const handleAddCustomRow = (newRow: DataRow) => {
    setCustomRowsByDataset((prev) => ({
      ...prev,
      [activeDataset.id]: [newRow, ...(prev[activeDataset.id] ?? [])],
    }));
    const key = getRowKey(newRow);
    setSelectedRowKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  const handleAddCustomColumn = (colDef: CustomColumnDef) => {
    setCustomColumnsByDataset((prev) => ({
      ...prev,
      [activeDataset.id]: [...(prev[activeDataset.id] ?? []), colDef],
    }));
    setSelectedColumnNames((prev) => {
      const next = new Set(prev);
      next.add(colDef.schema.name);
      return next;
    });
  };

  return {
    datasets,
    activeDataset,
    steps,
    selectedStepId,
    setSelectedStepId,
    selectedStep,
    selectedStepIndex,
    selectedStepInputColumns,
    inspectTarget,
    setInspectTarget,
    activeTab,
    setActiveTab,
    searchQuery,
    setSearchQuery,
    quickSort,
    customRowsCount: customRows.length,
    execution,
    finalColumnsWithCustom,
    finalRowsWithCustom,
    inspectedView,
    displayedRows,
    exportableRows,
    selectedRowKeys,
    setSelectedRowKeys,
    selectedColumnNames,
    setSelectedColumnNames,
    clearSelection,
    resetPipelineView,
    handleSelectDataset,
    handleInsertStep,
    handleMoveStep,
    handleUpdateStep,
    handleToggleStep,
    handleRemoveStep,
    handleClearPipeline,
    handleApplyTemplate,
    handleToggleQuickSort,
    handleQuickFilterColumn,
    handleImportDataset,
    handleToggleRow,
    handleToggleVisibleRows,
    handleSelectAllRows,
    handleToggleColumn,
    handleSelectAllColumns,
    handleAddCustomRow,
    handleAddCustomColumn,
  };
}
