const express = require('express');
const router = express.Router();
const RagConfig = require('../models/RagConfig');
const ragService = require('../services/ragService');
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage() });

router.post('/config', async (req, res) => {
  try {
    const { tenentId, clientKey, instagramUsername, clientChatEnabled } = req.body;
    if (!tenentId) {
      return res.status(400).json({ error: 'tenentId is required' });
    }

    const config = await RagConfig.findOneAndUpdate(
      { tenentId },
      {
        tenentId,
        clientKey: clientKey || '',
        instagramUsername: instagramUsername || '',
        clientChatEnabled: clientChatEnabled !== undefined ? clientChatEnabled : false
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, config });
  } catch (error) {
    console.error('[businessRoutes] POST /config error:', error);
    res.status(500).json({ error: error.message });
  }
});

router.get('/config/:tenentId', async (req, res) => {
  try {
    const config = await RagConfig.findOne({ tenentId: req.params.tenentId });
    if (!config) {
      return res.status(404).json({ error: 'Config not found' });
    }
    res.json({ success: true, config });
  } catch (error) {
    console.error('[businessRoutes] GET /config error:', error);
    res.status(500).json({ error: error.message });
  }
});

router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    const { tenentId } = req.body;
    if (!tenentId || !req.file) {
      return res.status(400).json({ error: 'tenentId and file are required' });
    }

    const result = await ragService.uploadFile(tenentId, req.file.buffer, req.file.originalname);
    if (!result.success) {
      return res.status(500).json({ error: result.error });
    }

    res.json({ success: true, data: result.data });
  } catch (error) {
    console.error('[businessRoutes] POST /upload error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
