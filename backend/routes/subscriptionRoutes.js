require('dotenv').config();
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const Razorpay = require('razorpay');
const { renewFreePlan, renewProPlan, getSubscriptionStatus } = require('../services/subscriptionService');
const { PRO_PLAN_PRICE, PRO_PLAN_CURRENCY } = require('../config/planFeatures');
const Signup = require('../models/Signup');

const SECRET_KEY = process.env.JWT_SECRET_KEY;

/**
 * Extracts and verifies the tenant ID from the Authorization header token.
 */
const getTenentId = (req) => {
  const token = req.headers.authorization && req.headers.authorization.split(' ')[1];
  if (!token) throw new Error('NO_TOKEN');
  return jwt.verify(token, SECRET_KEY).tenentId;
};

/**
 * Instantiates the Razorpay SDK instance.
 */
const getRazorpay = () => {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
  });
};

/**
 * GET /api/subscription/status
 * Fetches the tenant's current plan status.
 */
router.get('/status', async (req, res) => {
  try {
    const tenentId = getTenentId(req);
    const status = await getSubscriptionStatus(tenentId);
    if (!status) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(status);
  } catch (err) {
    console.error('Fetch status error:', err);
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * POST /api/subscription/renew-free
 * Activates or extends the calendar-month free plan.
 */
router.post('/renew-free', async (req, res) => {
  try {
    const tenentId = getTenentId(req);
    const user = await renewFreePlan(tenentId);
    res.json({
      message: 'Renewed',
      expiry: user.subscriptionExpiry,
      plan: 'free',
      status: 'active'
    });
  } catch (err) {
    console.error('Renew free error:', err);
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * POST /api/subscription/create-order
 * Creates a Razorpay order, binding the authenticated tenant ID inside notes.
 */
router.post('/create-order', async (req, res) => {
  try {
    const tenentId = getTenentId(req);
    const razorpay = getRazorpay();

    const order = await razorpay.orders.create({
      amount: PRO_PLAN_PRICE, // Amount in lowest currency subunit (cents/paise)
      currency: PRO_PLAN_CURRENCY,
      receipt: `sub_${Date.now()}`,
      notes: {
        tenentId: tenentId
      }
    });

    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID
    });
  } catch (err) {
    console.error('Create order error:', err);
    res.status(500).json({ error: 'Failed to create order' });
  }
});

/**
 * POST /api/subscription/verify-payment
 * Cryptographically verifies Razorpay payment and updates the user's plan.
 */
router.post('/verify-payment', async (req, res) => {
  try {
    const tenentId = getTenentId(req);
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: 'Missing payment details.' });
    }

    // Cryptographic signature check
    const sig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (sig !== razorpay_signature) {
      return res.status(400).json({ error: 'Invalid signature' });
    }

    // Double payment / Replay attack protection
    const userExists = await Signup.findOne({
      tenentId,
      'paymentHistory.paymentId': razorpay_payment_id
    });

    if (userExists) {
      // Payment has already been processed (e.g. by Webhook first). Return active plan cleanly.
      return res.json({
        message: 'Pro already activated!',
        expiry: userExists.subscriptionExpiry,
        plan: userExists.subscriptionPlan,
        status: userExists.subscriptionStatus
      });
    }

    const razorpay = getRazorpay();
    const payment = await razorpay.payments.fetch(razorpay_payment_id);

    const user = await renewProPlan(tenentId, razorpay_payment_id, payment.amount, payment.currency);

    res.json({
      message: 'Pro activated!',
      expiry: user.subscriptionExpiry,
      plan: 'pro',
      status: 'active'
    });
  } catch (err) {
    console.error('Verify payment error:', err);
    res.status(500).json({ error: 'Failed to verify payment' });
  }
});

/**
 * POST /api/subscription/webhook
 * Razorpay webhook endpoint to capture payment events asynchronously.
 */
router.post('/webhook', async (req, res) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    if (!signature) {
      return res.status(400).json({ error: 'Webhook signature missing' });
    }

    // Verify webhook authenticity cryptographically
    const expectedSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(JSON.stringify(req.body))
      .digest('hex');

    if (expectedSig !== signature) {
      console.warn('[WEBHOOK] Invalid webhook signature detected.');
      return res.status(400).json({ error: 'Invalid signature' });
    }

    const event = req.body;
    console.log(`[WEBHOOK] Received Razorpay Event: ${event.event}`);

    // Capture payment capturing / success events
    if (event.event === 'order.paid' || event.event === 'payment.captured') {
      const paymentEntity = event.payload.payment?.entity;
      const orderEntity = event.payload.order?.entity;

      // Read tenant ID from notes
      const tenentId = orderEntity?.notes?.tenentId || paymentEntity?.notes?.tenentId;
      const paymentId = paymentEntity?.id;
      const amount = paymentEntity?.amount;
      const currency = paymentEntity?.currency || 'INR';

      if (!tenentId || !paymentId) {
        console.warn('[WEBHOOK] Webhook event missing tenentId or paymentId notes.');
        return res.json({ status: 'ignored', message: 'Missing tenant or payment ID' });
      }

      // Idempotency check: verify if the payment was already captured by /verify-payment
      const alreadyProcessed = await Signup.findOne({
        tenentId,
        'paymentHistory.paymentId': paymentId
      });

      if (alreadyProcessed) {
        console.log(`[WEBHOOK] Payment ${paymentId} already processed. Skipping.`);
        return res.json({ status: 'ok', message: 'Duplicate payment skipped' });
      }

      await renewProPlan(tenentId, paymentId, amount, currency);
      console.log(`[WEBHOOK] Webhook successfully activated PRO plan for tenant: ${tenentId}`);
    }

    res.json({ status: 'ok' });
  } catch (err) {
    console.error('[WEBHOOK] Razorpay webhook failed:', err);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

module.exports = router;
