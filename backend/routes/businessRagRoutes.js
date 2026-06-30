const express = require('express');
const router = express.Router();
const axios = require('axios');
const FormData = require('form-data');
const multer = require('multer');
const mongoose = require('mongoose');

const upload = multer({ storage: multer.memoryStorage() });

const BUSINESS_RAG_URL = process.env.BUSINESS_RAG_URL || 'https://chattu.gowhats.in';
const YOWHATS_ADMIN_KEY = process.env.YOWHATS_ADMIN_KEY || process.env.ADMIN_API_KEY || '';

/**
 * Ensure the tenant has a real ywk_live_c... client key.
 * Auto-provisions one via POST /admin/keys on first access.
 */
async function ensureClientKey(tenentId) {
  const db = mongoose.connection.db;
  const coll = db.collection('tenants');

  const tenant = await coll.findOne({ tenentId });
  if (tenant && tenant.clientKey) {
    return tenant;
  }

  // No client key yet — provision one via the Python admin API
  if (!YOWHATS_ADMIN_KEY) {
    throw new Error('YOWHATS_ADMIN_KEY not configured — cannot auto-provision client keys');
  }

  const res = await axios.post(`${BUSINESS_RAG_URL}/admin/keys`, {
    role: 'client',
    label: `Tenant - ${tenentId}`,
    metadata: { platform: 'instagram', tenentId },
  }, {
    headers: {
      'X-API-Key': YOWHATS_ADMIN_KEY,
      'Content-Type': 'application/json',
    },
    timeout: 15000,
  });

  const { key, key_id } = res.data;

  await coll.updateOne(
    { tenentId },
    {
      $set: {
        tenentId,
        clientKey: key,
        clientKeyId: key_id,
        provisionedAt: new Date(),
      },
    },
    { upsert: true },
  );

  console.log(`[businessRagRoutes] Provisioned client key for tenant ${tenentId}: key_id=${key_id}`);
  return { tenentId, clientKey: key, clientKeyId: key_id };
}

/**
 * Save or update a client-provided RAG API key in the tenants collection.
 */
async function saveClientKey(tenentId, clientKey) {
  const db = mongoose.connection.db;
  const coll = db.collection('tenants');
  await coll.updateOne(
    { tenentId },
    {
      $set: {
        tenentId,
        clientKey,
        clientKeyId: 'user_provided',
        provisionedAt: new Date(),
      },
    },
    { upsert: true },
  );
}

/**
 * Middleware: ensures req.ragClientKey is set before proxying to the RAG service.
 * If the client sends X-RAG-Client-Key, it saves/updates it in the DB and uses it.
 */
async function ragAuth(req, res, next) {
  try {
    const userClientKey = req.headers['x-rag-client-key'];
    if (userClientKey) {
      await saveClientKey(req.user.tenentId, userClientKey);
      req.ragClientKey = userClientKey;
      return next();
    }
    const tenant = await ensureClientKey(req.user.tenentId);
    req.ragClientKey = tenant.clientKey;
    next();
  } catch (error) {
    console.error('[businessRagRoutes] ragAuth error:', error.message);
    res.status(502).json({ error: 'RAG provisioning failed', message: error.message });
  }
}

/**
 * Proxy an authenticated request to the Python Business RAG API.
 * Uses the real ywk_live_c... client key from the tenant record.
 */
async function proxyToRag(req, res, method, path, options = {}) {
  try {
    const url = `${BUSINESS_RAG_URL}${path}`;
    const headers = {
      'X-API-Key': req.ragClientKey,
      ...(options.headers || {}),
    };

    const response = await axios({
      method,
      url,
      headers,
      data: options.data,
      params: options.params,
      responseType: 'json',
      timeout: options.timeout || 60000,
      validateStatus: () => true,
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
    });

    res.status(response.status).json(response.data);
  } catch (error) {
    console.error(`[businessRagRoutes] proxy error ${method} ${path}:`, error.message);
    res.status(500).json({ error: 'RAG service error', message: error.message });
  }
}

// POST /api/business/rag/client-key — Save or update a user-provided client API key
router.post('/client-key', async (req, res) => {
  try {
    const { clientKey } = req.body;
    if (!clientKey) {
      return res.status(400).json({ error: 'clientKey is required' });
    }
    await saveClientKey(req.user.tenentId, clientKey.trim());
    res.json({ success: true, message: 'Client API key saved successfully' });
  } catch (error) {
    console.error('[businessRagRoutes] save client key error:', error.message);
    res.status(500).json({ error: 'Failed to save client key', message: error.message });
  }
});

// ── All routes require ragAuth (auto-provisions client key) ─────────────────

// POST /api/business/rag/chat — Test a query against your own RAG namespace
router.post('/chat', ragAuth, async (req, res) => {
  const { user_id, message } = req.body;
  if (!user_id || !message) {
    return res.status(400).json({ error: 'user_id and message are required' });
  }
  await proxyToRag(req, res, 'POST', '/chat', {
    data: { user_id, message },
    timeout: 30000,
  });
});

// POST /api/business/rag/upload — Upload a file to your own RAG namespace
router.post('/upload', ragAuth, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'file is required' });
  }
  const form = new FormData();
  form.append('file', req.file.buffer, {
    filename: req.file.originalname,
    contentType: req.file.mimetype,
  });
  await proxyToRag(req, res, 'POST', '/client/ingest', {
    data: form,
    headers: form.getHeaders(),
    timeout: 120000,
  });
});

// POST /api/business/rag/upload-content — Upload text content directly
router.post('/upload-content', ragAuth, async (req, res) => {
  const { filename, content } = req.body;
  if (!content) {
    return res.status(400).json({ error: 'content is required' });
  }
  const form = new FormData();
  form.append('file', Buffer.from(content), {
    filename: filename || 'knowledge_base.txt',
    contentType: 'text/plain',
  });
  await proxyToRag(req, res, 'POST', '/client/ingest', {
    data: form,
    headers: form.getHeaders(),
    timeout: 120000,
  });
});

// GET /api/business/rag/files — List your uploaded files
router.get('/files', ragAuth, async (req, res) => {
  await proxyToRag(req, res, 'GET', '/client/ingest/files', { timeout: 10000 });
});

// DELETE /api/business/rag/files/:filename — Delete your uploaded file and namespace
router.delete('/files/:filename', ragAuth, async (req, res) => {
  await proxyToRag(req, res, 'DELETE', `/client/ingest/files/${encodeURIComponent(req.params.filename)}`, { timeout: 10000 });
});

// GET /api/business/rag/usage — View your usage statistics
router.get('/usage', ragAuth, async (req, res) => {
  await proxyToRag(req, res, 'GET', '/client/usage', { timeout: 10000 });
});

// GET /api/business/rag/history/:userId — View conversation history for a user
router.get('/history/:userId', ragAuth, async (req, res) => {
  const limit = req.query.limit || 10;
  await proxyToRag(req, res, 'GET', `/history/${encodeURIComponent(req.params.userId)}?limit=${limit}`, { timeout: 10000 });
});

// GET /api/business/rag/health — Check if the RAG service is running (no auth needed)
router.get('/health', async (req, res) => {
  try {
    const response = await axios.get(`${BUSINESS_RAG_URL}/health`, { timeout: 5000 });
    res.json(response.data);
  } catch (error) {
    res.status(503).json({ status: 'offline', service: 'instaxbot-business-api' });
  }
});

module.exports = router;
