const Workflow = require("../models/Workflow");

// ── GET /api/workflows ────────────────────────────────────────────────────────
const getWorkflows = async (req, res) => {
  try {
    const tenentId = req.user?.tenentId;
    if (!tenentId) {
      return res.status(400).json({ success: false, message: "Tenant ID missing" });
    }

    const { status } = req.query;
    const filter = { tenentId };
    if (status) {
      filter.status = status;
    } else {
      filter.status = { $ne: 'archived' }; // Default: exclude archived
    }

    const workflows = await Workflow.find(filter).sort({ updatedAt: -1 });
    return res.json({ success: true, workflows });
  } catch (err) {
    console.error("getWorkflows error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── GET /api/workflows/:id ───────────────────────────────────────────────────
const getWorkflowById = async (req, res) => {
  try {
    const tenentId = req.user?.tenentId;
    const { id } = req.params;

    if (!tenentId) {
      return res.status(400).json({ success: false, message: "Tenant ID missing" });
    }

    const workflow = await Workflow.findOne({ _id: id, tenentId });
    if (!workflow) {
      return res.status(404).json({ success: false, message: "Workflow not found" });
    }

    return res.json({ success: true, workflow });
  } catch (err) {
    console.error("getWorkflowById error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── POST /api/workflows ──────────────────────────────────────────────────────
const createWorkflow = async (req, res) => {
  try {
    const tenentId = req.user?.tenentId;
    if (!tenentId) {
      return res.status(400).json({ success: false, message: "Tenant ID missing" });
    }

    const { name, description, requiresEndpoint, endpointUri } = req.body;
    if (!name) {
      return res.status(400).json({ success: false, message: "Workflow name is required" });
    }

    // Default trigger node and start screen to populate a fresh visual builder canvas
    const defaultNodes = [
      {
        id: 'node_trigger',
        type: 'TriggerNode',
        position: { x: 250, y: 100 },
        data: { label: 'Start Trigger', config: { triggerType: 'keyword', keywords: '' }, validationErrors: [] }
      },
      {
        id: 'node_start',
        type: 'ScreenNode',
        position: { x: 250, y: 250 },
        data: { label: 'Entry Screen', config: { title: 'Welcome', layout: 'SingleColumnLayout', children: [] }, validationErrors: [] }
      }
    ];

    const defaultEdges = [
      { id: 'edge_trigger_start', source: 'node_trigger', target: 'node_start' }
    ];

    const newWorkflow = new Workflow({
      name,
      tenentId,
      description: description || '',
      requiresEndpoint: requiresEndpoint || false,
      endpointUri: endpointUri || '',
      visualLayout: {
        nodes: defaultNodes,
        edges: defaultEdges
      },
      generatedJson: {
        version: "7.3",
        data_api_version: "3.0",
        routing_model: {
          "START": []
        },
        screens: [
          {
            id: "START",
            title: "Welcome",
            terminal: true,
            layout: {
              type: "SingleColumnLayout",
              children: []
            }
          }
        ]
      }
    });

    const saved = await newWorkflow.save();
    return res.status(201).json({ success: true, workflow: saved });
  } catch (err) {
    console.error("createWorkflow error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── PUT /api/workflows/:id ────────────────────────────────────────────────────
const updateWorkflow = async (req, res) => {
  try {
    const tenentId = req.user?.tenentId;
    const { id } = req.params;

    if (!tenentId) {
      return res.status(400).json({ success: false, message: "Tenant ID missing" });
    }

    const { name, description, requiresEndpoint, endpointUri, visualLayout, generatedJson, responseMapping, samplePayload } = req.body;

    const workflow = await Workflow.findOne({ _id: id, tenentId });
    if (!workflow) {
      return res.status(404).json({ success: false, message: "Workflow not found" });
    }

    if (name !== undefined) workflow.name = name;
    if (description !== undefined) workflow.description = description;
    if (requiresEndpoint !== undefined) workflow.requiresEndpoint = requiresEndpoint;
    if (endpointUri !== undefined) workflow.endpointUri = endpointUri;
    if (visualLayout !== undefined) workflow.visualLayout = visualLayout;
    if (generatedJson !== undefined) workflow.generatedJson = generatedJson;
    if (responseMapping !== undefined) workflow.responseMapping = responseMapping;
    if (samplePayload !== undefined) workflow.samplePayload = samplePayload;

    // Reset status to draft if visual layout changes are made
    if (visualLayout !== undefined && workflow.status === 'published') {
      workflow.status = 'draft';
    }

    const saved = await workflow.save();
    return res.json({ success: true, workflow: saved });
  } catch (err) {
    console.error("updateWorkflow error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── POST /api/workflows/:id/publish ───────────────────────────────────────────
const publishWorkflow = async (req, res) => {
  try {
    const tenentId = req.user?.tenentId;
    const { id } = req.params;

    if (!tenentId) {
      return res.status(400).json({ success: false, message: "Tenant ID missing" });
    }

    const workflow = await Workflow.findOne({ _id: id, tenentId });
    if (!workflow) {
      return res.status(404).json({ success: false, message: "Workflow not found" });
    }

    // Perform validation rules
    if (workflow.requiresEndpoint && !workflow.endpointUri) {
      return res.status(400).json({ 
        success: false, 
        message: "Publishing failed: Publishing without specifying 'endpoint_uri' is forbidden when endpoint is required." 
      });
    }

    if (!workflow.generatedJson || !workflow.generatedJson.screens || workflow.generatedJson.screens.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: "Publishing failed: Workflow has no screens defined." 
      });
    }

    // Standard increment and status update
    workflow.status = 'published';
    workflow.version += 1;

    const saved = await workflow.save();
    return res.json({ success: true, workflow: saved });
  } catch (err) {
    console.error("publishWorkflow error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── POST /api/workflows/:id/clone ─────────────────────────────────────────────
const cloneWorkflow = async (req, res) => {
  try {
    const tenentId = req.user?.tenentId;
    const { id } = req.params;

    if (!tenentId) {
      return res.status(400).json({ success: false, message: "Tenant ID missing" });
    }

    const workflow = await Workflow.findOne({ _id: id, tenentId });
    if (!workflow) {
      return res.status(404).json({ success: false, message: "Workflow not found" });
    }

    const cloned = new Workflow({
      name: `${workflow.name} Copy`,
      tenentId,
      description: workflow.description,
      status: 'draft',
      version: 1,
      requiresEndpoint: workflow.requiresEndpoint,
      endpointUri: workflow.endpointUri,
      visualLayout: workflow.visualLayout,
      generatedJson: workflow.generatedJson,
      responseMapping: workflow.responseMapping,
      samplePayload: workflow.samplePayload
    });

    const saved = await cloned.save();
    return res.status(201).json({ success: true, workflow: saved });
  } catch (err) {
    console.error("cloneWorkflow error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── POST /api/workflows/:id/archive ───────────────────────────────────────────
const archiveWorkflow = async (req, res) => {
  try {
    const tenentId = req.user?.tenentId;
    const { id } = req.params;

    if (!tenentId) {
      return res.status(400).json({ success: false, message: "Tenant ID missing" });
    }

    const workflow = await Workflow.findOne({ _id: id, tenentId });
    if (!workflow) {
      return res.status(404).json({ success: false, message: "Workflow not found" });
    }

    workflow.status = 'archived';
    const saved = await workflow.save();
    return res.json({ success: true, workflow: saved });
  } catch (err) {
    console.error("archiveWorkflow error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

module.exports = {
  getWorkflows,
  getWorkflowById,
  createWorkflow,
  updateWorkflow,
  publishWorkflow,
  cloneWorkflow,
  archiveWorkflow
};
