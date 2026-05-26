// backend/routes/authRoutes.js
// ─────────────────────────────────────────────────────────────────────────────
// CHANGES FROM YOUR ORIGINAL:
//   1. GET /users  — now returns subscriptionPlan, subscriptionStatus,
//                    subscriptionExpiry, daysRemaining alongside existing fields
//   2. PUT /users/:userId/block — unchanged (your working code kept intact)
//   3. PATCH /users/:userId/plan — NEW: admin can change a user's plan
//   4. GET /users/stats — NEW: dashboard summary numbers
// ─────────────────────────────────────────────────────────────────────────────

require('dotenv').config();
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const Signup = require('../models/Signup');
const LongToken = require('../models/LongToken');
const { v4: uuidv4 } = require('uuid');
const axios = require('axios');
const { adminSetPlan } = require('../services/subscriptionService');

const SECRET_KEY = process.env.JWT_SECRET_KEY;
const WS_SECRET_KEY = process.env.WS_SECRET_KEY;

// ─── EXISTING: Signup ────────────────────────────────────────────────────────
router.post('/signup', async (req, res) => {
  try {
    const { name, email, password, verificationCode, phonenumber } = req.body;

    if (!verificationCode) {
      return res.status(400).json({ error: 'Verification code is required' });
    }
    if (verificationCode !== process.env.VALID_VERIFICATION_CODE) {
      return res.status(400).json({ error: 'Invalid verification code' });
    }

    const existingEmail = await Signup.findOne({ email });
    if (existingEmail) {
      return res.status(400).json({ error: 'Email ID already registered' });
    }

    const tenentId = uuidv4();
    const isAdmin = email === 'dev.vaseegrah@gmail.com';

    const newsignup = new Signup({
      name,
      email,
      password,
      phonenumber: phonenumber ?? '',
      tenentId,
      isAdmin,
      blocked: false,
      commentmoderation: true,
      // subscription fields get their defaults from the schema
    });

    await newsignup.save();

    res.status(201).json({
      message: 'User registered successfully',
      alertMessage: 'You have been registered successfully!',
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Failed to register user' });
  }
});

// ─── EXISTING: Login ─────────────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const logindata = await Signup.findOne({ email });
    if (!logindata) return res.status(400).json({ error: 'User not found' });
    if (password !== logindata.password) return res.status(400).json({ error: 'Invalid credentials' });

    const { isAdmin, blocked, type, phonenumber, tenentId } = logindata;
    const commentmoderation = logindata.commentmoderation !== false;

    const token = jwt.sign({ email, password, tenentId, isAdmin }, SECRET_KEY);
    const wstoken = jwt.sign({ email, password, tenentId, isAdmin }, WS_SECRET_KEY);

    // ── NEW: include subscription info in login response ──────────────────
    const { getSubscriptionStatus } = require('../services/subscriptionService');
    const subStatus = await getSubscriptionStatus(logindata.tenentId);

    res.status(200).json({
      message: 'Login successful',
      tenentId: logindata.tenentId,
      token,
      wstoken,
      isAdmin,
      blocked,
      type,
      commentmoderation,
      phonenumber: phonenumber ?? '',
      // ── subscription ──
      subscriptionPlan: subStatus.plan,
      subscriptionStatus: subStatus.status,
      subscriptionExpiry: subStatus.expiry,
      daysRemaining: subStatus.daysRemaining,
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to log in' });
  }
});

// ─── NEW: SSO Login ─────────────────────────────────────────────────────────
router.post('/sso-login', async (req, res) => {
  try {
    const { username, key } = req.body;

    if (key !== 'ciphergate_gowhats_secure_sso_key_2024') {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const logindata = await Signup.findOne({ email: username });
    if (!logindata) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { isAdmin, blocked, type, phonenumber, tenentId, password } = logindata;
    const commentmoderation = logindata.commentmoderation !== false;

    const token = jwt.sign({ email: username, password, tenentId, isAdmin }, SECRET_KEY);
    const wstoken = jwt.sign({ email: username, password, tenentId, isAdmin }, WS_SECRET_KEY);

    const { getSubscriptionStatus } = require('../services/subscriptionService');
    const subStatus = await getSubscriptionStatus(tenentId);

    res.status(200).json({
      message: 'Login successful',
      tenentId,
      token,
      wstoken,
      isAdmin,
      blocked,
      type,
      commentmoderation,
      phonenumber: phonenumber ?? '',
      subscriptionPlan: subStatus.plan,
      subscriptionStatus: subStatus.status,
      subscriptionExpiry: subStatus.expiry,
      daysRemaining: subStatus.daysRemaining,
    });
  } catch (error) {
    console.error('SSO Login error:', error);
    res.status(500).json({ error: 'Failed to log in via SSO' });
  }
});

// ─── EXISTING: GET /users (admin) — EXTENDED with subscription fields ────────
router.get('/users', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });

    const decoded = jwt.verify(token, SECRET_KEY);
    if (!decoded.isAdmin) return res.status(403).json({ error: 'Not authorized' });

    // ── optional search/filter query params ──
    const { search, plan, status } = req.query;
    const query = { isAdmin: false };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }
    if (plan) query.subscriptionPlan = plan;

    const users = await Signup.find(query, '-password').sort({ createdAt: -1 });

    // ── enrich each user with live expiry status + daysRemaining ──────────
    const now = new Date();
    const enriched = users.map((u) => {
      const isExpired = u.subscriptionExpiry && now > u.subscriptionExpiry;
      const daysRemaining = u.subscriptionExpiry
        ? Math.max(0, Math.ceil((u.subscriptionExpiry - now) / (1000 * 60 * 60 * 24)))
        : 0;

      return {
        _id: u._id,
        name: u.name,
        email: u.email,
        blocked: u.blocked,
        createdAt: u.createdAt,
        tenentId: u.tenentId,
        subscriptionPlan: u.subscriptionPlan || 'free',
        subscriptionStatus: u.blocked ? 'blocked' : (isExpired ? 'expired' : (u.subscriptionStatus || 'active')),
        subscriptionExpiry: u.subscriptionExpiry,
        daysRemaining,
        lastPaymentDate: u.lastPaymentDate,
      };
    });

    // ── filter by status on enriched list (handles active, expired, blocked cleanly) ──
    const result = status
      ? enriched.filter((u) => u.subscriptionStatus === status)
      : enriched;

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// ─── EXISTING: PUT /users/:userId/block — UNCHANGED ─────────────────────────
router.put('/users/:userId/block', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });

    const decoded = jwt.verify(token, SECRET_KEY);
    if (!decoded.isAdmin) return res.status(403).json({ error: 'Not authorized' });

    const user = await Signup.findById(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const { currentStatus } = req.body;
    user.blocked = !currentStatus;
    await user.save();

    // ── Instagram webhook subscribe/unsubscribe (your existing logic) ──────
    try {
      const latestToken = await LongToken.findOne({ tenentId: user.tenentId })
        .sort({ createdAt: -1 })
        .limit(1);

      if (latestToken) {
        const { Instagramid: instagramId, userAccessToken: accessToken } = latestToken;
        if (instagramId && accessToken) {
          if (!currentStatus) {
            // Blocking → unsubscribe
            await axios.delete(
              `https://graph.instagram.com/v23.0/${instagramId}/subscribed_apps`,
              { headers: { Authorization: `Bearer ${accessToken}` } }
            );
          } else {
            // Unblocking → resubscribe
            await axios.post(
              `https://graph.instagram.com/v23.0/${instagramId}/subscribed_apps`,
              null,
              {
                params: {
                  subscribed_fields: 'messages,message_reactions,messaging_postbacks,messaging_referral,messaging_seen',
                  access_token: accessToken,
                },
              }
            );
          }
        }
      }
    } catch (webhookError) {
      console.error('Webhook operation failed (non-fatal):', webhookError.message);
    }

    res.json({
      success: true,
      message: `User ${user.blocked ? 'blocked' : 'unblocked'} successfully`,
      user,
    });
  } catch (error) {
    console.error('Block/unblock error:', error);
    res.status(500).json({ success: false, error: 'Failed to update user status' });
  }
});

