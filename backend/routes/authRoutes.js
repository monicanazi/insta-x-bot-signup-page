require("dotenv").config();
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const Signup = require('../models/Signup');
const LongToken = require('../models/LongToken');
const { v4: uuidv4 } = require('uuid');
const axios = require('axios');
const {
  OTP_TTL_SECONDS,
  VERIFIED_TTL_SECONDS,
  saveOtp,
  getOtp,
  deleteOtp,
  saveVerifiedSession,
  getVerifiedSession,
  deleteVerifiedSession,
} = require('../services/otpStore');
const {
  buildWhatsappPhoneNumber,
  sanitizeCountryCode,
  sanitizePhoneNumber,
  sendOtpTemplate,
} = require('../services/whatsappOtpService');
const SECRET_KEY = process.env.JWT_SECRET_KEY;
const WS_SECRET_KEY = process.env.WS_SECRET_KEY;

const OTP_LENGTH = 6;
const MAX_OTP_ATTEMPTS = parseInt(process.env.WHATSAPP_OTP_MAX_ATTEMPTS || '5', 10);

function generateOtpCode() {
  return crypto.randomInt(10 ** (OTP_LENGTH - 1), 10 ** OTP_LENGTH).toString();
}

function getPhoneDetails(countryCode, phoneNumber) {
  const normalizedCountryCode = `+${sanitizeCountryCode(countryCode)}`;
  const normalizedPhoneNumber = sanitizePhoneNumber(phoneNumber);
  const whatsappNumber = buildWhatsappPhoneNumber(countryCode, phoneNumber);

  return {
    normalizedCountryCode,
    normalizedPhoneNumber,
    whatsappNumber,
  };
}

router.post('/send-otp', async (req, res) => {
  try {
    const { countryCode, phoneNumber } = req.body;
    const { normalizedCountryCode, normalizedPhoneNumber, whatsappNumber } = getPhoneDetails(countryCode, phoneNumber);

    if (!normalizedPhoneNumber || !sanitizeCountryCode(countryCode)) {
      return res.status(400).json({ error: 'Valid country code and phone number are required' });
    }

    const otpCode = generateOtpCode();

    await sendOtpTemplate({
      phoneNumber: whatsappNumber,
      otpCode,
    });

    saveOtp(whatsappNumber, {
      code: otpCode,
      phoneNumber: whatsappNumber,
      countryCode: normalizedCountryCode,
      localPhoneNumber: normalizedPhoneNumber,
      attempts: 0,
      createdAt: Date.now(),
    });

    res.status(200).json({
      message: 'OTP sent successfully to WhatsApp',
      expiresInSeconds: OTP_TTL_SECONDS,
    });
  } catch (error) {
    console.error('Send OTP error:', error.response?.data || error.message || error);
    res.status(500).json({
      error: error.response?.data?.error?.message || 'Failed to send OTP on WhatsApp',
    });
  }
});

router.post('/verify-otp', async (req, res) => {
  try {
    const { countryCode, phoneNumber, otpCode } = req.body;
    const { normalizedCountryCode, normalizedPhoneNumber, whatsappNumber } = getPhoneDetails(countryCode, phoneNumber);

    if (!otpCode) {
      return res.status(400).json({ error: 'OTP code is required' });
    }

    const otpRecord = getOtp(whatsappNumber);
    if (!otpRecord) {
      return res.status(400).json({ error: 'OTP expired or not found. Please request a new code.' });
    }

    if (otpRecord.attempts >= MAX_OTP_ATTEMPTS) {
      deleteOtp(whatsappNumber);
      return res.status(429).json({ error: 'Too many invalid attempts. Please request a new OTP.' });
    }

    if (String(otpCode).trim() !== otpRecord.code) {
      otpRecord.attempts += 1;
      saveOtp(whatsappNumber, otpRecord);
      return res.status(400).json({ error: 'Invalid OTP code' });
    }

    const otpSessionId = uuidv4();
    saveVerifiedSession(otpSessionId, {
      phoneNumber: whatsappNumber,
      countryCode: normalizedCountryCode,
      localPhoneNumber: normalizedPhoneNumber,
      verifiedAt: Date.now(),
    });
    deleteOtp(whatsappNumber);

    res.status(200).json({
      message: 'Phone number verified successfully',
      otpSessionId,
      verifiedForSeconds: VERIFIED_TTL_SECONDS,
    });
  } catch (error) {
    console.error('Verify OTP error:', error);
    res.status(500).json({ error: 'Failed to verify OTP' });
  }
});

