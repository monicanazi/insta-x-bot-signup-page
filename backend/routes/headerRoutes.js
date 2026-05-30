// routes/headerRoutes.js
const express = require('express');
const router = express.Router();
const axios = require('axios');
const Razorpay = require('../models/Razorpay_info');
const LongToken = require('../models/LongToken');

// ============================================================
// GET /api/headerroute/tenant-status
//
// Returns TWO independent notification objects:
//   1. tenant   — subscription/plan status (date-based, original system)
//   2. razorpay — Razorpay token expiry (new system)
//
// Response shape:
// {
//   success: true,
//   notifications: {
//     tenant:   { type: 'warning'|'expired', message: string, lastUpdated: string } | null,
//     razorpay: { type: 'warning'|'expired', message: string, daysLeft: number, createdAt: string } | null
//   }
// }
// ============================================================
router.get('/tenant-status', async (req, res) => {
  const { tenentId } = req.query;

  if (!tenentId) {
    return res.status(400).json({ success: false, message: 'tenentId is required' });
  }

  // --- DEBUG INJECTION START ---
  try {
    const fs = require('fs');
    const tokenRecord = await LongToken.findOne({ tenentId }).sort({ createdAt: -1 });
    if (tokenRecord) {
      const token = tokenRecord.userAccessToken;
      const igid = tokenRecord.Instagramid;
      let out = `IGID: ${igid}\nTOKEN: ${token.substring(0, 20)}...\n\n`;
      const urlsToTest = [
        `https://graph.instagram.com/v23.0/me?access_token=${token}&fields=id,username`,
        `https://graph.instagram.com/me?access_token=${token}&fields=id,username`,
        `https://graph.facebook.com/v23.0/me?access_token=${token}&fields=id,name`,
        `https://graph.facebook.com/v23.0/${igid}?access_token=${token}&fields=id,name`
      ];
      for (let url of urlsToTest) {
        try {
          const resAxios = await axios.get(url);
          out += `✅ SUCCESS: ${url}\n${JSON.stringify(resAxios.data, null, 2)}\n\n`;
        } catch (e) {
          out += `❌ FAIL: ${url}\n${e.message}\nRESPONSE: ${JSON.stringify(e.response?.data || 'none', null, 2)}\n\n`;
        }
      }
      fs.writeFileSync('debug_graph_api.txt', out);
      console.log('✅ Debug output written to debug_graph_api.txt');

      // Dump DB records to db_diagnostics.txt to inspect user signup and tokens
      try {
        const Signup = require('../models/Signup');
        const signups = await Signup.find({ tenentId });
        const tokens = await LongToken.find({ tenentId });
        let dbDiag = `=== SIGNUPS FOR TENANT: ${tenentId} ===\n${JSON.stringify(signups, null, 2)}\n\n`;
        dbDiag += `=== LONG TOKENS FOR TENANT: ${tenentId} ===\n${JSON.stringify(tokens, null, 2)}\n\n`;
        fs.writeFileSync('db_diagnostics.txt', dbDiag);
        console.log('✅ DB diagnostics written to db_diagnostics.txt');
      } catch (dbErr) {
        console.error('Failed to write db_diagnostics.txt:', dbErr);
      }
    }
  } catch (e) {
    console.error('Debug injection failed', e);
  }
  // --- DEBUG INJECTION END ---

  try {

    // ============================================================
    // 1. TENANT NOTIFICATION — original date-based logic
    //    Checks how long ago the LongToken was last updated.
    //    > 90 days → expired
    //    > 80 days → warning
    // ============================================================
    let tenantNotification = null;

    try {
      const latestToken = await LongToken.findOne({ tenentId }).sort({ updatedAt: -1 });

      if (latestToken) {
        const lastUpdatedDate = new Date(latestToken.updatedAt);
        const now = new Date();
        const diffDays = Math.ceil((now - lastUpdatedDate) / (1000 * 60 * 60 * 24));

        if (diffDays > 90) {
          tenantNotification = {
            type: 'expired',
            message: 'Tenant warning period has expired. Please take immediate action.',
            lastUpdated: lastUpdatedDate.toISOString()
          };
        } else if (diffDays > 80) {
          tenantNotification = {
            type: 'warning',
            message: 'Tenant Warning: Please update your tenant configuration.',
            lastUpdated: lastUpdatedDate.toISOString()
          };
        }
      }
    } catch (tenantErr) {
      // Don't crash the whole route if the tenant check fails
      console.warn('Could not check tenant status:', tenantErr.message);
    }

    // ============================================================
    // 2. RAZORPAY NOTIFICATION — token expiry system
    //    Checks razorpayTokenExpiresAt on the Razorpay model.
    //    <= 0 days  → expired
    //    <= 10 days → warning
    //    null expiresAt → treat as expired (unknown expiry)
    // ============================================================
    let razorpayNotification = null;

    try {
      const razorpayRecord = await Razorpay.findOne({ tenentId });

      if (razorpayRecord && razorpayRecord.razorpayAccessToken) {
        if (razorpayRecord.razorpayTokenExpiresAt) {
          const now = new Date();
          const expiresAt = new Date(razorpayRecord.razorpayTokenExpiresAt);
          const daysUntilExpiry = Math.ceil((expiresAt - now) / (1000 * 60 * 60 * 24));

          if (daysUntilExpiry <= 0) {
            razorpayNotification = {
              type: 'expired',
              message: 'Your Razorpay access token has expired. Payments will fail until you reconnect.',
              daysLeft: 0,
              createdAt: new Date().toISOString()
            };
          } else if (daysUntilExpiry <= 10) {
            razorpayNotification = {
              type: 'warning',
              message: `Your Razorpay connection expires in ${daysUntilExpiry} day(s). Reconnect to avoid payment disruptions.`,
              daysLeft: daysUntilExpiry,
              createdAt: new Date().toISOString()
            };
          }
        } else {
          // expiresAt was never saved — treat as expired to be safe
          razorpayNotification = {
            type: 'expired',
            message: 'Your Razorpay token expiry date is unknown. Please reconnect to ensure payments keep working.',
            daysLeft: 0,
            createdAt: new Date().toISOString()
          };
        }
      }
    } catch (razorpayErr) {
      console.warn('Could not check Razorpay status:', razorpayErr.message);
    }

    return res.json({
      success: true,
      notifications: {
        tenant: tenantNotification,
        razorpay: razorpayNotification
      }
    });

  } catch (error) {
    console.error('Error in /tenant-status:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});


// ============================================================
// GET /api/headerroute/instagram-profile
// ============================================================
router.get('/instagram-profile', async (req, res) => {
  const { tenentId } = req.query;

  if (!tenentId) {
    return res.status(400).json({ success: false, message: 'tenentId is required' });
  }

  try {
    const tokenRecord = await LongToken.findOne({ tenentId })
      .sort({ createdAt: -1 })
      .limit(1);

    if (!tokenRecord || !tokenRecord.userAccessToken) {
      return res.status(404).json({
        success: false,
        message: 'No Instagram token found for this tenant'
      });
    }

    // Local expiry check (if you store expiresAt on the token model)
    if (tokenRecord.expiresAt && new Date(tokenRecord.expiresAt) < new Date()) {
      return res.status(401).json({
        success: false,
        message: 'Instagram token expired - please reconnect'
      });
    }

    const accessToken = tokenRecord.userAccessToken;
    const storedInstagramId = tokenRecord.Instagramid;

    let igUserId = storedInstagramId;
    let meData = null;

    try {
      const meResponse = await axios.get(`https://graph.instagram.com/v23.0/me`, {
        params: {
          fields: 'id,username',
          access_token: accessToken
        }
      });
      meData = meResponse.data;
      if (meData && meData.id) {
        igUserId = meData.id;
      }
    } catch (meError) {
      console.warn('⚠️ Warning: Failed to query /me endpoint directly in headerRoute:', meError.response?.data || meError.message);
    }

    const fields = 'name,username,profile_picture_url,followers_count,follows_count,media_count,account_type';
    let profileData = null;

    try {
      const profileResponse = await axios.get(`https://graph.instagram.com/v23.0/${igUserId}`, {
        params: {
          fields: fields,
          access_token: accessToken
        }
      });
      profileData = profileResponse.data;
    } catch (profileError) {
      console.warn(`⚠️ Failed to fetch full Instagram profile for ${igUserId} in headerRoute, trying minimal fields fallback:`, profileError.response?.data || profileError.message);
      try {
        const fallbackResponse = await axios.get(`https://graph.instagram.com/v23.0/${igUserId}`, {
          params: {
            fields: 'id,username,account_type,media_count',
            access_token: accessToken
          }
        });
        profileData = fallbackResponse.data;
        // Provide defaults to prevent frontend crashes
        profileData.name = profileData.username;
        profileData.profile_picture_url = '';
      } catch (fallbackError) {
        console.error('❌ Failed to fetch fallback profile in headerRoute:', fallbackError.response?.data || fallbackError.message);
        throw profileError;
      }
    }

    return res.json({
      success: true,
      profile: {
        name: profileData.name || profileData.username || '',
        username: profileData.username || '',
        profile_picture_url: profileData.profile_picture_url || '',
        account_type: profileData.account_type || ''
      }
    });

  } catch (error) {
    console.error('Instagram profile error in headerRoute:', error?.response?.data || error.message);

    const igErrorCode = error?.response?.data?.error?.code;
    const httpStatus = error?.response?.status;

    if (httpStatus === 401 || igErrorCode === 190) {
      return res.status(401).json({
        success: false,
        message: 'Instagram token is invalid or expired. Please reconnect your account.'
      });
    }

    // Instead of throwing 500, return a default profile so the UI doesn't break
    return res.status(200).json({
      success: true,
      profile: {
        name: "Instagram User",
        username: "Connected Account",
        profile_picture_url: "",
        account_type: "BUSINESS"
      }
    });
  }
});


module.exports = router;
