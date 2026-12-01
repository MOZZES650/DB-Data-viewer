import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { buildTypedRow, createDraftRowValues } from '../../engine/selection';
import type { ColumnSchema, DataRow } from '../../types/pipeline';

interface NewRowFormProps {
  columns: ColumnSchema[];
  submitLabel?: string;
  onAdd: (row: DataRow) => void;
  onCancel: () => void;
}

export function NewRowForm({
  columns,
  submitLabel = 'Add Row',
  onAdd,
  onCancel,
}: NewRowFormProps) {
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    createDraftRowValues(columns)
  );
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const hasAnyValue = columns.some((c) => (draft[c.name] ?? '').trim() !== '');
    if (!hasAnyValue) {
      setError('Enter at least one field value before adding the row.');
      return;
    }

    for (const col of columns) {
      const raw = (draft[col.name] ?? '').trim();
      if (col.type === 'number' && raw !== '' && raw.toLowerCase() !== 'null') {
        if (!Number.isFinite(Number(raw))) {
          setError(`Column "${col.name}" requires a valid number.`);
          return;
        }
      }
    }

    const row = buildTypedRow(columns, draft);
    onAdd(row);
    setDraft(createDraftRowValues(columns));
    setError(null);
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Create new row"
      className="bg-slate-50 border-b border-slate-200 px-5 py-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs font-semibold text-slate-800">
          Create New Row ({columns.length} columns)
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel new row"
          className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-48 overflow-y-auto pr-1">
        {columns.map((col) => {
          const inputId = `new-row-field-${col.name}`;
          return (
            <div key={col.name}>
              <label
                htmlFor={inputId}
                className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-600 mb-1"
              >
                <span className="font-mono truncate">{col.name}</span>
                <span className="font-mono text-slate-400 shrink-0">{col.type}</span>
              </label>
              {col.type === 'boolean' ? (
                <select
                  id={inputId}
                  value={draft[col.name] ?? 'true'}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, [col.name]: e.target.value }));
                    setError(null);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-cyan-600"
                >
                  <option value="true">true</option>
                  <option value="false">false</option>
                  <option value="null">null</option>
                </select>
              ) : (
                <input
                  id={inputId}
                  type={col.type === 'number' ? 'text' : col.type === 'date' ? 'date' : 'text'}
                  inputMode={col.type === 'number' ? 'decimal' : undefined}
                  value={draft[col.name] ?? ''}
                  placeholder={col.type === 'number' ? '0' : 'Enter value...'}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, [col.name]: e.target.value }));
                    setError(null);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-cyan-600"
                />
              )}
            </div>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-md cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-cyan-700 hover:bg-cyan-800 rounded-md cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{submitLabel}</span>
        </button>
      </div>
    </form>
  );
}
