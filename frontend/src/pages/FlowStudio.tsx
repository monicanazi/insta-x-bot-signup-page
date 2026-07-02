import React, { useState, useEffect, useCallback, useMemo } from 'react';
import ReactFlow, {
  Background,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  Edge,
  Node,
  ReactFlowProvider,
  MiniMap
} from 'reactflow';
import 'reactflow/dist/style.css';
import axios from 'axios';
import { 
  GitBranch, 
  Globe, 
  Plus, 
  Search, 
  Save, 
  Send, 
  Trash2, 
  Undo2, 
  Redo2, 
  Settings as SettingsIcon, 
  FileJson, 
  Network, 
  FileText, 
  AlertTriangle,
  MessageSquare,
  Image as ImageIcon,
  List,
  Sliders,
  Layers,
  Cpu,
  CornerDownRight,
  Clock,
  PlayCircle,
  StopCircle,
  Lock,
  Unlock,
  ChevronLeft,
  ChevronRight,
  X,
  MapPin,
  Home,
  Tag,
  HelpCircle,
  CheckCircle,
  UserCheck
} from 'lucide-react';
import { toast } from 'react-toastify';

// Import our custom node components
import { TriggerNode } from '../components/workflow/TriggerNode';
import { ScreenNode } from '../components/workflow/ScreenNode';
import { RouterNode } from '../components/workflow/RouterNode';
import { ApiNode } from '../components/workflow/ApiNode';

const NODE_GROUPS = [
  {
    title: "Message Types",
    items: [
      { label: "Text Buttons", icon: MessageSquare, type: "ScreenNode" },
      { label: "Media Buttons", icon: ImageIcon, type: "ScreenNode" },
      { label: "List", icon: List, type: "ScreenNode" },
      { label: "Input Form", icon: Sliders, type: "ScreenNode" },
      { label: "Thanks Note", icon: CheckCircle, type: "ScreenNode" },
      { label: "Catalogue Message", icon: Sliders, type: "ScreenNode" },
      { label: "Single Product", icon: ImageIcon, type: "ScreenNode" },
      { label: "Multi Product", icon: Layers, type: "ScreenNode" },
      { label: "Template", icon: FileText, type: "ScreenNode" }
    ]
  },
  {
    title: "Actions",
    items: [
      { label: "Request Intervention", icon: UserCheck, type: "ApiNode" },
      { label: "Meta Conversations API", icon: Globe, type: "ApiNode" }
    ]
  },
  {
    title: "Logic Nodes",
    items: [
      { label: "Condition", icon: GitBranch, type: "RouterNode" },
      { label: "Connect Flow", icon: CornerDownRight, type: "RouterNode" },
      { label: "Ask Address", icon: Home, type: "RouterNode" },
      { label: "Ask Location", icon: MapPin, type: "RouterNode" },
      { label: "Ask Question", icon: HelpCircle, type: "RouterNode" },
      { label: "Ask Media", icon: ImageIcon, type: "RouterNode" },
      { label: "Set Attribute", icon: Sliders, type: "RouterNode" },
      { label: "Add Tag", icon: Tag, type: "RouterNode" },
      { label: "Add Delay", icon: Clock, type: "RouterNode" },
      { label: "User Input", icon: MessageSquare, type: "RouterNode" }
    ]
  },
  {
    title: "AI / Flow Control",
    items: [
      { label: "Start Trigger", icon: PlayCircle, type: "TriggerNode" },
      { label: "End", icon: StopCircle, type: "ScreenNode" },
      { label: "AI Response", icon: Cpu, type: "ApiNode" }
    ]
  }
];

const nodeTypes = {
  TriggerNode,
  ScreenNode,
  RouterNode,
  ApiNode,
};

interface Workflow {
  _id: string;
  name: string;
  description: string;
  status: 'draft' | 'published' | 'archived';
  version: number;
  metaFlowId: string;
  entryScreen: string;
  requiresEndpoint: boolean;
  endpointUri: string;
  visualLayout: {
    nodes: any[];
    edges: any[];
  };
  generatedJson: any;
  responseMapping: Array<{ sourceField: string; targetField: string; isRequired: boolean }>;
  samplePayload: any;
}

interface FlowStudioProps {
  onToggleSidebar?: (hide: boolean) => void;
}

