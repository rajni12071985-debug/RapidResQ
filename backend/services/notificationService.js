/**
 * services/notificationService.js
 * ------------------------------------------------------------
 * Single entry point for all outbound notifications. It:
 *   1. Persists an in-app Notification document (history + badge).
 *   2. Pushes a real-time event over Socket.IO to the recipient.
 *   3. Optionally sends an email (Nodemailer) and/or an SMS.
 *
 * Channels are best-effort: a failure in one channel is logged but
 * never throws, so a flaky SMTP server can't block an emergency.
 * ------------------------------------------------------------
 */
const nodemailer = require('nodemailer');
const Notification = require('../models/Notification');
const { emitToRoom } = require('../config/socket');

// ---- Email transport (created once, reused) ----------------------
let transporter = null;
const getTransporter = () => {
  if (transporter) return transporter;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return transporter;
};

/**
 * Send an email. Resolves to true/false; never throws.
 */
const sendEmail = async ({ to, subject, html, text }) => {
  try {
    if (!process.env.SMTP_USER) {
      console.log(`✉️  [email skipped: no SMTP config] to=${to} subject=${subject}`);
      return false;
    }
    await getTransporter().sendMail({
      from: process.env.EMAIL_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
      html,
    });
    return true;
  } catch (err) {
    console.error(`✉️  Email failed to ${to}:`, err.message);
    return false;
  }
};

/**
 * Send an SMS. This is provider-agnostic — plug in Twilio/MSG91 here.
 * Currently logs when no provider is configured so the flow works
 * end-to-end in development.
 */
const sendSMS = async ({ to, message }) => {
  try {
    if (!process.env.SMS_ACCOUNT_SID) {
      console.log(`📱 [sms skipped: no provider] to=${to} msg=${message}`);
      return false;
    }
    // Example Twilio integration (uncomment after adding the SDK):
    // const client = require('twilio')(SID, TOKEN);
    // await client.messages.create({ from: FROM, to, body: message });
    return true;
  } catch (err) {
    console.error(`📱 SMS failed to ${to}:`, err.message);
    return false;
  }
};

/**
 * Push a real-time notification to a specific user's room.
 * The socket layer joins each user to `user:<id>` on connection
 * (see config/socket.js room conventions).
 */
const sendPush = (userId, payload) => {
  emitToRoom(`user:${userId}`, 'notification', payload);
};

/**
 * The main helper controllers/services should call. Persists the
 * notification and fans it out to the requested channels.
 *
 * @param {Object} opts
 * @param {Object} opts.recipient - a User document (needs email/phone)
 * @param {string} opts.title
 * @param {string} opts.message
 * @param {string} opts.type      - Notification.type enum
 * @param {string[]} opts.channels - subset of ['in-app','push','email','sms']
 * @param {Object} opts.data      - deep-link payload
 */
const notify = async ({
  recipient,
  title,
  message,
  type = 'system',
  channels = ['in-app', 'push'],
  data = {},
}) => {
  // 1. Persist (always in-app for history).
  const doc = await Notification.create({
    recipient: recipient._id,
    title,
    message,
    type,
    channels,
    data,
  });

  // 2. Real-time push.
  if (channels.includes('push') || channels.includes('in-app')) {
    sendPush(recipient._id, { id: doc._id, title, message, type, data });
  }

  // 3. Email.
  if (channels.includes('email') && recipient.email) {
    await sendEmail({
      to: recipient.email,
      subject: title,
      text: message,
      html: `<h3>${title}</h3><p>${message}</p>`,
    });
  }

  // 4. SMS.
  if (channels.includes('sms') && recipient.phone) {
    await sendSMS({ to: recipient.phone, message: `${title}: ${message}` });
  }

  return doc;
};

module.exports = { notify, sendEmail, sendSMS, sendPush };
