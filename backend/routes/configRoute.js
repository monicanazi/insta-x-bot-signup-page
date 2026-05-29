const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  res.json({
    facebookAppId: process.env.APP_ID || '',
    instagramClientId: process.env.CLIENT_ID || ''
  });
});

module.exports = router;
