/**
 * utils/generateOTP.js
 * ------------------------------------------------------------
 * Helpers for one-time passwords used in account verification and
 * password resets. OTPs are hashed (SHA-256) before being stored,
 * so a database leak never exposes the live code.
 * ------------------------------------------------------------
 */
const crypto = require('crypto');

/**
 * Generate a numeric OTP of the given length (default 6 digits).
 * @param {number} length
 * @returns {string}
 */
const generateOTP = (length = 6) => {
  const max = 10 ** length;
  // crypto.randomInt is cryptographically secure and avoids Math.random.
  const num = crypto.randomInt(0, max);
  return num.toString().padStart(length, '0');
};

/** Hash an OTP/token for safe storage & comparison. */
const hashOTP = (otp) => crypto.createHash('sha256').update(String(otp)).digest('hex');

/**
 * Compute an expiry Date `minutes` into the future.
 * @param {number} minutes
 * @returns {Date}
 */
const otpExpiry = (minutes = Number(process.env.OTP_EXPIRES_MINUTES) || 10) =>
  new Date(Date.now() + minutes * 60 * 1000);

module.exports = { generateOTP, hashOTP, otpExpiry };
