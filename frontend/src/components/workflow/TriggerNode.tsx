import React from 'react';
import { Handle, Position } from 'reactflow';
import { Play } from 'lucide-react';

interface TriggerNodeProps {
  id: string;
  data: {
    label: string;
    config?: {
      triggerType?: 'keyword' | 'webhook';
      keywords?: string;
      enableRegex?: boolean;
      regexPattern?: string;
      templateName?: string;
    };
    validationErrors?: string[];
    onChange?: (nodeId: string, updatedConfig: any) => void;
  };
}

export const TriggerNode: React.FC<TriggerNodeProps> = ({ id, data }) => {
  const config = data.config || {};
  const keywords = config.keywords || '';
  const enableRegex = config.enableRegex || false;
  const regexPattern = config.regexPattern || '';
  const templateName = config.templateName || 'No template';

  const handleChange = (key: string, value: any) => {
    if (data.onChange) {
      data.onChange(id, { ...config, [key]: value });
    }
  };

  return (
    <div className="px-5 py-4 shadow-xl rounded-2xl bg-white border-2 border-orange-500 w-[280px] text-left transition-all hover:shadow-2xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-orange-100 text-orange-600">
            <Play size={16} fill="currentColor" />
          </div>
          <span className="text-sm font-bold text-slate-800">{data.label || 'Flow Start'}</span>
        </div>
        <span className="text-[18px] text-slate-300 font-bold">•••</span>
      </div>

      <div className="space-y-3">
        <div>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
            Type, press enter to add keyword
          </label>
          <input 
            type="text"
            value={keywords}
            onChange={(e) => handleChange('keywords', e.target.value)}
            placeholder="Enter keywords..."
            className="w-full text-xs border border-slate-200 rounded-xl p-2.5 text-slate-700 focus:ring-1 focus:ring-orange-500 focus:outline-none"
          />
        </div>

        <div className="flex justify-between items-center bg-slate-50 p-2 rounded-xl border border-slate-150">
          <div>
            <span className="text-[10px] font-bold text-slate-500 block">Enable Regex</span>
            <span className="text-[8px] text-slate-400">Match substrings</span>
          </div>
          <button 
            type="button"
            onClick={() => handleChange('enableRegex', !enableRegex)}
            className={`w-8 h-5 rounded-full p-0.5 transition-colors duration-200 focus:outline-none ${
              enableRegex ? 'bg-orange-500' : 'bg-slate-300'
            }`}
          >
            <div className={`w-4 h-4 bg-white rounded-full transition-transform duration-200 transform ${
              enableRegex ? 'translate-x-3' : 'translate-x-0'
            }`} />
          </button>
        </div>

        {enableRegex && (
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
              Enter Regex Pattern
            </label>
            <input 
              type="text"
              value={regexPattern}
              onChange={(e) => handleChange('regexPattern', e.target.value)}
              placeholder="Enter regex..."
              className="w-full text-xs border border-slate-200 rounded-xl p-2.5 text-slate-700 focus:ring-1 focus:ring-orange-500 focus:outline-none"
            />
          </div>
        )}

        <div>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
            Add template to begin flow
          </label>
          <select 
            value={templateName}
            onChange={(e) => handleChange('templateName', e.target.value)}
            className="w-full text-xs font-semibold border border-slate-200 rounded-xl p-2.5 bg-white text-slate-700 focus:ring-1 focus:ring-orange-500 focus:outline-none"
          >
            <option value="No template">No template</option>
            <option value="Welcome Template">Welcome Template</option>
            <option value="Product Showcase">Product Showcase</option>
          </select>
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
        id="trigger-out"
        className="w-3.5 h-3.5 bg-orange-500 border-2 border-white rounded-full -mr-1.5"
      />
    </div>
  );
};
