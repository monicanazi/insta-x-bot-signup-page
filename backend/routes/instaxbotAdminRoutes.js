const express = require('express');
const router = express.Router();
const InstaxbotPlatformKey = require('../models/InstaxbotPlatformKey');
const instaxbotService = require('../services/instaxbotService');
const RagConfig = require('../models/RagConfig');

router.get('/customers', async (req, res) => {
  try {
    const result = await instaxbotService.listCustomers();
    res.json({ success: true, customers: result.customers || [] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/customers/:keyId', async (req, res) => {
  try {
    const { keyId } = req.params;
    const result = await instaxbotService.deleteCustomer(keyId);
    res.json({ success: true, message: `Customer ${keyId} deleted` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/platform-keys', async (req, res) => {
  try {
    const keys = await InstaxbotPlatformKey.find({}).select('-adminApiKey').sort({ createdAt: -1 });
    res.json({ success: true, keys });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/platform-keys', async (req, res) => {
  try {
    const { tenantId, adminApiKey, instagramUsername, description } = req.body;
    if (!tenantId || !adminApiKey) {
      return res.status(400).json({ success: false, error: 'tenantId and adminApiKey are required' });
    }

    const crypto = require('crypto');
    const platformToken = `ipt_${crypto.randomBytes(24).toString('hex')}`;

    const mapping = new InstaxbotPlatformKey({
      platformToken,
      tenantId,
      adminApiKey,
      instagramUsername: instagramUsername || '',
      description: description || '',
    });

    await mapping.save();

    res.status(201).json({
      success: true,
      message: 'Platform key created. This is the only time the token is shown.',
      platformToken,
      tenantId,
      instagramUsername: mapping.instagramUsername,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/platform-keys/:id', async (req, res) => {
  try {
    await InstaxbotPlatformKey.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Platform key deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
