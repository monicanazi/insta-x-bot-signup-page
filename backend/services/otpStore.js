const NodeCache = require('node-cache');

const OTP_TTL_SECONDS = parseInt(process.env.WHATSAPP_OTP_TTL_SECONDS || '300', 10);
const VERIFIED_TTL_SECONDS = parseInt(process.env.WHATSAPP_OTP_VERIFIED_TTL_SECONDS || '900', 10);

const otpCache = new NodeCache({ stdTTL: OTP_TTL_SECONDS, checkperiod: 60, useClones: false });
const verifiedCache = new NodeCache({ stdTTL: VERIFIED_TTL_SECONDS, checkperiod: 60, useClones: false });

const getOtpKey = (phoneNumber) => `otp:${phoneNumber}`;
const getVerifiedKey = (sessionId) => `verified:${sessionId}`;

function saveOtp(phoneNumber, payload) {
  otpCache.set(getOtpKey(phoneNumber), payload, OTP_TTL_SECONDS);
}

function getOtp(phoneNumber) {
  return otpCache.get(getOtpKey(phoneNumber));
}

function deleteOtp(phoneNumber) {
  otpCache.del(getOtpKey(phoneNumber));
}

function saveVerifiedSession(sessionId, payload) {
  verifiedCache.set(getVerifiedKey(sessionId), payload, VERIFIED_TTL_SECONDS);
}

function getVerifiedSession(sessionId) {
  return verifiedCache.get(getVerifiedKey(sessionId));
}

function deleteVerifiedSession(sessionId) {
  verifiedCache.del(getVerifiedKey(sessionId));
}

module.exports = {
  OTP_TTL_SECONDS,
  VERIFIED_TTL_SECONDS,
  saveOtp,
  getOtp,
  deleteOtp,
  saveVerifiedSession,
  getVerifiedSession,
  deleteVerifiedSession,
};