// User signup
router.post('/signup', async (req, res) => {
  try {
    const { name, email, password, countryCode, phoneNumber, otpSessionId } = req.body;
    const { normalizedCountryCode, normalizedPhoneNumber, whatsappNumber } = getPhoneDetails(countryCode, phoneNumber);

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email and password are required' });
    }

    if (!normalizedPhoneNumber || !sanitizeCountryCode(countryCode)) {
      return res.status(400).json({ error: 'Valid phone number is required' });
    }

    if (!otpSessionId) {
      return res.status(400).json({ error: 'Phone verification is required before signup' });
    }

    const verifiedSession = getVerifiedSession(otpSessionId);
    if (!verifiedSession) {
      return res.status(400).json({ error: 'Phone verification expired. Please verify again.' });
    }

    if (verifiedSession.phoneNumber !== whatsappNumber) {
      return res.status(400).json({ error: 'Verified phone number does not match signup request' });
    }
    
    // Check if email already exists
    const existingEmail = await Signup.findOne({ email });
    if (existingEmail) {
      return res.status(400).json({ error: 'Email ID already registered' });
    }

    const existingPhone = await Signup.findOne({ whatsappNumber });
    if (existingPhone) {
      return res.status(400).json({ error: 'Phone number already registered' });
    }
    
    // Generate tenant ID
    const tenentId = uuidv4();
    
    // Check if user should be admin
    const isAdmin = email === 'dev.vaseegrah@gmail.com';
    const plan = isAdmin ? 'Pro' : 'Free';
    
    // Create new user
    const newsignup = new Signup({ 
      name, 
      email, 
      password, 
      countryCode: normalizedCountryCode,
      phoneNumber: normalizedPhoneNumber,
      whatsappNumber,
      tenentId,
      isAdmin,
      plan,
      blocked: false
    });
    
    await newsignup.save();
    deleteVerifiedSession(otpSessionId);
    
    res.status(201).json({ 
      message: 'User registered successfully', 
      alertMessage: 'You have been registered successfully!' 
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Failed to register user' });
  }
});

// User login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    const logindata = await Signup.findOne({ email });
    if (!logindata) {
      return res.status(400).json({ error: 'User not found' });
    }
    if (!(password === logindata.password)) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    const isAdmin = logindata.isAdmin;
    const blocked = logindata.blocked;
    const type = logindata.type;
    const plan = logindata.plan || 'Free';
    const token = jwt.sign(
      { email, password, tenentId: logindata.tenentId,isAdmin}, 
      SECRET_KEY
    );
    
    console.log("isAdmin",isAdmin);
    console.log("blocked",blocked);
    const wstoken = jwt.sign({ email, password, tenentId: logindata.tenentId,isAdmin}, WS_SECRET_KEY);
    res.status(200).json({ 
      message: 'Login successful', 
      userId: String(logindata._id),
      tenentId: logindata.tenentId, 
      token ,
      wstoken,
      isAdmin,
      blocked,
      type,
      plan
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to log in' });
  }
});

router.get('/users', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const decoded = jwt.verify(token, SECRET_KEY);
    if (!decoded.isAdmin) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const users = await Signup.find({ isAdmin: false }, '-password');
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

router.put('/users/:userId/block', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const decoded = jwt.verify(token, SECRET_KEY);
    if (!decoded.isAdmin) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const userId = req.params.userId;
    const { currentStatus } = req.body;

    // Find user by _id
    const user = await Signup.findById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Toggle blocked status
    user.blocked = !currentStatus;
    await user.save();

    // If blocking user (changing from unblocked to blocked)
    if (!currentStatus) {
      try {
        const latestToken = await LongToken.findOne({ tenentId: user.tenentId })
          .sort({ createdAt: -1 })
          .limit(1);

        if (latestToken) {
          const instagramId = latestToken.Instagramid;
          const accessToken = latestToken.userAccessToken;
          const APP_ID = process.env.APP_ID;

          if (instagramId && accessToken) {
            // First attempt with user_id
            try {
              const response = await axios.delete(
                `https://graph.instagram.com/v23.0/${instagramId}/subscribed_apps`,
                {
                  headers: {
                    'Authorization': `Bearer ${accessToken}`
                  }
                }
              );
              console.log('Successfully unsubscribed from webhooks:', response.data);
            } catch (error) {
              console.error('Failed to unsubscribe with Instagram ID:', error);
            }
          }
        }
      } catch (webhookError) {
        console.error('Failed to unsubscribe from webhooks:', webhookError);
      }
    }
    else{
      try {
        const latestToken = await LongToken.findOne({ tenentId: user.tenentId })
          .sort({ createdAt: -1 })
          .limit(1);

        if (latestToken) {
          const instagramId = latestToken.Instagramid;
          const accessToken = latestToken.userAccessToken;
          const APP_ID = process.env.APP_ID;

          if (instagramId && accessToken) {
            // First attempt with user_id
            try {
              const subscribeResponse = await axios.post(
                `https://graph.instagram.com/v23.0/${instagramId}/subscribed_apps`,
                null,  // no request body needed
                {
                  params: {
                    subscribed_fields: 'messages,message_reactions,messaging_postbacks,messaging_referral,messaging_seen',
                    access_token: accessToken
                  }
                }
              );
              console.log('Webhook subscription successful:', subscribeResponse.data)
            } catch (error) {
              console.error('Failed to subscribe with Instagram ID:', error);
            }
          }
        }
      } catch (webhookError) {
        console.error('Failed to subscribe from webhooks:', webhookError);
      }
    }

    res.json({ 
      success: true,
      message: `User ${user.blocked ? 'blocked' : 'unblocked'} successfully`,
      user: user
    });

  } catch (error) {
    console.error('Error in block/unblock operation:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to update user status'
    });
  }
});

router.put('/users/:userId/plan', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const decoded = jwt.verify(token, SECRET_KEY);
    if (!decoded.isAdmin) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const { plan } = req.body;
    if (!['Free', 'Pro'].includes(plan)) {
      return res.status(400).json({ error: 'Invalid plan value' });
    }

    const user = await Signup.findById(req.params.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    user.plan = plan;
    await user.save();

    res.json({
      success: true,
      message: 'User plan updated successfully',
      user
    });
  } catch (error) {
    console.error('Error updating user plan:', error);
    res.status(500).json({ error: 'Failed to update user plan' });
  }
});

module.exports = router;


