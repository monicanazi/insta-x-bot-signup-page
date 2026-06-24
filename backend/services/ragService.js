const instaxbotService = require('./instaxbotService');

const RAG_WEBHOOK_URL = process.env.RAG_WEBHOOK_URL || '';
const RAG_API_URL = process.env.RAG_API_URL || '';
const RAG_ADMIN_KEY = process.env.RAG_ADMIN_KEY || '';

const RagConfig = require('../models/RagConfig');

async function chat(tenentId, message, userId, instagramUsername = '') {
  try {
    const config = await RagConfig.findOne({ tenentId, clientChatEnabled: true });

    if (RAG_WEBHOOK_URL && config && config.clientKey) {
      const axios = require('axios');
      const FormData = require('form-data');
      const form = new FormData();
      form.append('instagram_username', config.instagramUsername || instagramUsername || '');
      form.append('sender_id', userId || `tenant-${tenentId}`);
      form.append('message_text', message);

      const headers = { ...form.getHeaders() };
      if (config.clientKey) headers['X-API-Key'] = config.clientKey;

      try {
        const res = await axios.post(RAG_WEBHOOK_URL, form, { headers, timeout: 15000 });
        const data = res.data;
        if (data.answer || data.response || data.text) {
          return {
            answer: data.answer || data.response || data.text || '',
            intent: data.intent || '',
            ragBand: data.ragBand || ''
          };
        }
      } catch (_) { }
    }

    const result = await instaxbotService.chat(
      message,
      userId || `tenant-${tenentId}`,
      config?.instagramUsername || instagramUsername || '',
      tenentId
    );

    if (result.answer) {
      return { answer: result.answer, intent: result.intent || '', ragBand: result.ragUsed ? 'local' : '' };
    }

    return { answer: null, error: result.error || 'No response from InstaxBot' };
  } catch (error) {
    console.error(`[ragService] chat error for tenant ${tenentId}:`, error.message);
    return { answer: null, error: error.message };
  }
}

async function uploadFile(tenentId, fileBuffer, fileName, instagramUsername = '') {
  try {
    const config = await RagConfig.findOne({ tenentId });

    if (RAG_API_URL && config && config.clientKey) {
      const axios = require('axios');
      const FormData = require('form-data');
      const form = new FormData();
      form.append('file', fileBuffer, { filename: fileName || 'rag-file.txt' });
      form.append('tenentId', tenentId);
      if (config.instagramUsername) form.append('instagram_username', config.instagramUsername);

      const headers = { ...form.getHeaders() };
      if (config.clientKey) headers['X-API-Key'] = config.clientKey;

      try {
        const res = await axios.post(`${RAG_API_URL}/api/upload`, form, { headers, timeout: 30000 });
        return { success: true, data: res.data };
      } catch (_) { }
    }

    const result = await instaxbotService.uploadFile(
      fileBuffer,
      fileName || 'rag-file.txt',
      tenentId,
      config?.instagramUsername || instagramUsername || ''
    );

    return result;
  } catch (error) {
    console.error(`[ragService] uploadFile error for tenant ${tenentId}:`, error.message);
    return { success: false, error: error.message };
  }
}

module.exports = { chat, uploadFile };
