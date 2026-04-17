require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const express = require('express');
const router = express.Router();
const PushSubscription = require('../models/PushSubscription');
const { sendWebPushToAll, sendWebPushToUser, sendWebPushToSubscription, webPushConfigured, webPushPublicKey } = require('../services/webpush');

function inferDevice(userAgent = '') {
  const normalized = String(userAgent).toLowerCase();
  if (/android|iphone|ipad|ipod|mobile/.test(normalized)) {
    return 'mobile';
  }
  if (/tablet/.test(normalized)) {
    return 'tablet';
  }
  return 'desktop';
}

function normalizeStoredValue(value, fallback) {
  if (value === undefined || value === null) {
    return fallback;
  }

  const normalized = String(value).trim();
  if (!normalized || normalized === 'undefined' || normalized === 'null') {
    return fallback;
  }

  return normalized;
}

function buildSubscriptionDocument(subscription, req) {
  return {
    endpoint: subscription.endpoint,
    keys: {
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
    },
    userId: normalizeStoredValue(subscription.userId, 'guest'),
    device: normalizeStoredValue(subscription.device, inferDevice(req.headers['user-agent'] || '')),
    userAgent: req.headers['user-agent'] || '',
    tenentId: normalizeStoredValue(subscription.tenentId, ''),
  };
}

router.get('/public-key', (req, res) => {
  console.log('Push debug: public key requested', { configured: webPushConfigured });
  res.json({
    success: true,
    configured: webPushConfigured,
    publicKey: webPushPublicKey,
  });
});

router.post('/subscribe', async (req, res) => {
  try {
    const subscription = req.body;
    console.log('SUB RECEIVED:', subscription);

    if (!webPushConfigured) {
      return res.status(503).json({ error: 'Web push is not configured' });
    }

    if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
      return res.status(400).json({ error: 'Invalid push subscription payload' });
    }

    await PushSubscription.findOneAndUpdate(
      { endpoint: subscription.endpoint },
      buildSubscriptionDocument(subscription, req),
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.status(201).json({ success: true, message: 'Push subscription saved' });
  } catch (error) {
    console.error('Save push subscription error:', error);
    res.status(500).json({ error: 'Failed to save push subscription' });
  }
});

router.post('/save-subscription', async (req, res) => {
  try {
    const subscription = req.body;
    console.log('SUB:', subscription);

    if (!webPushConfigured) {
      return res.status(503).json({ error: 'Web push is not configured' });
    }

    if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
      return res.status(400).json({ error: 'Invalid push subscription payload' });
    }

    await PushSubscription.findOneAndUpdate(
      { endpoint: subscription.endpoint },
      buildSubscriptionDocument(subscription, req),
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.status(201).json({ success: true, message: 'Push subscription saved' });
  } catch (error) {
    console.error('Save push subscription error:', error);
    res.status(500).json({ error: 'Failed to save push subscription' });
  }
});

router.post('/unsubscribe', async (req, res) => {
  try {
    const { endpoint } = req.body;
    if (!endpoint) {
      return res.status(400).json({ error: 'Endpoint is required' });
    }

    await PushSubscription.deleteOne({ endpoint });
    res.json({ success: true, message: 'Push subscription removed' });
  } catch (error) {
    console.error('Delete push subscription error:', error);
    res.status(500).json({ error: 'Failed to remove push subscription' });
  }
});

router.post('/send', async (req, res) => {
  try {
    const { title, body, url, userId, tenentId } = req.body;
    console.log('Sending notification...', { title, body, url, userId, tenentId });
    if (!title || !body) {
      return res.status(400).json({ error: 'title and body are required' });
    }

    const payload = {
      title,
      body,
      url: url || '/dashboardnotification',
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      vibrate: [200, 100, 200],
      timestamp: Date.now(),
    };
    console.log('Push debug: sending payload', payload);
    const targetUserId = userId || tenentId;
    console.log('Sending to user:', targetUserId);
    const result = targetUserId
      ? await sendWebPushToUser(targetUserId, payload)
      : await sendWebPushToAll(payload);

    res.json({ success: true, result });
  } catch (error) {
    console.error('Send web push error:', error);
    res.status(500).json({ error: 'Failed to send push notification' });
  }
});

router.post('/send-notification', async (req, res) => {
  try {
    const { title, body, url, userId, tenentId } = req.body || {};
    console.log('Sending notification...', { title, body, url, userId, tenentId });

    const payload = {
      title: title || 'InstaX Bot Notification',
      body: body || 'Test notification',
      url: url || '/dashboardnotification',
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      vibrate: [200, 100, 200],
      timestamp: Date.now(),
    };
    console.log('Push debug: sending payload', payload);
    const targetUserId = userId || tenentId;
    console.log('Sending to user:', targetUserId);
    const result = targetUserId
      ? await sendWebPushToUser(targetUserId, payload)
      : await sendWebPushToAll(payload);

    res.json({ success: true, result });
  } catch (error) {
    console.error('Send web push error:', error);
    res.status(500).json({ error: 'Failed to send push notification' });
  }
});

router.post('/test-subscription', async (req, res) => {
  try {
    const subscription = req.body;

    if (!webPushConfigured) {
      return res.status(503).json({ error: 'Web push is not configured' });
    }

    if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
      return res.status(400).json({ error: 'Invalid push subscription payload' });
    }

    const payload = {
      title: 'InstaX Bot',
      body: 'Push notifications are now working on this device.',
      url: '/dashboardnotification',
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      vibrate: [200, 100, 200],
      timestamp: Date.now(),
    };
    console.log('Push debug: sending payload', payload);
    const result = await sendWebPushToSubscription(subscription, payload);

    res.json({ success: true, result });
  } catch (error) {
    console.error('Send single web push error:', error);
    res.status(500).json({ error: 'Failed to send test push notification' });
  }
});

router.get('/test', async (req, res) => {
  try {
    console.log('Push debug: /test route called');
    const payload = {
      title: 'InstaX Bot',
      body: `Working now ${new Date().toLocaleTimeString()}`,
      url: '/dashboardnotification',
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      vibrate: [200, 100, 200],
      timestamp: Date.now(),
    };
    console.log('Push debug: sending payload', payload);
    const result = await sendWebPushToAll(payload);

    res.send(`done: ${JSON.stringify(result)}`);
  } catch (error) {
    console.error('Push debug test route error:', error);
    res.status(500).json({ error: 'Failed to send test push notification' });
  }
});

module.exports = router;

