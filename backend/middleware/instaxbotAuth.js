const InstaxbotPlatformKey = require('../models/InstaxbotPlatformKey');

async function instaxbotAuth(req, res, next) {
  const platformToken = req.headers['x-platform-token'] || req.headers['authorization']?.replace('Bearer ', '') || '';

  if (!platformToken) {
    return res.status(401).json({
      success: false,
      error: 'Platform token required',
      message: 'Please provide InstaxBot platform token in X-Platform-Token header or Authorization Bearer',
    });
  }

  const mapping = await InstaxbotPlatformKey.resolveKey(platformToken);
  if (!mapping) {
    return res.status(403).json({
      success: false,
      error: 'Invalid platform token',
      message: 'The provided InstaxBot platform token is not recognised or has been deactivated',
    });
  }

  req.instaxbot = {
    tenantId: mapping.tenantId,
    adminApiKey: mapping.adminApiKey,
    instagramUsername: mapping.instagramUsername,
    platformToken: mapping.platformToken,
  };

  next();
}

module.exports = { instaxbotAuth };
