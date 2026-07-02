import React from 'react';
import { Handle, Position } from 'reactflow';
import { Globe } from 'lucide-react';

interface ApiNodeProps {
  id: string;
  data: {
    label: string;
    config?: {
      url?: string;
      method?: 'GET' | 'POST';
    };
    validationErrors?: string[];
    onChange?: (nodeId: string, updatedConfig: any) => void;
  };
}

export const ApiNode: React.FC<ApiNodeProps> = ({ id, data }) => {
  const config = data.config || {};
  const url = config.url || '';
  const method = config.method || 'POST';

  const handleChange = (key: string, value: any) => {
    if (data.onChange) {
      data.onChange(id, { ...config, [key]: value });
    }
  };

  return (
    <div className="px-5 py-4 shadow-xl rounded-2xl bg-white border border-slate-100 w-[280px] text-left transition-all hover:shadow-2xl">
      <Handle
        type="target"
        position={Position.Left}
        id="api-in"
        className="w-3.5 h-3.5 bg-slate-400 border-2 border-white rounded-full -ml-1.5"
      />
      
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-orange-50 text-orange-600">
            <Globe size={16} />
          </div>
          <span className="text-sm font-bold text-slate-800">{data.label || 'API Request'}</span>
        </div>
        <span className="text-[18px] text-slate-300 font-bold">•••</span>
      </div>

      <div className="space-y-3">
        <div>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Method</label>
          <select 
            value={method}
            onChange={(e) => handleChange('method', e.target.value)}
            className="w-full text-xs font-semibold border border-slate-200 rounded-xl p-2 bg-white text-slate-700 focus:ring-1 focus:ring-orange-500 focus:outline-none"
          >
            <option value="POST">POST</option>
            <option value="GET">GET</option>
          </select>
        </div>

        <div>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Target Endpoint</label>
          <input 
            type="text" 
            value={url}
            onChange={(e) => handleChange('url', e.target.value)}
            placeholder="https://api.domain.com"
            className="w-full text-xs border border-slate-200 rounded-xl p-2.5 text-slate-700 focus:ring-1 focus:ring-orange-500 focus:outline-none"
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
        id="api-out"
        className="w-3.5 h-3.5 bg-orange-500 border-2 border-white rounded-full -mr-1.5"
      />
    </div>
  );
};
