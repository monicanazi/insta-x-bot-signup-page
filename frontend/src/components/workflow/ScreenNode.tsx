import React from 'react';
import { Handle, Position } from 'reactflow';
import { LayoutGrid, Plus, Trash2 } from 'lucide-react';

interface ScreenNodeProps {
  id: string;
  data: {
    label: string;
    config?: {
      title?: string;
      layout?: string;
      children?: any[];
      terminal?: boolean;
      buttonText?: string;
    };
    validationErrors?: string[];
    onChange?: (nodeId: string, updatedConfig: any) => void;
  };
}

export const ScreenNode: React.FC<ScreenNodeProps> = ({ id, data }) => {
  const config = data.config || {};
  const title = config.title || 'Please fill the details below';
  const fields = config.children || [];
  const buttonText = config.buttonText || 'Submit';

  const handleChange = (key: string, value: any) => {
    if (data.onChange) {
      data.onChange(id, { ...config, [key]: value });
    }
  };

  const handleAddField = () => {
    const newField = { type: 'TextInput', label: `Question ${fields.length + 1}` };
    handleChange('children', [...fields, newField]);
  };

  const handleFieldChange = (index: number, val: string) => {
    const updated = [...fields];
    updated[index] = { ...updated[index], label: val };
    handleChange('children', updated);
  };

  const handleRemoveField = (index: number) => {
    const updated = [...fields];
    updated.splice(index, 1);
    handleChange('children', updated);
  };

  return (
    <div className="px-5 py-4 shadow-xl rounded-2xl bg-white border border-slate-100 w-[280px] text-left transition-all hover:shadow-2xl">
      <Handle
        type="target"
        position={Position.Left}
        id="screen-in"
        className="w-3.5 h-3.5 bg-slate-400 border-2 border-white rounded-full -ml-1.5"
      />
      
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-orange-50 text-orange-600">
            <LayoutGrid size={16} />
          </div>
          <span className="text-sm font-bold text-slate-800">{data.label || 'Input Form'}</span>
        </div>
        <span className="text-[18px] text-slate-300 font-bold">•••</span>
      </div>

      <div className="space-y-3 mb-4">
        <div>
          <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Header Message</label>
          <input 
            type="text"
            value={title}
            onChange={(e) => handleChange('title', e.target.value)}
            placeholder="Header message..."
            className="w-full text-xs border border-slate-200 rounded-xl p-2.5 text-slate-700 focus:ring-1 focus:ring-orange-500 focus:outline-none"
          />
        </div>
        
        <div>
          <div className="flex justify-between items-center mb-1.5">
            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Input Fields</label>
            <button 
              type="button"
              onClick={handleAddField}
              className="text-[9px] font-bold text-orange-500 hover:underline flex items-center gap-0.5"
            >
              <Plus size={10} /> Add
            </button>
          </div>

          <div className="space-y-2">
            {fields.map((field: any, idx: number) => (
              <div key={idx} className="flex gap-2 items-center bg-slate-50 border border-slate-150 p-2 rounded-xl">
                <input 
                  type="text" 
                  value={field.label || field.text || ''}
                  onChange={(e) => handleFieldChange(idx, e.target.value)}
                  className="flex-1 text-[11px] font-semibold text-slate-600 bg-transparent focus:outline-none"
                />
                <button 
                  type="button"
                  onClick={() => handleRemoveField(idx)}
                  className="text-slate-400 hover:text-red-500 transition-colors"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Button Label</label>
          <input 
            type="text"
            value={buttonText}
            onChange={(e) => handleChange('buttonText', e.target.value)}
            placeholder="Button text..."
            className="w-full text-xs font-bold text-center border border-slate-200 rounded-xl py-2.5 bg-orange-500 text-white shadow-sm transition hover:bg-orange-600 focus:outline-none"
          />
        </div>
      </div>

      {data.validationErrors && data.validationErrors.length > 0 && (
        <div className="mt-2 text-[10px] text-red-500 bg-red-50 p-1.5 rounded-lg border border-red-200">
          {data.validationErrors[0]}
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        id="screen-out"
        className="w-3.5 h-3.5 bg-orange-500 border-2 border-white rounded-full -mr-1.5"
      />
    </div>
  );
};
