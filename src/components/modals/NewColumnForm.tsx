import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  coerceCellByType,
  validateCustomColumnInput,
  type CustomColumnDef,
} from '../../engine/selection';
import type { ColumnSchema, ColumnType } from '../../types/pipeline';

interface NewColumnFormProps {
  existingColumns: ColumnSchema[];
  submitLabel?: string;
  onAdd: (colDef: CustomColumnDef) => void;
  onCancel: () => void;
}

export function NewColumnForm({
  existingColumns,
  submitLabel = 'Add Column',
  onAdd,
  onCancel,
}: NewColumnFormProps) {
  const [name, setName] = useState('');
  const [type, setType] = useState<ColumnType>('string');
  const [mode, setMode] = useState<'value' | 'expression'>('value');
  const [defaultValue, setDefaultValue] = useState('');
  const [expression, setExpression] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateCustomColumnInput(
      name,
      existingColumns,
      mode,
      type,
      defaultValue,
      expression
    );
    if (validationError) {
      setError(validationError);
      return;
    }

    onAdd({
      schema: { name: name.trim(), type },
      mode,
      defaultValue: mode === 'value' ? coerceCellByType(defaultValue, type) : null,
      expression: mode === 'expression' ? expression.trim() : undefined,
    });
    setName('');
    setDefaultValue('');
    setExpression('');
    setError(null);
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Create new column"
      className="bg-slate-50 border-b border-slate-200 px-5 py-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs font-semibold text-slate-800">Create New Column</div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel new column"
          className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label htmlFor="new-col-name" className="block text-[11px] font-medium text-slate-600 mb-1">
            Column Name
          </label>
          <input
            id="new-col-name"
            type="text"
            value={name}
            placeholder="e.g. priority_tier"
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-cyan-600"
          />
        </div>

        <div>
          <label htmlFor="new-col-type" className="block text-[11px] font-medium text-slate-600 mb-1">
            Data Type
          </label>
          <select
            id="new-col-type"
            value={type}
            onChange={(e) => {
              setType(e.target.value as ColumnType);
              setError(null);
            }}
            className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-cyan-600"
          >
            <option value="string">string</option>
            <option value="number">number</option>
            <option value="boolean">boolean</option>
            <option value="date">date</option>
          </select>
        </div>

        <div>
          <span className="block text-[11px] font-medium text-slate-600 mb-1">Populate Mode</span>
          <div className="inline-flex w-full p-0.5 bg-slate-200/70 rounded-md">
            <button
              type="button"
              onClick={() => {
                setMode('value');
                setError(null);
              }}
              className={`flex-1 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                mode === 'value'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Default Value
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('expression');
                setError(null);
              }}
              className={`flex-1 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                mode === 'expression'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Formula
            </button>
          </div>
        </div>

        <div>
          {mode === 'value' ? (
            <>
              <label
                htmlFor="new-col-default"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Default Value (optional)
              </label>
              {type === 'boolean' ? (
                <select
                  id="new-col-default"
                  value={defaultValue || 'true'}
                  onChange={(e) => {
                    setDefaultValue(e.target.value);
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
                  id="new-col-default"
                  type={type === 'date' ? 'date' : 'text'}
                  value={defaultValue}
                  placeholder={type === 'number' ? '0' : 'Leave blank for null'}
                  onChange={(e) => {
                    setDefaultValue(e.target.value);
                    setError(null);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-cyan-600"
                />
              )}
            </>
          ) : (
            <>
              <label
                htmlFor="new-col-expr"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Formula Expression
              </label>
              <input
                id="new-col-expr"
                type="text"
                value={expression}
                placeholder="e.g. ROUND(revenue * 0.1, 2)"
                onChange={(e) => {
                  setExpression(e.target.value);
                  setError(null);
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-cyan-600"
              />
            </>
          )}
        </div>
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
