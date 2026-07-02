const mongoose = require('mongoose');

const responseMappingSchema = new mongoose.Schema({
  sourceField: { type: String, required: true },
  targetField: { type: String, required: true },
  isRequired: { type: Boolean, default: false }
});

const workflowSchema = new mongoose.Schema({
  name: { type: String, required: true },
  tenentId: { type: String, required: true }, // Aligning with the "tenentId" spelling used in CommentAutomationRule.js
  description: { type: String, default: '' },
  status: { 
    type: String, 
    enum: ['draft', 'published', 'archived'], 
    default: 'draft' 
  },
  version: { type: Number, default: 1 },
  metaFlowId: { type: String, default: '' },
  entryScreen: { type: String, default: 'START' },
  requiresEndpoint: { type: Boolean, default: false },
  endpointUri: { type: String, default: '' },
  
  // Storage for React Flow configuration on the UI canvas
  visualLayout: {
    nodes: { type: Array, default: [] },
    edges: { type: Array, default: [] }
  },

  // Auto-compiled executable Meta Flow JSON payload
  generatedJson: { type: Object, default: {} },
  
  // Custom response configurations
  responseMapping: [responseMappingSchema],
  samplePayload: { type: Object, default: {} }
}, { timestamps: true });

const Workflow = mongoose.model('Workflow', workflowSchema);
module.exports = Workflow;