export const FlowStudio: React.FC<FlowStudioProps> = ({ onToggleSidebar }) => {
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [activeWorkflow, setActiveWorkflow] = useState<Workflow | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  const [inspectorTab, setInspectorTab] = useState<'json' | 'settings' | 'payload' | 'mapping'>('json');

  // Left and Right panel state (persisted during current session, collapsed/hidden by default)
  const [leftPanelExpanded, setLeftPanelExpanded] = useState<boolean>(() => {
    const saved = sessionStorage.getItem("flow_studio_left_panel_expanded");
    return saved !== null ? JSON.parse(saved) : false;
  });
  const [rightPanelExpanded, setRightPanelExpanded] = useState<boolean>(() => {
    const saved = sessionStorage.getItem("flow_studio_right_panel_expanded");
    return saved !== null ? JSON.parse(saved) : false;
  });

  // React Flow states
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(100);

  // Undo/Redo stacks
  const [history, setHistory] = useState<Array<{ nodes: Node[]; edges: Edge[] }>>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);

  const [viewMode, setViewMode] = useState<'list' | 'builder'>('list');
  const [isActive, setIsActive] = useState(true); // Active/Inactive toggle matching screenshot
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const fetchWorkflows = useCallback(async () => {
    try {
      const response = await axios.get('/api/workflowroute');
      if (response.data?.success) {
        setWorkflows(response.data.workflows);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load workflows');
    }
  }, []);

  useEffect(() => {
    fetchWorkflows();
  }, [fetchWorkflows]);

  const onConnect = useCallback(
    (params: Connection | Edge) => setEdges((eds: Edge[]) => addEdge(params, eds)),
    [setEdges]
  );

  const pushHistoryState = useCallback((newNodes: Node[], newEdges: Edge[]) => {
    const nextState = { nodes: JSON.parse(JSON.stringify(newNodes)), edges: JSON.parse(JSON.stringify(newEdges)) };
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIndex + 1);
      return [...sliced, nextState];
    });
    setHistoryIndex((prev) => prev + 1);
  }, [historyIndex]);

  const handleUndo = () => {
    if (historyIndex > 0) {
      const prevIdx = historyIndex - 1;
      setHistoryIndex(prevIdx);
      setNodes(JSON.parse(JSON.stringify(history[prevIdx].nodes)));
      setEdges(JSON.parse(JSON.stringify(history[prevIdx].edges)));
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const nextIdx = historyIndex + 1;
      setHistoryIndex(nextIdx);
      setNodes(JSON.parse(JSON.stringify(history[nextIdx].nodes)));
      setEdges(JSON.parse(JSON.stringify(history[nextIdx].edges)));
    }
  };

  const handleDeleteSelected = () => {
    if (selectedNode) {
      const next = nodes.filter((n: Node) => n.id !== selectedNode.id);
      setNodes(next);
      setSelectedNode(null);
      pushHistoryState(next, edges);
      toast.info("Deleted node");
    }
  };

  const compileFlow = useCallback((currentNodes: Node[], currentEdges: Edge[]): any => {
    const routing: Record<string, any> = {};
    const screensList: any[] = [];

    currentNodes.forEach((node) => {
      if (node.type === 'ScreenNode') {
        const config = node.data.config || {};
        const formChildren = config.children || [];
        const outgoingEdges = currentEdges.filter(e => e.source === node.id);
        const destinationIds = outgoingEdges.map(e => e.target);
        
        routing[node.id] = destinationIds.filter(Boolean);

        screensList.push({
          id: node.id,
          title: config.title || node.data.label || 'Screen',
          terminal: config.terminal !== false,
          data: {},
          layout: {
            type: config.layout || 'SingleColumnLayout',
            children: [
              {
                type: 'Form',
                name: `${node.id.toLowerCase()}_form`,
                children: formChildren
              }
            ]
          }
        });
      }
    });

    return {
      version: "7.3",
      data_api_version: "3.0",
      routing_model: routing,
      screens: screensList
    };
  }, []);

  const handleNodeDataChange = useCallback((nodeId: string, updatedConfig: any) => {
    setNodes((nds) => {
      const nextNodes = nds.map((n) => {
        if (n.id === nodeId) {
          return {
            ...n,
            data: {
              ...n.data,
              config: updatedConfig
            }
          };
        }
        return n;
      });

      setSelectedNode((curr) => {
        if (curr && curr.id === nodeId) {
          return {
            ...curr,
            data: {
              ...curr.data,
              config: updatedConfig
            }
          };
        }
        return curr;
      });

      return nextNodes;
    });
  }, []);

  const startEditing = (flow: Workflow) => {
    setActiveWorkflow(flow);
    const loadedNodes = (flow.visualLayout?.nodes || []).map((node) => ({
      ...node,
      data: {
        ...node.data,
        onChange: handleNodeDataChange
      }
    }));
    setNodes(loadedNodes);
    setEdges(flow.visualLayout?.edges || []);
    setSelectedNode(null);
    setHistory([{ nodes: loadedNodes, edges: flow.visualLayout?.edges || [] }]);
    setHistoryIndex(0);
    setViewMode('builder');
    onToggleSidebar?.(true);
    setIsActive(flow.status === 'published');
    setSyncError(flow.requiresEndpoint && !flow.endpointUri ? "Sync Error: Publishing without specifying 'endpoint_uri' is forbidden. You need to set the 'endpoint_uri' before you can publish." : null);
  };

  const handleCreateNew = async () => {
    const name = prompt("Enter Flow Name:");
    if (!name) return;
    try {
      const response = await axios.post('/api/workflowroute', { name });
      if (response.data?.success) {
        toast.success("Workflow created successfully!");
        fetchWorkflows();
        startEditing(response.data.workflow);
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to create workflow");
    }
  };

  const handleSave = async () => {
    if (!activeWorkflow) return;
    setIsSaving(true);
    try {
      const updatedJson = compileFlow(nodes, edges);
      const payload = {
        visualLayout: { nodes, edges },
        generatedJson: updatedJson,
        requiresEndpoint: activeWorkflow.requiresEndpoint,
        endpointUri: activeWorkflow.endpointUri,
        responseMapping: activeWorkflow.responseMapping,
        samplePayload: activeWorkflow.samplePayload,
        description: activeWorkflow.description
      };
      
      const res = await axios.put(`/api/workflowroute/${activeWorkflow._id}`, payload);
      if (res.data?.success) {
        toast.success("Workflow saved");
        setActiveWorkflow(res.data.workflow);
        fetchWorkflows();
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to save workflow");
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!activeWorkflow) return;
    setIsPublishing(true);
    try {
      await handleSave();
      const res = await axios.post(`/api/workflowroute/${activeWorkflow._id}/publish`);
      if (res.data?.success) {
        toast.success("Workflow successfully published live!");
        setActiveWorkflow(res.data.workflow);
        setIsActive(true);
        fetchWorkflows();
      }
    } catch (err: any) {
      console.error(err);
      const errMsg = err.response?.data?.message || "Failed to publish workflow";
      setSyncError(errMsg);
      toast.error("Publish validation failed");
    } finally {
      setIsPublishing(false);
    }
  };

  const handleClone = async (id: string) => {
    try {
      const res = await axios.post(`/api/workflowroute/${id}/clone`);
      if (res.data?.success) {
        toast.success("Workflow cloned!");
        fetchWorkflows();
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to clone flow");
    }
  };

  const handleArchive = async (id: string) => {
    if (!confirm("Are you sure you want to archive this flow?")) return;
    try {
      const res = await axios.post(`/api/workflowroute/${id}/archive`);
      if (res.data?.success) {
        toast.success("Workflow archived");
        fetchWorkflows();
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to archive flow");
    }
  };

  const handleAddNode = (type: 'TriggerNode' | 'ScreenNode' | 'RouterNode' | 'ApiNode', labelName: string) => {
    const id = `node_${Date.now()}`;
    let label = labelName;
    let defaultData = {};

    if (type === 'ScreenNode') {
      defaultData = { title: 'Screen Title', layout: 'SingleColumnLayout', children: [] };
    } else if (type === 'RouterNode') {
      defaultData = { conditions: [] };
    } else if (type === 'ApiNode') {
      defaultData = { url: '', method: 'POST' };
    } else if (type === 'TriggerNode') {
      defaultData = { triggerType: 'keyword', keywords: '' };
    }

    const newNode: Node = {
      id,
      type,
      position: { x: 400, y: 150 },
      data: { 
        label, 
        config: defaultData, 
        validationErrors: [],
        onChange: handleNodeDataChange
      }
    };

    const nextNodes = [...nodes, newNode];
    setNodes(nextNodes);
    pushHistoryState(nextNodes, edges);
    if (window.innerWidth < 768) {
      setLeftPanelExpanded(false);
    }
  };

  const handleNodeClick = (_event: React.MouseEvent, node: Node) => {
    setSelectedNode(node);
    if (window.innerWidth < 768) {
      setRightPanelExpanded(true);
    }
  };

  const updateSelectedNodeConfig = (key: string, value: any) => {
    if (!selectedNode) return;
    
    const updatedNodes = nodes.map((node: Node) => {
      if (node.id === selectedNode.id) {
        const updatedConfig = { ...node.data.config, [key]: value };
        return {
          ...node,
          data: {
            ...node.data,
            config: updatedConfig
          }
        };
      }
      return node;
    });

    setNodes(updatedNodes);
    const matched = updatedNodes.find((n: Node) => n.id === selectedNode.id);
    if (matched) setSelectedNode(matched);
    pushHistoryState(updatedNodes, edges);
  };

  const addScreenField = () => {
    if (!selectedNode || selectedNode.type !== 'ScreenNode') return;
    const currentFields = selectedNode.data.config?.children || [];
    const newField = {
      type: 'TextHeader',
      text: 'Text Header label'
    };
    updateSelectedNodeConfig('children', [...currentFields, newField]);
  };

  const updateScreenField = (index: number, key: string, value: any) => {
    if (!selectedNode || selectedNode.type !== 'ScreenNode') return;
    const fields = [...(selectedNode.data.config?.children || [])];
    fields[index] = { ...fields[index], [key]: value };
    updateSelectedNodeConfig('children', fields);
  };

  const removeScreenField = (index: number) => {
    if (!selectedNode || selectedNode.type !== 'ScreenNode') return;
    const fields = [...(selectedNode.data.config?.children || [])];
    fields.splice(index, 1);
    updateSelectedNodeConfig('children', fields);
  };

  const toggleLeftPanel = () => {
    if (window.innerWidth < 768) {
      setRightPanelExpanded(false);
    }
    const next = !leftPanelExpanded;
    setLeftPanelExpanded(next);
    sessionStorage.setItem("flow_studio_left_panel_expanded", JSON.stringify(next));
  };

  const toggleRightPanel = () => {
    if (window.innerWidth < 768) {
      setLeftPanelExpanded(false);
    }
    const next = !rightPanelExpanded;
    setRightPanelExpanded(next);
    sessionStorage.setItem("flow_studio_right_panel_expanded", JSON.stringify(next));
  };

  const filteredWorkflows = useMemo(() => {
    return workflows.filter((w) => {
      const matchSearch = w.name.toLowerCase().includes(searchQuery.toLowerCase());
      if (filterStatus === 'all') return matchSearch;
      return matchSearch && w.status === filterStatus;
    });
  }, [workflows, filterStatus, searchQuery]);

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-50 font-sans">
      {viewMode === 'list' ? (
        // ── DASHBOARD WORKFLOWS LIST VIEW ──────────────────────────────────────────
        <div className="p-4 sm:p-8 max-w-7xl mx-auto w-full flex-1 overflow-auto">
          <div className="flex flex-wrap sm:flex-nowrap justify-between items-center gap-4 mb-8">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 flex items-center gap-3">
                <Network className="text-orange-600 w-7 h-7 sm:w-8 sm:h-8" /> Flow Studio
              </h1>
              <p className="text-xs font-semibold text-slate-500 mt-2">
                {workflows.length} Total | {workflows.filter(w => w.status === 'published').length} Live | {workflows.filter(w => w.status === 'draft').length} Draft
              </p>
            </div>
            
            <button 
              onClick={handleCreateNew}
              className="bg-orange-500 hover:bg-orange-600 text-white px-4 sm:px-5 py-2 sm:py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-2 transition shadow-md hover:shadow-lg"
            >
              <Plus size={16} /> New Visual Flow
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 sm:gap-8">
            <div className="lg:col-span-1 bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex flex-col gap-5">
              <div className="relative">
                <Search className="absolute left-3 top-3.5 text-slate-400" size={16} />
                <input 
                  type="text" 
                  placeholder="Search flows..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-3 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
              </div>

              <div>
                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">Filter Status</h3>
                <div className="flex flex-col gap-1.5">
                  {['all', 'published', 'draft'].map((status) => (
                    <button
                      key={status}
                      onClick={() => setFilterStatus(status)}
                      className={`text-left px-4 py-2.5 text-xs rounded-xl font-bold capitalize transition ${
                        (filterStatus === status) 
                          ? 'bg-orange-50 text-orange-600' 
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-3 flex flex-col gap-4">
              {filteredWorkflows.length === 0 ? (
                <div className="bg-white p-16 rounded-2xl border border-slate-100 text-center shadow-sm">
                  <FileText className="mx-auto text-slate-300 mb-3" size={48} />
                  <h3 className="text-slate-700 font-bold">No workflows found</h3>
                  <p className="text-xs text-slate-400 mt-1">Design visual chat steps using our Drag & Drop Flow Studio.</p>
                </div>
              ) : (
                filteredWorkflows.map((flow) => (
                  <div key={flow._id} className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-wrap sm:flex-nowrap justify-between items-center gap-4 transition hover:shadow-md">
                    <div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-slate-800 text-sm">{flow.name}</span>
                        <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                          flow.status === 'published' ? 'bg-orange-100 text-orange-600' : 'bg-amber-100 text-amber-700'
                        }`}>
                          {flow.status}
                        </span>
                        <span className="text-xs text-slate-400">v{flow.version}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">{flow.description || 'No description configured.'}</p>
                    </div>

                    <div className="flex gap-2 w-full sm:w-auto justify-end">
                      <button 
                        onClick={() => startEditing(flow)}
                        className="bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm"
                      >
                        Builder
                      </button>
                      <button 
                        onClick={() => handleClone(flow._id)}
                        className="bg-slate-50 hover:bg-slate-100 text-slate-600 px-4 py-2 rounded-xl text-xs font-bold transition"
                      >
                        Clone
                      </button>
                      <button 
                        onClick={() => handleArchive(flow._id)}
                        className="text-red-500 hover:bg-red-50 p-2.5 rounded-xl transition"
                        title="Archive Flow"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        // ── BUILDER WORKSPACE VIEW: FLOW STUDIO EDITOR ─────────────────────────────
        <div className="flex-1 flex flex-col h-full overflow-hidden border border-slate-200 rounded-2xl bg-white shadow-sm m-2 sm:m-4 relative">
          {/* Header Bar */}
          <div className="bg-white px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-100 flex flex-wrap md:flex-nowrap justify-between items-center gap-3 shrink-0 z-10">
            <div className="flex items-center gap-2.5">
              <button 
                onClick={() => { setViewMode('list'); onToggleSidebar?.(false); }}
                className="p-1.5 hover:bg-slate-100 rounded-xl transition text-slate-600"
                title="Back to Studio List"
              >
                <ChevronLeft size={18} />
              </button>

              {/* Mobile Node Library Toggle Button */}
              <button 
                onClick={toggleLeftPanel}
                className="md:hidden p-1.5 hover:bg-orange-50 hover:text-orange-500 rounded-xl transition text-slate-600"
                title="Toggle Nodes"
              >
                <Plus size={18} />
              </button>

              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest hidden sm:inline">Flow Studio</span>
                  <span className="text-slate-350 font-bold hidden sm:inline">/</span>
                  <h1 className="text-sm font-extrabold text-slate-800 truncate max-w-[120px] sm:max-w-none">{activeWorkflow?.name}</h1>
                </div>
              </div>
            </div>

            {/* Switch Active/Inactive & Save/Publish */}
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              {/* Mobile Properties Toggle Button */}
              <button 
                onClick={toggleRightPanel}
                className="md:hidden p-1.5 hover:bg-orange-50 hover:text-orange-500 rounded-xl transition text-slate-600"
                title="Toggle Properties"
              >
                <SettingsIcon size={18} />
              </button>

              <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200">
                <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">Active</span>
                <button 
                  onClick={() => setIsActive(!isActive)}
                  className={`w-9 h-5.5 rounded-full p-0.5 transition-colors duration-200 focus:outline-none ${
                    isActive ? 'bg-orange-500' : 'bg-slate-300'
                  }`}
                >
                  <div className={`w-3.5 h-3.5 bg-white rounded-full transition-transform duration-200 transform ${
                    isActive ? 'translate-x-3.5' : 'translate-x-0'
                  }`} />
                </button>
              </div>

              <button 
                onClick={handleSave}
                disabled={isSaving}
                className="bg-white hover:bg-slate-50 border border-slate-205 text-slate-700 px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition disabled:opacity-50 shadow-sm"
              >
                <Save size={13} className="text-orange-500" /> Save
              </button>

              <button 
                onClick={handlePublish}
                disabled={isPublishing}
                className="bg-orange-500 hover:bg-orange-600 text-white px-4 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition disabled:opacity-50 shadow-sm"
              >
                <Send size={13} /> Publish
              </button>
            </div>
          </div>

          {/* Sync Error Banner */}
          {syncError && (
            <div className="bg-red-50 border-b border-red-200 px-6 py-2.5 flex items-center gap-2 text-red-700 text-xs font-semibold">
              <AlertTriangle size={14} className="shrink-0" />
              <span>{syncError}</span>
            </div>
          )}

          {/* Workspace Layout Container */}
          <div className="flex-1 flex overflow-hidden relative">
            
            {/* Mobile overlay backdrop */}
            {(leftPanelExpanded || rightPanelExpanded) && (
              <div 
                className="md:hidden absolute inset-0 bg-slate-900/10 z-20 backdrop-blur-[1px]"
                onClick={() => {
                  setLeftPanelExpanded(false);
                  setRightPanelExpanded(false);
                }}
              />
            )}

            {/* Left nodes list sidebar grouped by categories */}
            <div className={`bg-white border-r border-slate-100 flex flex-col h-full shrink-0 z-30 transition-all duration-300 overflow-hidden absolute md:relative left-0 top-0 bottom-0 shadow-lg md:shadow-none ${
              leftPanelExpanded ? 'w-[300px]' : 'w-0'
            }`}>
              {/* Back to Flow Studio & controls */}
              <div className="flex justify-between items-center px-5 py-4 border-b border-slate-100 bg-slate-50 shrink-0">
                <button 
                  onClick={() => { setViewMode('list'); onToggleSidebar?.(false); }}
                  className="flex items-center gap-1 text-[10px] font-extrabold text-slate-500 hover:text-slate-800 transition uppercase tracking-wider"
                >
                  <ChevronLeft size={14} /> Back to Flow Studio
                </button>
                <div className="flex gap-2">
                  <button 
                    onClick={handleCreateNew}
                    className="p-1 hover:bg-slate-200 rounded text-slate-600 transition"
                    title="New Flow"
                  >
                    <Plus size={14} />
                  </button>
                  <button 
                    onClick={() => setLeftPanelExpanded(false)}
                    className="p-1 hover:bg-slate-200 rounded text-slate-600 transition"
                    title="Close"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>

              {/* Sidebar Nodes categories picker */}
              <div className="flex-1 overflow-auto p-5 space-y-6">
                {NODE_GROUPS.map((group) => (
                  <div key={group.title}>
                    <h4 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-3">{group.title}</h4>
                    <div className="grid grid-cols-2 gap-2.5">
                      {group.items.map((nodeInfo) => {
                        const IconComp = nodeInfo.icon;
                        return (
                          <button
                            key={nodeInfo.label}
                            onClick={() => handleAddNode(nodeInfo.type as any, nodeInfo.label)}
                            className="flex flex-col items-center justify-center p-3 rounded-2xl border border-slate-150 bg-white hover:border-orange-200 hover:bg-orange-50/40 text-center gap-2 transition-all shadow-sm hover:shadow-md h-[84px] w-full group"
                          >
                            <IconComp size={16} className="text-slate-400 group-hover:text-orange-500 transition-colors" />
                            <span className="text-[9px] font-bold text-slate-600 group-hover:text-slate-800 transition-colors leading-tight">{nodeInfo.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Workspace Canvas Area */}
            <div className="flex-1 h-full relative bg-slate-50">
              {/* Left Panel Expansion Toggle */}
              <button 
                onClick={toggleLeftPanel}
                className="hidden md:flex absolute top-1/2 left-0 transform -translate-y-1/2 z-20 bg-white border border-slate-200 hover:border-orange-500 hover:text-orange-500 shadow-md px-1 py-3.5 rounded-r-xl transition items-center justify-center text-slate-400"
                title={leftPanelExpanded ? "Collapse Node Library" : "Expand Node Library"}
              >
                {leftPanelExpanded ? <ChevronLeft size={12} /> : <ChevronRight size={12} />}
              </button>

              {/* Right Panel Expansion Toggle */}
              <button 
                onClick={toggleRightPanel}
                className="hidden md:flex absolute top-1/2 right-0 transform -translate-y-1/2 z-20 bg-white border border-slate-200 hover:border-orange-500 hover:text-orange-500 shadow-md px-1 py-3.5 rounded-l-xl transition items-center justify-center text-slate-400"
                title={rightPanelExpanded ? "Collapse Properties Panel" : "Expand Properties Panel"}
              >
                {rightPanelExpanded ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
              </button>

              <ReactFlowProvider>
                <ReactFlow
                  nodes={nodes}
                  edges={edges}
                  onNodesChange={onNodesChange}
                  onEdgesChange={onEdgesChange}
                  onConnect={onConnect}
                  nodeTypes={nodeTypes}
                  onNodeClick={handleNodeClick}
                  fitView
                  zoomOnPinch
                  panOnScroll
                  preventScrolling={false}
                >
                  <Background color="#cbd5e1" gap={16} size={1} />
                  <MiniMap position="bottom-right" className="bg-white border border-slate-100 rounded-xl shadow-md shrink-0 w-[140px] h-[100px] hidden sm:block" />
                </ReactFlow>
              </ReactFlowProvider>

              {/* Bottom Canvas Control overlay bar */}
              <div className="absolute bottom-5 left-1/2 transform -translate-x-1/2 z-10 flex gap-2 bg-white px-4 py-2.5 rounded-2xl shadow-xl border border-slate-100 items-center">
                <button 
                  onClick={handleUndo} 
                  disabled={historyIndex <= 0}
                  className="p-2 hover:bg-slate-50 rounded-lg text-slate-600 disabled:opacity-40 transition"
                  title="Undo"
                >
                  <Undo2 size={16} />
                </button>
                <button 
                  onClick={handleRedo} 
                  disabled={historyIndex >= history.length - 1}
                  className="p-2 hover:bg-slate-50 rounded-lg text-slate-600 disabled:opacity-40 transition"
                  title="Redo"
                >
                  <Redo2 size={16} />
                </button>
                <div className="h-4 w-px bg-slate-200 mx-1"></div>
                <button 
                  onClick={handleDeleteSelected}
                  disabled={!selectedNode}
                  className="p-2 hover:bg-red-50 text-slate-400 hover:text-red-500 rounded-lg disabled:opacity-40 transition"
                  title="Delete Selected Node"
                >
                  <Trash2 size={16} />
                </button>
              </div>

              {/* Bottom right zoom control overlays */}
              <div className="absolute bottom-5 right-5 sm:right-40 z-10 flex gap-2 bg-white px-3 py-2 rounded-xl shadow-lg border border-slate-100 items-center">
                <button 
                  onClick={() => setZoomLevel(prev => Math.max(20, prev - 10))}
                  className="text-xs font-extrabold text-slate-600 hover:text-slate-800"
                >
                  -
                </button>
                <span className="text-[10px] font-bold text-slate-500">{zoomLevel}%</span>
                <button 
                  onClick={() => setZoomLevel(prev => Math.min(200, prev + 10))}
                  className="text-xs font-extrabold text-slate-600 hover:text-slate-800"
                >
                  +
                </button>
                <div className="h-3 w-px bg-slate-200 mx-0.5"></div>
                <button 
                  onClick={() => setIsLocked(!isLocked)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
                </button>
              </div>
            </div>

            {/* Right Configurator Inspector panel */}
            <div className={`bg-white border-l border-slate-100 flex flex-col h-full overflow-hidden shrink-0 z-30 transition-all duration-300 absolute md:relative right-0 top-0 bottom-0 shadow-lg md:shadow-none ${
              rightPanelExpanded ? 'w-[300px] md:w-[420px]' : 'w-0'
            }`}>
              <div className="flex border-b border-slate-100 bg-slate-50 shrink-0">
                {['json', 'settings', 'payload', 'mapping'].map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setInspectorTab(tab as any)}
                    className={`flex-1 py-3.5 text-[10px] font-bold uppercase tracking-widest border-b-2 transition ${
                      inspectorTab === tab 
                        ? 'border-orange-500 text-orange-600 bg-white font-extrabold' 
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-auto p-4 sm:p-6">
                {inspectorTab === 'json' && (
                  <div className="flex flex-col h-full gap-5">
                    {selectedNode ? (
                      <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 flex flex-col gap-4">
                        <div className="flex justify-between items-center">
                          <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5 uppercase tracking-wider">
                            <SettingsIcon size={14} className="text-orange-500" /> Properties: {selectedNode.type}
                          </h3>
                          <button 
                            onClick={() => setRightPanelExpanded(false)}
                            className="md:hidden text-slate-400 hover:text-slate-600"
                          >
                            <X size={16} />
                          </button>
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Node Title</label>
                          <input 
                            type="text"
                            value={selectedNode.data.label || ''}
                            onChange={(e) => {
                              const updatedNodes = nodes.map(n => n.id === selectedNode.id ? { ...n, data: { ...n.data, label: e.target.value } } : n);
                              setNodes(updatedNodes);
                              setSelectedNode(updatedNodes.find(n => n.id === selectedNode.id) || null);
                            }}
                            className="w-full text-xs font-medium border border-slate-200 rounded-xl p-3 focus:ring-1 focus:ring-orange-500 focus:outline-none bg-white"
                          />
                        </div>

                        {selectedNode.type === 'ScreenNode' && (
                          <div className="flex flex-col gap-3">
                            <div>
                              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Screen Header text</label>
                              <input 
                                type="text"
                                value={selectedNode.data.config?.title || ''}
                                onChange={(e) => updateSelectedNodeConfig('title', e.target.value)}
                                className="w-full text-xs font-medium border border-slate-200 rounded-xl p-3 focus:ring-1 focus:ring-orange-500 focus:outline-none bg-white"
                              />
                            </div>

                            <div>
                              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Layout</label>
                              <select 
                                value={selectedNode.data.config?.layout || 'SingleColumnLayout'}
                                onChange={(e) => updateSelectedNodeConfig('layout', e.target.value)}
                                className="w-full text-xs font-semibold border border-slate-200 rounded-xl p-3 focus:ring-1 focus:ring-orange-500 focus:outline-none bg-white"
                              >
                                <option value="SingleColumnLayout">Single Column Layout</option>
                                <option value="SplitLayout">Split Layout</option>
                              </select>
                            </div>

                            <div className="border-t border-slate-200 pt-3">
                              <div className="flex justify-between items-center mb-2">
                                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Form Components</span>
                                <button 
                                  onClick={addScreenField}
                                  className="text-[10px] font-bold text-orange-600 hover:underline flex items-center gap-0.5"
                                >
                                  <Plus size={10} /> Add Component
                                </button>
                              </div>

                              <div className="flex flex-col gap-2">
                                {(selectedNode.data.config?.children || []).map((field: any, idx: number) => (
                                  <div key={idx} className="bg-white p-3 rounded-xl border border-slate-200 flex flex-col gap-2 relative">
                                    <button 
                                      onClick={() => removeScreenField(idx)}
                                      className="absolute right-2 top-2 text-slate-400 hover:text-red-500"
                                    >
                                      <Trash2 size={12} />
                                    </button>

                                    <div className="grid grid-cols-2 gap-2">
                                      <div>
                                        <label className="text-[9px] font-bold text-slate-400">Type</label>
                                        <select
                                          value={field.type}
                                          onChange={(e) => updateScreenField(idx, 'type', e.target.value)}
                                          className="w-full text-[10px] border border-slate-200 rounded p-1 focus:outline-none bg-white"
                                        >
                                          <option value="TextHeader">Text Header</option>
                                          <option value="TextInput">Text Input</option>
                                          <option value="DatePicker">Date Picker</option>
                                          <option value="CheckboxGroup">Checkbox Group</option>
                                        </select>
                                      </div>
                                      <div>
                                        <label className="text-[9px] font-bold text-slate-400">Name (Key)</label>
                                        <input
                                          type="text"
                                          value={field.name || ''}
                                          onChange={(e) => updateScreenField(idx, 'name', e.target.value)}
                                          placeholder="field_key"
                                          className="w-full text-[10px] border border-slate-200 rounded p-1 focus:outline-none"
                                        />
                                      </div>
                                    </div>

                                    <div>
                                      <label className="text-[9px] font-bold text-slate-400">Label / Text Content</label>
                                      <input
                                        type="text"
                                        value={field.label || field.text || ''}
                                        onChange={(e) => updateScreenField(idx, field.type === 'TextHeader' ? 'text' : 'label', e.target.value)}
                                        className="w-full text-[10px] border border-slate-200 rounded p-1 focus:outline-none"
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        {selectedNode.type === 'ApiNode' && (
                          <div className="flex flex-col gap-3">
                            <div>
                              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Target URL</label>
                              <input 
                                type="text"
                                value={selectedNode.data.config?.url || ''}
                                onChange={(e) => updateSelectedNodeConfig('url', e.target.value)}
                                placeholder="https://api.domain.com/endpoint"
                                className="w-full text-xs font-medium border border-slate-200 rounded-xl p-3 focus:ring-1 focus:ring-orange-500 focus:outline-none bg-white"
                              />
                            </div>

                            <div>
                              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">HTTP Method</label>
                              <select 
                                value={selectedNode.data.config?.method || 'POST'}
                                onChange={(e) => updateSelectedNodeConfig('method', e.target.value)}
                                className="w-full text-xs font-semibold border border-slate-200 rounded-xl p-3 focus:ring-1 focus:ring-orange-500 focus:outline-none bg-white"
                              >
                                <option value="POST">POST</option>
                                <option value="GET">GET</option>
                              </select>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 text-center py-5 bg-slate-50 rounded-2xl border border-slate-100">
                        Click on any node on the visual canvas to configure properties.
                      </p>
                    )}

                    <div className="flex-1 flex flex-col min-h-[250px]">
                      <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                        <FileJson size={12} className="text-orange-500" /> Compiled Meta-Flow Schema JSON
                      </span>
                      <pre className="flex-1 bg-slate-950 text-orange-400 p-4 rounded-2xl text-[10px] font-mono overflow-auto border border-slate-800 shadow-inner max-h-[300px]">
                        {JSON.stringify(compileFlow(nodes, edges), null, 2)}
                      </pre>
                    </div>
                  </div>
                )}

                {inspectorTab === 'settings' && activeWorkflow && (
                  <div className="flex flex-col gap-4">
                    <div>
                      <label className="text-xs font-bold text-slate-600 block mb-1">Flow Name</label>
                      <input 
                        type="text" 
                        value={activeWorkflow.name}
                        onChange={(e) => setActiveWorkflow({ ...activeWorkflow, name: e.target.value })}
                        className="w-full text-xs font-medium border border-slate-200 rounded-xl p-3 focus:ring-1 focus:ring-orange-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-600 block mb-1">Description</label>
                      <textarea 
                        value={activeWorkflow.description}
                        onChange={(e) => setActiveWorkflow({ ...activeWorkflow, description: e.target.value })}
                        rows={4}
                        className="w-full text-xs font-medium border border-slate-200 rounded-xl p-3 focus:ring-1 focus:ring-orange-500 focus:outline-none resize-none"
                      />
                    </div>

                    <div className="border-t border-slate-100 pt-3">
                      <div className="flex justify-between items-center">
                        <div>
                          <label className="text-xs font-bold text-slate-700">Requires Outbound Endpoint</label>
                          <p className="text-[10px] text-slate-400 mt-0.5">Toggle server-side data exchanges</p>
                        </div>
                        <input 
                          type="checkbox"
                          checked={activeWorkflow.requiresEndpoint}
                          onChange={(e) => setActiveWorkflow({ ...activeWorkflow, requiresEndpoint: e.target.checked })}
                          className="w-4 h-4 rounded text-orange-500 border-slate-300 focus:ring-orange-500"
                        />
                      </div>
                    </div>

                    {activeWorkflow.requiresEndpoint && (
                      <div>
                        <label className="text-xs font-bold text-slate-600 block mb-1">Endpoint URI</label>
                        <input 
                          type="text" 
                          value={activeWorkflow.endpointUri}
                          onChange={(e) => setActiveWorkflow({ ...activeWorkflow, endpointUri: e.target.value })}
                          placeholder="https://api.yourdomain.com/flow-endpoint"
                          className="w-full text-xs font-medium border border-slate-200 rounded-xl p-3 focus:ring-1 focus:ring-orange-500 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                )}

                {inspectorTab === 'payload' && activeWorkflow && (
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 block">
                      Sample Data Exchange Payload (JSON)
                    </span>
                    <textarea
                      value={typeof activeWorkflow.samplePayload === 'object' ? JSON.stringify(activeWorkflow.samplePayload, null, 2) : activeWorkflow.samplePayload}
                      onChange={(e) => {
                        try {
                          const parsed = JSON.parse(e.target.value);
                          setActiveWorkflow({ ...activeWorkflow, samplePayload: parsed });
                        } catch (err) {
                          setActiveWorkflow({ ...activeWorkflow, samplePayload: e.target.value });
                        }
                      }}
                      rows={12}
                      className="w-full font-mono text-[10px] text-slate-700 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-1 focus:ring-orange-500"
                      placeholder={'{\n  "field": "value"\n}'}
                    />
                  </div>
                )}

                {inspectorTab === 'mapping' && activeWorkflow && (
                  <div className="flex flex-col gap-3">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-bold text-slate-700">Response Mapping Rules</span>
                      <button 
                        onClick={() => {
                          const mapping = [...(activeWorkflow.responseMapping || [])];
                          mapping.push({ sourceField: '', targetField: '', isRequired: false });
                          setActiveWorkflow({ ...activeWorkflow, responseMapping: mapping });
                        }}
                        className="text-[10px] font-bold text-orange-600 hover:underline flex items-center gap-0.5"
                      >
                        <Plus size={10} /> Add Rule
                      </button>
                    </div>

                    <div className="flex flex-col gap-2">
                      {(activeWorkflow.responseMapping || []).map((map, idx) => (
                        <div key={idx} className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col gap-2 relative">
                          <button
                            onClick={() => {
                              const mapping = [...(activeWorkflow.responseMapping || [])];
                              mapping.splice(idx, 1);
                              setActiveWorkflow({ ...activeWorkflow, responseMapping: mapping });
                            }}
                            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-red-500"
                          >
                            <Trash2 size={12} />
                          </button>

                          <div className="grid grid-cols-2 gap-2 mt-1">
                            <div>
                              <label className="text-[10px] font-semibold text-slate-400">Source Field</label>
                              <input 
                                type="text"
                                value={map.sourceField}
                                onChange={(e) => {
                                  const mapping = [...(activeWorkflow.responseMapping || [])];
                                  mapping[idx].sourceField = e.target.value;
                                  setActiveWorkflow({ ...activeWorkflow, responseMapping: mapping });
                                }}
                                placeholder="e.g., date"
                                className="w-full text-[10px] border border-slate-200 rounded-lg p-2 focus:outline-none bg-white"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-semibold text-slate-400">Target Field</label>
                              <input 
                                type="text"
                                value={map.targetField}
                                onChange={(e) => {
                                  const mapping = [...(activeWorkflow.responseMapping || [])];
                                  mapping[idx].targetField = e.target.value;
                                  setActiveWorkflow({ ...activeWorkflow, responseMapping: mapping });
                                }}
                                placeholder="e.g., booking.date"
                                className="w-full text-[10px] border border-slate-200 rounded-lg p-2 focus:outline-none bg-white"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
