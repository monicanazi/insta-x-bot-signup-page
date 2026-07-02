const express = require("express");
const router = express.Router();
const {
  getWorkflows,
  getWorkflowById,
  createWorkflow,
  updateWorkflow,
  publishWorkflow,
  cloneWorkflow,
  archiveWorkflow
} = require("../controllers/workflowController");

const { tenantIsolation } = require("../middleware/subscriptionCheck");

// We'll pass authenticateJWT in routes.js when mounting this router, 
// and run tenantIsolation as route-specific middleware.

router.get("/", tenantIsolation, getWorkflows);
router.get("/:id", tenantIsolation, getWorkflowById);
router.post("/", tenantIsolation, createWorkflow);
router.put("/:id", tenantIsolation, updateWorkflow);
router.post("/:id/publish", tenantIsolation, publishWorkflow);
router.post("/:id/clone", tenantIsolation, cloneWorkflow);
router.post("/:id/archive", tenantIsolation, archiveWorkflow);

module.exports = router;
