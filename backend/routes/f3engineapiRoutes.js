const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Signup = require('../models/Signup'); // Using existing Signup model
const { apiKeyAuth } = require('../middleware/apiKeyAuth');
const axios = require('axios');
const crypto = require('crypto');

// Constants
const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100
};

const ORDER_STATUS = {
  CREATED: 'CREATED',
  PENDING: 'PENDING',
  PAID: 'PAID',
  PROCESSING: 'PROCESSING',
  PACKED: 'PACKED',
  SHIPPED: 'SHIPPED',
  DELIVERED: 'DELIVERED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  FAILED: 'FAILED',
  PRINTED: 'PRINTED'
};

const WEBHOOK_EVENTS = {
  ORDER_CREATED: 'order.created',
  ORDER_UPDATED: 'order.updated',
  ORDER_STATUS_CHANGED: 'order.status_changed',
  ORDER_PACKED: 'order.packed',
  ORDER_SHIPPED: 'order.shipped',
  ORDER_DELIVERED: 'order.delivered',
  ORDER_CANCELLED: 'order.cancelled',
  ORDER_PRINTED: 'order.printed',
};

// ==========================================
// UTILITY FUNCTIONS
// ==========================================

const formatDate = (date) => {
  if (!date) return null;
  try {
    return new Date(date).toISOString().split('T')[0];
  } catch (error) {
    console.error('Date formatting error:', error);
    return null;
  }
};

const safeString = (val, defaultVal = '') => {
  if (val === null || val === undefined) return defaultVal;
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number') return String(val);
  return defaultVal;
};

const safeNumber = (val, defaultVal = 0) => {
  if (val === null || val === undefined) return defaultVal;
  if (typeof val === 'number' && !isNaN(val)) return val;
  if (typeof val === 'string') {
    const num = parseFloat(val);
    return isNaN(num) ? defaultVal : num;
  }
  return defaultVal;
};

/**
 * Extract a field from req.body in a case-insensitive way.
 * e.g. getBodyField(req.body, 'status') matches 'status', 'Status', 'STATUS'
 */
const getBodyField = (body, fieldName) => {
  if (!body || typeof body !== 'object') return undefined;
  if (body[fieldName] !== undefined) return body[fieldName];
  const lower = fieldName.toLowerCase();
  const key = Object.keys(body).find(k => k.toLowerCase() === lower);
  return key !== undefined ? body[key] : undefined;
};

/**
 * Build updateData object for status changes.
 * Centralizes all status-driven side effects in one place:
 *   - PRINTED  → also sets print_status = 'PRINTED'
 *   - PACKED   → also sets is_packed = true, packing_status = 'COMPLETED'
 *   - SHIPPED  → also sets is_packed = true
 */
const buildStatusUpdateData = (sanitizedStatus, extras = {}) => {
  const updateData = {
    status: sanitizedStatus,
    updated_at: new Date(),
    ...extras
  };

  // ✅ Sync print_status whenever status is set to PRINTED
  if (sanitizedStatus === 'PRINTED') {
    updateData.print_status = 'PRINTED';
    updateData.last_printed_at = new Date();
    console.log(`[Status] status=PRINTED → print_status auto-set to PRINTED`);
  }

  if (sanitizedStatus === 'PACKED') {
    updateData.is_packed = true;
    updateData.packing_status = 'COMPLETED';
  }

  if (sanitizedStatus === 'SHIPPED') {
    updateData.is_packed = true;
  }

  return updateData;
};

