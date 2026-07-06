/**
 * services/paymentGateway.js
 * ------------------------------------------------------------
 * Thin wrapper around the Razorpay SDK so the rest of the app never
 * touches the raw client or the signing details.
 *
 * MOCK MODE: if RAZORPAY_KEY_ID is not configured the wrapper runs
 * fully offline — it mints deterministic fake order/payment ids and
 * signs them with RAZORPAY_KEY_SECRET (defaulting to a dev secret) so
 * the entire create-order -> verify flow works end-to-end without any
 * real credentials or network. This mirrors how notificationService
 * degrades gracefully when SMTP/SMS aren't configured.
 *
 * SECURITY: secrets come only from process.env. Signature checks use
 * HMAC-SHA256 and a constant-time comparison. Nothing here stores or
 * logs card/bank data.
 * ------------------------------------------------------------
 */
const crypto = require('crypto');

const keyId = () => process.env.RAZORPAY_KEY_ID || '';
const keySecret = () => process.env.RAZORPAY_KEY_SECRET || 'mock_dev_secret';
const webhookSecret = () => process.env.RAZORPAY_WEBHOOK_SECRET || keySecret();

/** True when no live Razorpay key is configured -> use the mock. */
const isMock = () => !keyId();

// Lazily construct the real client only when live keys exist, so the
// SDK (and its native deps) never load in mock/dev.
let client = null;
const getClient = () => {
  if (client) return client;
  const Razorpay = require('razorpay');
  client = new Razorpay({ key_id: keyId(), key_secret: keySecret() });
  return client;
};

/** Constant-time string comparison for signatures. */
const safeEqual = (a, b) => {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
};

/**
 * Create a payment order.
 *
 * @param {Object} p
 * @param {number} p.amount   major-unit amount (e.g. ₹1234.50)
 * @param {string} p.currency ISO code (INR)
 * @param {string} p.receipt  our own reference (e.g. payment _id)
 * @param {Object} [p.notes]  free-form metadata echoed back by Razorpay
 * @returns {Promise<{id,amount,currency,receipt,status,raw,mock}>}
 */
const createOrder = async ({ amount, currency = 'INR', receipt, notes = {} }) => {
  // Razorpay works in the minor unit (paise).
  const amountMinor = Math.round(Number(amount) * 100);

  if (isMock()) {
    const id = `order_mock_${crypto.randomBytes(8).toString('hex')}`;
    const raw = {
      id,
      entity: 'order',
      amount: amountMinor,
      amount_paid: 0,
      amount_due: amountMinor,
      currency,
      receipt,
      status: 'created',
      notes,
      mock: true,
    };
    return { id, amount: amountMinor, currency, receipt, status: 'created', raw, mock: true };
  }

  const order = await getClient().orders.create({
    amount: amountMinor,
    currency,
    receipt,
    notes,
  });
  return {
    id: order.id,
    amount: order.amount,
    currency: order.currency,
    receipt: order.receipt,
    status: order.status,
    raw: order,
    mock: false,
  };
};

/**
 * Compute the expected checkout signature for an order+payment pair.
 * Razorpay signs `${order_id}|${payment_id}` with the key secret.
 */
const expectedCheckoutSignature = (orderId, paymentId) =>
  crypto.createHmac('sha256', keySecret()).update(`${orderId}|${paymentId}`).digest('hex');

/**
 * Verify the signature returned by Razorpay Checkout after a payment.
 * @returns {boolean}
 */
const verifyPaymentSignature = ({ orderId, paymentId, signature }) => {
  if (!orderId || !paymentId || !signature) return false;
  return safeEqual(signature, expectedCheckoutSignature(orderId, paymentId));
};

/**
 * In MOCK mode the client can't reach Razorpay to get a real payment
 * id/signature, so the frontend asks the backend to mint a valid pair.
 * This is ONLY available when isMock() is true; in live mode the real
 * Checkout returns these and this helper refuses to run.
 */
const mockPaymentFor = (orderId, method = 'upi') => {
  if (!isMock()) throw new Error('mockPaymentFor is only available in mock mode');
  const paymentId = `pay_mock_${crypto.randomBytes(8).toString('hex')}`;
  const signature = expectedCheckoutSignature(orderId, paymentId);
  return { paymentId, signature, method };
};

/**
 * Verify an incoming webhook. Razorpay signs the RAW request body with
 * the webhook secret and sends it in `x-razorpay-signature`.
 *
 * @param {Buffer|string} rawBody
 * @param {string} signature
 * @returns {boolean}
 */
const verifyWebhookSignature = (rawBody, signature) => {
  if (!signature) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret())
    .update(rawBody)
    .digest('hex');
  return safeEqual(signature, expected);
};

/**
 * Build a UPI intent payload string for a "Pay After Service" QR code.
 * Standard UPI deep-link format understood by GPay/PhonePe/Paytm/etc.
 *
 * @param {Object} p
 * @param {number} p.amount        major-unit amount
 * @param {string} p.transactionRef our reference (payment/order id)
 * @param {string} [p.note]
 * @returns {string} e.g. upi://pay?pa=...&pn=...&am=...&cu=INR
 */
const buildUpiPayload = ({ amount, transactionRef, note = 'RapidResQ emergency service' }) => {
  const pa = process.env.MERCHANT_UPI_ID || 'rapidresq@upi';
  const pn = encodeURIComponent(process.env.MERCHANT_NAME || 'RapidResQ');
  const am = Number(amount).toFixed(2);
  const cu = process.env.PAYMENT_CURRENCY || 'INR';
  const tr = encodeURIComponent(transactionRef || '');
  const tn = encodeURIComponent(note);
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=${cu}&tr=${tr}&tn=${tn}`;
};

module.exports = {
  isMock,
  createOrder,
  verifyPaymentSignature,
  expectedCheckoutSignature,
  mockPaymentFor,
  verifyWebhookSignature,
  buildUpiPayload,
  keyId,
};
