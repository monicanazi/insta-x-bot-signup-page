const addressEngineService = require('../services/addressEngineService');
const SecurityAccessToken = require('../models/SecurityAccessToken');

/**
 * Helper to verify that the buyer session token is valid for this tenant
 */
const verifyToken = async (tenentId, securityAccessToken) => {
  if (!tenentId || !securityAccessToken) return false;
  const tokenData = await SecurityAccessToken.findOne({
    tenentId,
    securityaccessToken: securityAccessToken
  });
  return !!tokenData;
};

/**
 * GET /api/address-engine/autofill
 * Query: phone, tenentId, securityAccessToken
 */
const getAutofillAddress = async (req, res) => {
  const { phone, tenentId, securityAccessToken } = req.query;

  if (!phone || !tenentId || !securityAccessToken) {
    return res.status(400).json({ success: false, message: 'Missing required query parameters' });
  }

  // Validate phone format (10 digits)
  const cleanPhone = phone.trim();
  if (!/^\d{10}$/.test(cleanPhone)) {
    return res.status(400).json({ success: false, message: 'Invalid phone number format' });
  }

  try {
    // 1. Session check to prevent scraping/unauthorized lookups
    const isValidSession = await verifyToken(tenentId, securityAccessToken);
    if (!isValidSession) {
      return res.status(401).json({ success: false, message: 'Invalid buyer security token' });
    }

    // 2. Fetch customer from service
    const customer = await addressEngineService.findCustomer(tenentId, cleanPhone);
    if (!customer || !customer.addresses || customer.addresses.length === 0) {
      return res.json({ success: true, found: false });
    }

    // 3. Find default address, fallback to latest used address
    let targetAddress = customer.addresses.find(a => a.isDefault);
    if (!targetAddress) {
      // Sort by lastUsedAt descending
      const sorted = [...customer.addresses].sort((a, b) => new Date(b.lastUsedAt).getTime() - new Date(a.lastUsedAt).getTime());
      targetAddress = sorted[0];
    }

    return res.json({
      success: true,
      found: true,
      data: {
        name: targetAddress.name || '',
        address: targetAddress.address || '',
        pinCode: targetAddress.pinCode || '',
        city: targetAddress.city || '',
        state: targetAddress.state || '',
        country: targetAddress.country || 'India',
        shippingPartner: targetAddress.shippingPartner || null
      }
    });

  } catch (error) {
    console.error('getAutofillAddress controller error:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving address' });
  }
};

/**
 * POST /api/address-engine/save-address
 * Body: tenentId, securityAccessToken, phone, shippingDetails
 */
const saveAddress = async (req, res) => {
  const { tenentId, securityAccessToken, phone, shippingDetails } = req.body;

  if (!tenentId || !securityAccessToken || !phone || !shippingDetails) {
    return res.status(400).json({ success: false, message: 'Missing required body parameters' });
  }

  const cleanPhone = phone.trim();
  if (!/^\d{10}$/.test(cleanPhone)) {
    return res.status(400).json({ success: false, message: 'Invalid phone number format' });
  }

  try {
    // 1. Session check
    const isValidSession = await verifyToken(tenentId, securityAccessToken);
    if (!isValidSession) {
      return res.status(401).json({ success: false, message: 'Invalid buyer security token' });
    }

    // 2. Process upsert inside service
    const savedCustomer = await addressEngineService.saveOrUpdateAddress(tenentId, cleanPhone, shippingDetails);

    return res.status(200).json({
      success: true,
      message: 'Address information synchronized successfully',
      customer: {
        phone: savedCustomer.phone,
        name: savedCustomer.name,
        addressesCount: savedCustomer.addresses.length
      }
    });

  } catch (error) {
    console.error('saveAddress controller error:', error);
    return res.status(500).json({ success: false, message: 'Server error saving address' });
  }
};

module.exports = {
  getAutofillAddress,
  saveAddress
};