const formatOrderResponse = (order) => {
  return {
    id: order._id.toString(),
    orderId: safeString(order.orderId),
    billNo: safeString(order.bill_no),

    customer: {
      name: safeString(order.customer_name || order.name, 'N/A'),
      username: safeString(order.username, 'N/A'),
      phone: safeString(order.phone_number, 'N/A'),
      email: safeString(order.email)
    },

    status: safeString(order.status, 'CREATED').toUpperCase(),
    printStatus: safeString(order.print_status, 'PENDING'),  // ✅ expose print_status in response
    totalAmount: safeNumber(order.total_amount),

    payment: {
      status: safeString(order.paymentStatus),
      method: safeString(order.paymentMethod),
      razorpayOrderId: safeString(order.razorpayOrderId),
      razorpayPaymentId: safeString(order.razorpayPaymentId)
    },

    items: Array.isArray(order.products)
      ? order.products.map(product => ({
          sku: safeString(product.sku),
          name: safeString(product.product_name),
          quantity: safeNumber(product.quantity, 1),
          price: safeNumber(product.price),
          unit: safeString(product.selectedunit),
          displayName: product.selectedunit
            ? `${product.product_name} (${product.selectedunit})`
            : product.product_name
        }))
      : [],

    shippingAddress: {
      street: safeString(order.address),
      city: safeString(order.city),
      state: safeString(order.state),
      country: safeString(order.country),
      zipCode: safeString(order.zip_code || order.zipCode || order.pincode || order.pin_code),
      landmark: safeString(order.landmark),
      fullAddress: safeString(order.full_address)
    },

    tracking: {
      number: safeString(order.tracking_number),
      status: safeString(order.tracking_status)
    },

    packing: {
      status: safeString(order.packing_status),
      isPacked: Boolean(order.is_packed)
    },

    customerNotes: safeString(order.customer_notes),
    createdAt: order.created_at || order.createdAt,
    updatedAt: order.updated_at || order.updatedAt
  };
};

const buildOrderQuery = (tenentId, filters = {}) => {
  const query = { tenentId };

  if (filters.status && filters.status.trim()) {
    query.status = new RegExp(`^${filters.status.trim()}$`, 'i');
  }

  if (filters.startDate || filters.endDate) {
    query.created_at = {};
    if (filters.startDate) query.created_at.$gte = new Date(filters.startDate);
    if (filters.endDate) {
      const endDate = new Date(filters.endDate);
      endDate.setHours(23, 59, 59, 999);
      query.created_at.$lte = endDate;
    }
  }

  if (filters.search && filters.search.trim()) {
    const searchTerm = filters.search.trim();
    const searchRegex = new RegExp(searchTerm, 'i');

    query.$or = [
      { orderId: searchRegex },
      { bill_no: searchRegex },
      { customer_name: searchRegex },
      { name: searchRegex },
      { username: searchRegex },
      { phone_number: searchRegex },
      { email: searchRegex },
      { address: searchRegex },
      { full_address: searchRegex },
      { city: searchRegex },
      { state: searchRegex },
      { country: searchRegex },
      { landmark: searchRegex },
      { zip_code: searchRegex },
      { zipCode: searchRegex },
      { pincode: searchRegex },
      { pin_code: searchRegex }
    ];

    if (!isNaN(searchTerm) && searchTerm !== '') {
      const numericSearch = parseFloat(searchTerm);
      query.$or.push(
        { total_amount: numericSearch },
        { zip_code: searchTerm },
        { zipCode: searchTerm },
        { pincode: searchTerm },
        { pin_code: searchTerm }
      );
    }
  }

  return query;
};

const getPaginationParams = (page, limit) => {
  const pageNum = Math.max(1, parseInt(page) || PAGINATION.DEFAULT_PAGE);
  const limitNum = Math.min(PAGINATION.MAX_LIMIT, parseInt(limit) || PAGINATION.DEFAULT_LIMIT);
  return { page: pageNum, limit: limitNum };
};

const getPaginationMeta = (page, limit, total) => {
  const totalPages = Math.ceil(total / limit);
  const skip = (page - 1) * limit;
  return {
    page, limit, total,
    pages: totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
    startIndex: total > 0 ? skip + 1 : 0,
    endIndex: Math.min(skip + limit, total)
  };
};

// ==========================================
// WEBHOOK & NOTIFICATION FUNCTIONS
// ==========================================

const generateWebhookSignature = (payload, secret) => {
  return crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
};

