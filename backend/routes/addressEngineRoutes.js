const express = require('express');
const router = express.Router();
const cors = require('cors');
const addressEngineController = require('../controllers/addressEngineController');

// Support Cross-Origin checkout requests from WhatsApp iframe, Instagram webview, and local web servers
router.use(cors({
  origin: '*'
}));

/**
 * GET /api/address-engine/autofill
 * Fetches default/latest address for phone-first checkout autofill.
 */
router.get('/autofill', addressEngineController.getAutofillAddress);

/**
 * POST /api/address-engine/save-address
 * Saves/updates client profile address after order placement.
 */
router.post('/save-address', express.json(), addressEngineController.saveAddress);

module.exports = router;
