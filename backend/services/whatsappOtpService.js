const axios = require('axios');

const GRAPH_API_VERSION = process.env.WHATSAPP_GRAPH_API_VERSION || 'v23.0';

function sanitizeCountryCode(countryCode = '') {
  return String(countryCode).replace(/[^\d]/g, '');
}

function sanitizePhoneNumber(phoneNumber = '') {
  return String(phoneNumber).replace(/[^\d]/g, '');
}

function buildWhatsappPhoneNumber(countryCode, phoneNumber) {
  const normalizedCountryCode = sanitizeCountryCode(countryCode);
  const normalizedPhoneNumber = sanitizePhoneNumber(phoneNumber);

  return `${normalizedCountryCode}${normalizedPhoneNumber}`;
}

async function sendOtpTemplate({ phoneNumber, otpCode }) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const templateName = process.env.WHATSAPP_OTP_TEMPLATE_NAME || 'gowhats_otp';
  const templateLanguage = process.env.WHATSAPP_OTP_TEMPLATE_LANGUAGE || 'en';

  if (!accessToken || !phoneNumberId) {
    throw new Error('WhatsApp API credentials are missing in environment variables');
  }

  const payloadVariants = [
    buildPayload({ phoneNumber, templateName, templateLanguage, otpCode, buttonText: otpCode }),
    buildPayload({ phoneNumber, templateName, templateLanguage, otpCode, buttonText: 'COPY_CODE' }),
  ];

  let lastError;

  for (const payload of payloadVariants) {
    try {
      const response = await axios.post(
        `https://graph.facebook.com/${GRAPH_API_VERSION}/${phoneNumberId}/messages`,
        payload,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          timeout: 15000,
        }
      );

      return response.data;
    } catch (error) {
      lastError = error;
      const details = error?.response?.data?.error?.error_data?.details || '';
      const shouldRetry =
        error?.response?.data?.error?.code === 131008 ||
        /requires a parameter/i.test(details);

      if (!shouldRetry) {
        throw error;
      }
    }
  }

  throw lastError;
}

function buildPayload({ phoneNumber, templateName, templateLanguage, otpCode, buttonText }) {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: phoneNumber,
    type: 'template',
    template: {
      name: templateName,
      language: {
        code: templateLanguage,
      },
      components: [
        {
          type: 'body',
          parameters: [
            {
              type: 'text',
              text: otpCode,
            },
          ],
        },
        {
          type: 'button',
          sub_type: 'url',
          index: 0,
          parameters: [
            {
              type: 'text',
              text: buttonText,
            },
          ],
        },
      ],
    },
  };
}

module.exports = {
  buildWhatsappPhoneNumber,
  sanitizeCountryCode,
  sanitizePhoneNumber,
  sendOtpTemplate,
};