const sendWebhook = async (tenant, event, data) => {
  if (!tenant.webhookUrl) {
    console.log(`[Webhook] No webhook URL configured for tenant ${tenant.tenentId}`);
    return { success: false, reason: 'No webhook URL' };
  }

  const payload = {
    event,
    tenentId: tenant.tenentId,
    timestamp: new Date().toISOString(),
    data
  };

  const secret = tenant.webhookSecret || tenant.tenentId;
  const signature = generateWebhookSignature(payload, secret);

  try {
    console.log(`[Webhook] Sending ${event} to ${tenant.webhookUrl}`);
    const response = await axios.post(tenant.webhookUrl, payload, {
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': signature,
        'X-Webhook-Event': event,
        'X-Tenent-ID': tenant.tenentId,
        'User-Agent': 'Billzy-Webhook/1.0'
      },
      timeout: 10000
    });
    console.log(`[Webhook] ${event} sent successfully. Status: ${response.status}`);
    return { success: true, status: response.status, responseData: response.data };
  } catch (error) {
    const errorMessage = error.response?.data?.message || error.message;
    console.error(`[Webhook] Failed to send ${event}:`, errorMessage);
    return { success: false, error: errorMessage, status: error.response?.status };
  }
};

const sendWhatsAppNotification = async (tenant, order, notificationType) => {
  if (!tenant.whatsappConfig || !tenant.whatsappConfig.enabled) {
    console.log(`[WhatsApp] Integration disabled for tenant ${tenant.tenentId}`);
    return { success: false, reason: 'WhatsApp integration disabled' };
  }

  const { phoneNumberId, accessToken, templates } = tenant.whatsappConfig;

  if (!phoneNumberId || !accessToken) {
    console.log(`[WhatsApp] Missing credentials for tenant ${tenant.tenentId}`);
    return { success: false, reason: 'Missing WhatsApp credentials' };
  }

  const template = templates?.[notificationType];
  if (!template || !template.enabled) {
    console.log(`[WhatsApp] Template ${notificationType} not configured or disabled`);
    return { success: false, reason: 'Template not configured' };
  }

  const customerPhone = order.phone_number || order.customer?.phone;
  if (!customerPhone) {
    console.log(`[WhatsApp] No phone number for order ${order.orderId}`);
    return { success: false, reason: 'No phone number' };
  }

  let formattedPhone = customerPhone.replace(/[^\d]/g, '');
  if (formattedPhone.startsWith('0')) formattedPhone = formattedPhone.substring(1);
  if (formattedPhone.length === 10) formattedPhone = '91' + formattedPhone;

  const API_VERSION = 'v19.0';
  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: formattedPhone,
    type: "template",
    template: {
      name: template.templateName,
      language: { code: template.language || 'en' },
      components: buildTemplateComponents(order, notificationType)
    }
  };

  try {
    console.log(`[WhatsApp] Sending ${notificationType} to ${formattedPhone.substring(0, 4)}****`);
    const response = await axios.post(
      `https://graph.facebook.com/${API_VERSION}/${phoneNumberId}/messages`,
      payload,
      {
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}` },
        timeout: 10000
      }
    );
    console.log(`[WhatsApp] Notification sent successfully`);
    return { success: true, messageId: response.data.messages?.[0]?.id };
  } catch (error) {
    const errorMessage = error.response?.data?.error?.message || error.message;
    console.error(`[WhatsApp] Failed to send notification:`, errorMessage);
    return { success: false, error: errorMessage };
  }
};

const buildTemplateComponents = (order, notificationType) => {
  const customerName = order.customer_name || order.name || 'Customer';
  const orderId = order.orderId || order.bill_no;

  switch (notificationType) {
    case 'order_created':
      return [{ type: "body", parameters: [
        { type: "text", text: customerName },
        { type: "text", text: orderId },
        { type: "text", text: `₹${order.total_amount || 0}` }
      ]}];
    case 'order_packed':
      return [{ type: "body", parameters: [
        { type: "text", text: customerName },
        { type: "text", text: orderId }
      ]}];
    case 'order_shipped':
      return [{ type: "body", parameters: [
        { type: "text", text: customerName },
        { type: "text", text: orderId },
        { type: "text", text: order.tracking_number || 'N/A' }
      ]}];
    case 'order_delivered':
      return [{ type: "body", parameters: [
        { type: "text", text: customerName },
        { type: "text", text: orderId }
      ]}];
    default:
      return [{ type: "body", parameters: [
        { type: "text", text: customerName },
        { type: "text", text: orderId }
      ]}];
  }
};

const triggerOrderNotifications = async (tenentId, order, eventType, oldStatus = null) => {
  try {
    const tenant = await Signup.findOne({ tenentId });
    if (!tenant) { console.log(`[Notification] Tenant ${tenentId} not found`); return; }
    if (tenant.blocked) { console.log(`[Notification] Tenant ${tenentId} is blocked`); return; }

    const formattedOrder = formatOrderResponse(order);

    if (tenant.webhookEnabled) {
      await sendWebhook(tenant, eventType, { order: formattedOrder, oldStatus, newStatus: order.status });
    }

    const status = order.status.toUpperCase();
    if (eventType === WEBHOOK_EVENTS.ORDER_CREATED) {
      await sendWhatsAppNotification(tenant, order, 'order_created');
    } else if (status === 'PACKED' && oldStatus !== 'PACKED') {
      await sendWhatsAppNotification(tenant, order, 'order_packed');
    } else if (status === 'SHIPPED' && oldStatus !== 'SHIPPED') {
      await sendWhatsAppNotification(tenant, order, 'order_shipped');
    } else if (status === 'DELIVERED' && oldStatus !== 'DELIVERED') {
      await sendWhatsAppNotification(tenant, order, 'order_delivered');
    }
  } catch (error) {
    console.error('[Notification] Error triggering notifications:', error);
  }
};

// ==========================================
// ORDER ENDPOINTS
// ==========================================

/**
 * GET /orders
 */
router.get('/orders', apiKeyAuth(['orders.read']), async (req, res) => {
  try {
    const tenentId = req.user.tenentId;
    const { page, limit, search, status, startDate, endDate } = req.query;

    const { page: pageNum, limit: limitNum } = getPaginationParams(page, limit);
    const query = buildOrderQuery(tenentId, { search, status, startDate, endDate });
    const skip = (pageNum - 1) * limitNum;

    const [orders, totalOrders] = await Promise.all([
      Order.find(query).sort({ created_at: -1 }).skip(skip).limit(limitNum).lean(),
      Order.countDocuments(query)
    ]);

    res.json({
      success: true,
      data: {
        orders: orders.map(formatOrderResponse),
        pagination: getPaginationMeta(pageNum, limitNum, totalOrders)
      }
    });
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch orders', message: error.message });
  }
});

/**
 * POST /orders
 */
router.post('/orders', apiKeyAuth(['orders.write']), async (req, res) => {
  try {
    const tenentId = req.user.tenentId;
    const orderData = req.body;

    if (!orderData.customer_name && !orderData.name) {
      return res.status(400).json({ success: false, error: 'Customer name is required' });
    }

    const order = new Order({
      ...orderData,
      tenentId,
      status: orderData.status || 'CREATED',
      created_at: new Date(),
      updated_at: new Date()
    });

    await order.save();

    setImmediate(() => triggerOrderNotifications(tenentId, order, WEBHOOK_EVENTS.ORDER_CREATED));

    res.status(201).json({
      success: true,
      message: 'Order created successfully',
      data: formatOrderResponse(order)
    });
  } catch (error) {
    console.error('Error creating order:', error);
    res.status(500).json({ success: false, error: 'Failed to create order', message: error.message });
  }
});

/**
 * GET /orders/stats/summary  — must be before /orders/:orderId
 */
router.get('/orders/stats/summary', apiKeyAuth(['orders.read']), async (req, res) => {
  try {
    const tenentId = req.user.tenentId;

    const stats = await Order.aggregate([
      { $match: { tenentId } },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalRevenue: { $sum: { $ifNull: ['$total_amount', 0] } },
          createdOrders:    { $sum: { $cond: [{ $eq: [{ $toUpper: '$status' }, 'CREATED'] }, 1, 0] } },
          pendingOrders:    { $sum: { $cond: [{ $in: [{ $toUpper: '$status' }, ['PENDING', 'CREATED']] }, 1, 0] } },
          processingOrders: { $sum: { $cond: [{ $in: [{ $toUpper: '$status' }, ['PROCESSING', 'PAID']] }, 1, 0] } },
          packedOrders:     { $sum: { $cond: [{ $eq: [{ $toUpper: '$status' }, 'PACKED'] }, 1, 0] } },
          printedOrders:    { $sum: { $cond: [{ $eq: [{ $toUpper: '$status' }, 'PRINTED'] }, 1, 0] } },
          shippedOrders:    { $sum: { $cond: [{ $eq: [{ $toUpper: '$status' }, 'SHIPPED'] }, 1, 0] } },
          deliveredOrders:  { $sum: { $cond: [{ $in: [{ $toUpper: '$status' }, ['DELIVERED', 'COMPLETED']] }, 1, 0] } },
          cancelledOrders:  { $sum: { $cond: [{ $in: [{ $toUpper: '$status' }, ['CANCELLED', 'FAILED']] }, 1, 0] } }
        }
      }
    ]);

    const result = stats[0] || {
      totalOrders: 0, totalRevenue: 0,
      createdOrders: 0, pendingOrders: 0, processingOrders: 0,
      packedOrders: 0, printedOrders: 0, shippedOrders: 0,
      deliveredOrders: 0, cancelledOrders: 0
    };

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error fetching order stats:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch order statistics', message: error.message });
  }
});

/**
 * GET /orders/filter/pending  — must be before /orders/:orderId
 */
router.get('/orders/filter/pending', apiKeyAuth(['orders.read']), async (req, res) => {
  try {
    const tenentId = req.user.tenentId;
    const { limit = 50 } = req.query;
    const limitNum = Math.min(Math.max(1, parseInt(limit) || 50), PAGINATION.MAX_LIMIT);

    const pendingOrders = await Order.find({
      tenentId,
      $or: [
        {
          status: { $in: ['PAID', 'PROCESSING'] },
          $or: [{ is_packed: false }, { is_packed: { $exists: false } }]
        },
        { status: { $in: ['PENDING', 'CREATED'] } }
      ]
    }).sort({ created_at: 1 }).limit(limitNum).lean();

    res.json({
      success: true,
      data: pendingOrders.map(formatOrderResponse),
      count: pendingOrders.length
    });
  } catch (error) {
    console.error('Error fetching pending orders:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch pending orders', message: error.message });
  }
});

/**
 * PATCH /orders/bulk/status  — must be before /orders/:orderId/status
 *
 * ✅ Uses buildStatusUpdateData() so PRINTED also sets print_status='PRINTED'
 */
router.patch('/orders/bulk/status', apiKeyAuth(['orders.update']), async (req, res) => {
  try {
    const tenentId = req.user.tenentId;
    console.log('🔵 HIT: bulk route', req.params, req.body);

    const orderIds = getBodyField(req.body, 'orderIds');
    const status   = getBodyField(req.body, 'status');

    if (!orderIds || !Array.isArray(orderIds) || orderIds.length === 0) {
      return res.status(400).json({ success: false, error: 'orderIds must be a non-empty array' });
    }
    if (!status || !String(status).trim()) {
      return res.status(400).json({ success: false, error: 'Status is required' });
    }
    if (orderIds.length > 100) {
      return res.status(400).json({ success: false, error: 'Maximum 100 orders can be updated at once' });
    }

    const sanitizedStatus = String(status).trim().toUpperCase();

    if (!Object.values(ORDER_STATUS).includes(sanitizedStatus)) {
      return res.status(400).json({ success: false, error: 'Invalid status', validStatuses: Object.values(ORDER_STATUS) });
    }

    const existingOrders = await Order.find({ orderId: { $in: orderIds }, tenentId });

    // ✅ buildStatusUpdateData handles PRINTED → print_status, PACKED, SHIPPED side effects
    const updateData = buildStatusUpdateData(sanitizedStatus);

    const result = await Order.updateMany({ orderId: { $in: orderIds }, tenentId }, { $set: updateData });

    setImmediate(async () => {
      for (const order of existingOrders) {
        const oldStatus = order.status;
        order.set(updateData);
        await triggerOrderNotifications(tenentId, order, WEBHOOK_EVENTS.ORDER_STATUS_CHANGED, oldStatus);
      }
    });

    res.json({
      success: true,
      message: `Updated ${result.modifiedCount} of ${orderIds.length} orders`,
      data: { updatedCount: result.modifiedCount, requestedCount: orderIds.length, status: sanitizedStatus }
    });
  } catch (error) {
    console.error('Error bulk updating orders:', error);
    res.status(500).json({ success: false, error: 'Failed to bulk update orders', message: error.message });
  }
});

/**
 * GET /orders/:orderId  — dynamic param, after all static routes
 */
router.get('/orders/:orderId', apiKeyAuth(['orders.read']), async (req, res) => {
  try {
    const { orderId } = req.params;
    const tenentId = req.user.tenentId;

    if (!orderId) return res.status(400).json({ success: false, error: 'Order ID is required' });

    let order = await Order.findOne({ orderId, tenentId }).lean();
    if (!order && mongoose.Types.ObjectId.isValid(orderId)) {
      order = await Order.findOne({ _id: orderId, tenentId }).lean();
    }
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

    res.json({ success: true, data: formatOrderResponse(order) });
  } catch (error) {
    console.error('Error fetching order:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch order', message: error.message });
  }
});

/**
 * PATCH /orders/:orderId/status  — dynamic param, after bulk route
 *
 * ✅ Uses buildStatusUpdateData() so PRINTED also sets print_status='PRINTED'
 */
router.patch('/orders/:orderId/status', apiKeyAuth(['orders.update']), async (req, res) => {
  try {
    const { orderId } = req.params;
    const tenentId = req.user.tenentId;
    console.log('🟢 HIT: single order route', req.params, req.body);

    const status          = getBodyField(req.body, 'status');
    const notes           = getBodyField(req.body, 'notes');
    const tracking_number = getBodyField(req.body, 'tracking_number');

    if (!orderId) return res.status(400).json({ success: false, error: 'Order ID is required' });
    if (!status || !String(status).trim()) {
      return res.status(400).json({ success: false, error: 'Status is required' });
    }

    const sanitizedStatus = String(status).trim().toUpperCase();

    if (!Object.values(ORDER_STATUS).includes(sanitizedStatus)) {
      return res.status(400).json({ success: false, error: 'Invalid status', validStatuses: Object.values(ORDER_STATUS) });
    }

    let existingOrder = await Order.findOne({ orderId, tenentId });
    if (!existingOrder && mongoose.Types.ObjectId.isValid(orderId)) {
      existingOrder = await Order.findOne({ _id: orderId, tenentId });
    }
    if (!existingOrder) return res.status(404).json({ success: false, error: 'Order not found' });

    const oldStatus = existingOrder.status;

    // ✅ Build update — PRINTED automatically includes print_status='PRINTED'
    const extras = {};
    if (notes) extras.notes = String(notes).trim();
    if (tracking_number) extras.tracking_number = String(tracking_number).trim();

    const updateData = buildStatusUpdateData(sanitizedStatus, extras);

    existingOrder.set(updateData);
    await existingOrder.save();

    setImmediate(() => triggerOrderNotifications(tenentId, existingOrder, WEBHOOK_EVENTS.ORDER_STATUS_CHANGED, oldStatus));

    res.json({
      success: true,
      message: 'Order status updated successfully',
      data: formatOrderResponse(existingOrder)
    });
  } catch (error) {
    console.error('Error updating order status:', error);
    res.status(500).json({ success: false, error: 'Failed to update order status', message: error.message });
  }
});

module.exports = router;
