require("dotenv").config();
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const Signup = require('../models/Signup');
const LongToken = require('../models/LongToken');
const { v4: uuidv4 } = require('uuid');
const axios = require('axios');

const SECRET_KEY = process.env.JWT_SECRET_KEY;
const WS_SECRET_KEY = process.env.WS_SECRET_KEY;

// ─────────────────────────────────────────────
// SIGNUP — no verification code required
// POST /api/auth/signup
// ─────────────────────────────────────────────
router.post('/signup', async (req, res) => {
  try {
    const { name, email, password, phonenumber } = req.body;

    console.log('Signup body received:', JSON.stringify(req.body));

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email and password are required' });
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
      commentmoderation: true
    });

    await newsignup.save();

    res.status(201).json({
      message: 'User registered successfully',
      alertMessage: 'You have been registered successfully!'
    });

  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Failed to register user' });
  }
});

// ─────────────────────────────────────────────
// LOGIN
// POST /api/auth/login
// ─────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const logindata = await Signup.findOne({ email });
    if (!logindata) {
      return res.status(400).json({ error: 'User not found' });
    }

    if (password !== logindata.password) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    const { isAdmin, blocked, type, phonenumber } = logindata;
    const commentmoderation = logindata.commentmoderation !== false;

    const token = jwt.sign(
      { email, password, tenentId: logindata.tenentId, isAdmin },
      SECRET_KEY
    );

    const wstoken = jwt.sign(
      { email, password, tenentId: logindata.tenentId, isAdmin },
      WS_SECRET_KEY
    );

    res.status(200).json({
      message: 'Login successful',
      tenentId: logindata.tenentId,
      token,
      wstoken,
      isAdmin,
      blocked,
      type,
      commentmoderation,
      phonenumber: phonenumber ?? ''
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Failed to log in' });
  }
});

// ─────────────────────────────────────────────
// GET ALL USERS (Admin only)
// GET /api/auth/users
// ─────────────────────────────────────────────
router.get('/users', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });

    const decoded = jwt.verify(token, SECRET_KEY);
    if (!decoded.isAdmin) return res.status(403).json({ error: 'Not authorized' });

    const users = await Signup.find({ isAdmin: false }, '-password');
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// ─────────────────────────────────────────────
// BLOCK / UNBLOCK USER (Admin only)
// PUT /api/auth/users/:userId/block
// ─────────────────────────────────────────────
router.put('/users/:userId/block', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });

    const decoded = jwt.verify(token, SECRET_KEY);
    if (!decoded.isAdmin) return res.status(403).json({ error: 'Not authorized' });

    const { currentStatus } = req.body;
    const user = await Signup.findById(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    user.blocked = !currentStatus;
    await user.save();

    try {
      const latestToken = await LongToken.findOne({ tenentId: user.tenentId })
        .sort({ createdAt: -1 })
        .limit(1);

      if (latestToken) {
        const { Instagramid: instagramId, userAccessToken: accessToken } = latestToken;

        if (instagramId && accessToken) {
          if (!currentStatus) {
            // Blocking — unsubscribe webhooks
            await axios.delete(
              `https://graph.instagram.com/v23.0/${instagramId}/subscribed_apps`,
              { headers: { Authorization: `Bearer ${accessToken}` } }
            );
            console.log('Unsubscribed webhooks for', instagramId);
          } else {
            // Unblocking — resubscribe webhooks
            await axios.post(
              `https://graph.instagram.com/v23.0/${instagramId}/subscribed_apps`,
              null,
              {
                params: {
                  subscribed_fields: 'messages,message_reactions,messaging_postbacks,messaging_referral,messaging_seen',
                  access_token: accessToken
                }
              }
            );
            console.log('Resubscribed webhooks for', instagramId);
          }
        }
      }
    } catch (webhookError) {
      console.error('Webhook operation failed:', webhookError.message);
    }

    res.json({
      success: true,
      message: `User ${user.blocked ? 'blocked' : 'unblocked'} successfully`,
      user
    });

  } catch (error) {
    console.error('Block/unblock error:', error);
    res.status(500).json({ success: false, error: 'Failed to update user status' });
  }
});

module.exports = router;