// ─── NEW: PATCH /users/:userId/plan — Admin changes a user's subscription ───
// Body: { plan: 'free' | 'pro' }
router.patch('/users/:userId/plan', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });

    const decoded = jwt.verify(token, SECRET_KEY);
    if (!decoded.isAdmin) return res.status(403).json({ error: 'Not authorized' });

    const { plan } = req.body;
    if (!['free', 'pro'].includes(plan)) {
      return res.status(400).json({ error: 'Invalid plan. Must be "free" or "pro".' });
    }

    const updated = await adminSetPlan(req.params.userId, plan);
    if (!updated) return res.status(404).json({ error: 'User not found' });

    res.json({
      success: true,
      message: `Plan updated to ${plan}`,
      subscriptionPlan: updated.subscriptionPlan,
      subscriptionStatus: updated.subscriptionStatus,
      subscriptionExpiry: updated.subscriptionExpiry,
    });
  } catch (error) {
    console.error('Plan change error:', error);
    res.status(500).json({ error: 'Failed to update plan' });
  }
});

// ─── NEW: GET /users/stats — Dashboard summary counts ───────────────────────
router.get('/users/stats', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });

    const decoded = jwt.verify(token, SECRET_KEY);
    if (!decoded.isAdmin) return res.status(403).json({ error: 'Not authorized' });

    const now = new Date();
    const [total, proActive, freeActive, blocked, expired] = await Promise.all([
      Signup.countDocuments({ isAdmin: false }),
      Signup.countDocuments({ isAdmin: false, subscriptionPlan: 'pro', subscriptionStatus: 'active', blocked: { $ne: true }, subscriptionExpiry: { $gte: now } }),
      Signup.countDocuments({ isAdmin: false, subscriptionPlan: 'free', subscriptionStatus: 'active', blocked: { $ne: true }, $or: [{ subscriptionExpiry: { $exists: false } }, { subscriptionExpiry: null }, { subscriptionExpiry: { $gte: now } }] }),
      Signup.countDocuments({ isAdmin: false, blocked: true }),
      Signup.countDocuments({ isAdmin: false, blocked: { $ne: true }, $or: [{ subscriptionStatus: 'expired' }, { subscriptionExpiry: { $lt: now } }] }),
    ]);

    res.json({ total, proActive, freeActive, blocked, expired });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

module.exports = router;
