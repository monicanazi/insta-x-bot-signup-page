import React from 'react';
import { Handle, Position } from 'reactflow';
import { GitBranch } from 'lucide-react';

interface RouterNodeProps {
  id: string;
  data: {
    label: string;
    config?: {
      conditions?: Array<{
        variable: string;
        operator: string;
        value: string;
        targetScreen: string;
      }>;
    };
    validationErrors?: string[];
    onChange?: (nodeId: string, updatedConfig: any) => void;
  };
}

export const RouterNode: React.FC<RouterNodeProps> = ({ id, data }) => {
  const config = data.config || {};
  const conditions = config.conditions || [];
  const firstCond = conditions[0] || { variable: '', operator: '==', value: '' };

  const handleCondChange = (key: string, value: any) => {
    const updatedCond = { ...firstCond, [key]: value };
    if (data.onChange) {
      data.onChange(id, { ...config, conditions: [updatedCond] });
    }
  };

  return (
    <div className="px-5 py-4 shadow-xl rounded-2xl bg-white border border-slate-100 w-[280px] text-left transition-all hover:shadow-2xl">
      <Handle
        type="target"
        position={Position.Left}
        id="router-in"
        className="w-3.5 h-3.5 bg-slate-400 border-2 border-white rounded-full -ml-1.5"
      />
      
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-orange-50 text-orange-600">
            <GitBranch size={16} />
          </div>
          <span className="text-sm font-bold text-slate-800">{data.label || 'Condition'}</span>
        </div>
        <span className="text-[18px] text-slate-300 font-bold">•••</span>
      </div>

      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Branch by condition</p>

      <div className="space-y-2 mb-4">
        <div>
          <label className="text-[9px] font-bold text-slate-400 block mb-1">Variable Name</label>
          <input 
            type="text" 
            value={firstCond.variable}
            onChange={(e) => handleCondChange('variable', e.target.value)}
            placeholder="e.g., age" 
            className="w-full text-xs border border-slate-200 rounded-xl p-2.5 text-slate-700 focus:ring-1 focus:ring-orange-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="text-[9px] font-bold text-slate-400 block mb-1">Operator</label>
          <select 
            value={firstCond.operator}
            onChange={(e) => handleCondChange('operator', e.target.value)}
            className="w-full text-xs border border-slate-200 rounded-xl p-2.5 bg-white text-slate-700 focus:ring-1 focus:ring-orange-500 focus:outline-none"
          >
            <option value="==">Equals (==)</option>
            <option value="!=">Not Equals (!=)</option>
            <option value=">">Greater Than (&gt;)</option>
            <option value="<">Less Than (&lt;)</option>
          </select>
        </div>

        <div>
          <label className="text-[9px] font-bold text-slate-400 block mb-1">Match Value</label>
          <input 
            type="text" 
            value={firstCond.value}
            onChange={(e) => handleCondChange('value', e.target.value)}
            placeholder="Enter match value" 
            className="w-full text-xs border border-slate-200 rounded-xl p-2.5 text-slate-700 focus:ring-1 focus:ring-orange-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Yes / No branches */}
      <div className="grid grid-cols-2 gap-2 relative">
        <div className="border border-green-200 text-green-700 bg-green-50 text-center py-2 rounded-xl text-xs font-bold relative">
          Yes
          <Handle
            type="source"
            position={Position.Right}
            id="router-yes"
            className="w-3.5 h-3.5 bg-green-500 border-2 border-white rounded-full -mr-1.5"
          />
        </div>
        <div className="border border-red-200 text-red-700 bg-red-50 text-center py-2 rounded-xl text-xs font-bold relative">
          No
          <Handle
            type="source"
            position={Position.Right}
            id="router-no"
            className="w-3.5 h-3.5 bg-red-500 border-2 border-white rounded-full -mr-1.5"
          />
        </div>
      </div>

      {data.validationErrors && data.validationErrors.length > 0 && (
        <div className="mt-2 text-[10px] text-red-500 bg-red-50 p-1.5 rounded-lg border border-red-200">
          {data.validationErrors[0]}
        </div>
      )}
    </div>
  );
};
