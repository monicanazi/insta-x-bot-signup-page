const axios = require('axios');
const FormData = require('form-data');
const InstaxbotPlatformKey = require('../models/InstaxbotPlatformKey');

const INSTAXBOT_RAG_URL = process.env.INSTAXBOT_RAG_URL || 'http://localhost:8001';

async function resolveAdminKey(platformToken) {
  if (!platformToken) return process.env.ADMIN_API_KEY || '';
  const mapping = await InstaxbotPlatformKey.resolveKey(platformToken);
  if (mapping) return mapping.adminApiKey;
  return process.env.ADMIN_API_KEY || '';
}

async function chat(message, senderId, instagramUsername = '', tenantId = '', platformToken = '') {
  try {
    const adminKey = await resolveAdminKey(platformToken);
    const form = new FormData();
    form.append('instagram_username', instagramUsername);
    form.append('message', message);
    form.append('sender_id', senderId);
    form.append('tenant_id', tenantId);

    const headers = { ...form.getHeaders() };
    if (adminKey) headers['X-API-Key'] = adminKey;

    const res = await axios.post(`${INSTAXBOT_RAG_URL}/api/webhookroute/webhook`, form, {
      headers,
      timeout: 30000,
    });

    return {
      answer: res.data.answer || '',
      intent: res.data.intent || '',
      confidence: res.data.confidence || 0,
      ragUsed: res.data.rag_used || false,
      webSearchUsed: res.data.web_search_used || false,
    };
  } catch (error) {
    console.error(`[instaxbotService] chat error:`, error.message);
    return { answer: null, error: error.message };
  }
}

async function uploadFile(fileBuffer, fileName, tenantId, instagramUsername = '', platformToken = '') {
  try {
    const adminKey = await resolveAdminKey(platformToken);
    const FormData = require('form-data');
    const form = new FormData();
    form.append('file', fileBuffer, { filename: fileName || 'rag-file.txt' });
    form.append('tenant_id', tenantId);
    form.append('instagram_username', instagramUsername);

    const headers = { ...form.getHeaders() };
    if (adminKey) headers['X-API-Key'] = adminKey;

    const res = await axios.post(`${INSTAXBOT_RAG_URL}/api/webhookroute/webhook`, form, {
      headers,
      timeout: 60000,
    });

    return { success: true, data: res.data };
  } catch (error) {
    console.error(`[instaxbotService] uploadFile error:`, error.message);
    return { success: false, error: error.message };
  }
}

async function listCustomers(platformToken = '') {
  try {
    const adminKey = await resolveAdminKey(platformToken);
    const headers = {};
    if (adminKey) headers['X-API-Key'] = adminKey;

    const res = await axios.get(`${INSTAXBOT_RAG_URL}/admin/instaxbot/customers`, {
      headers,
      timeout: 10000,
    });
    return { success: true, customers: res.data.customers || [] };
  } catch (error) {
    console.error(`[instaxbotService] listCustomers error:`, error.message);
    return { success: false, error: error.message, customers: [] };
  }
}

async function deleteCustomer(keyId, platformToken = '') {
  try {
    const adminKey = await resolveAdminKey(platformToken);
    const headers = {};
    if (adminKey) headers['X-API-Key'] = adminKey;

    const res = await axios.delete(`${INSTAXBOT_RAG_URL}/admin/instaxbot/customers/${keyId}`, {
      headers,
      timeout: 10000,
    });
    return { success: true, data: res.data };
  } catch (error) {
    console.error(`[instaxbotService] deleteCustomer error:`, error.message);
    return { success: false, error: error.message };
  }
}

module.exports = { chat, uploadFile, listCustomers, deleteCustomer, resolveAdminKey };
