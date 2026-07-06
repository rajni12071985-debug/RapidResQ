/**
 * models/Payment.js
 * ------------------------------------------------------------
 * A single payment against an emergency request. Supports two flows:
 *
 *   pay-now    -> citizen pays up front; the emergency is confirmed
 *                 only AFTER the payment is verified.
 *   pay-after  -> emergency is confirmed immediately; the provider
 *                 completes the service, a final bill + UPI QR are
 *                 generated, and the citizen pays online afterwards.
 *
 * Status lifecycle:
 *   created -> paid            (pay-now, signature verified)
 *   pending -> paid            (pay-after, verified or marked received)
 *   created/pending -> failed  (gateway failure)
 *   paid -> refunded           (admin refund)
 *
 * SECURITY: the `amount` is always computed on the server from the
 * pricing model (see utils/estimate.js) — never trusted from the
 * client. No bank/card numbers are ever stored here; only the
 * gateway's own tokens/ids and its raw response for audit.
 * ------------------------------------------------------------
 */
const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    // Who is paying.
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    // What they are paying for.
    emergency: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EmergencyRequest',
      required: true,
    },

    // The responder who will be / was paid (set once assigned).
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      default: null,
    },

    // Which of the two checkout flows produced this record.
    flow: {
      type: String,
      enum: ['pay-now', 'pay-after'],
      required: true,
    },

    // Gateway order id (Razorpay `order_xxx`). Present once an order
    // has been created; null for a bare pay-after placeholder until
    // the final bill is raised.
    orderId: { type: String, default: null, index: true },

    // Gateway payment id (Razorpay `pay_xxx`) once the money moves.
    transactionId: { type: String, default: null, index: true },

    // Authoritative amount in the major currency unit (e.g. ₹) and the
    // itemised breakdown used to reach it (mirrors the UI estimate).
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: () => process.env.PAYMENT_CURRENCY || 'INR' },
    breakdown: [
      {
        label: String,
        hint: String,
        amount: Number,
      },
    ],

    // Chosen instrument. `unknown` until the citizen actually pays.
    method: {
      type: String,
      enum: ['upi', 'card', 'debit_card', 'netbanking', 'wallet', 'unknown'],
      default: 'unknown',
    },

    status: {
      type: String,
      enum: ['created', 'pending', 'paid', 'failed', 'refunded'],
      default: 'created',
      index: true,
    },

    // Human-friendly sequential invoice number, assigned on success.
    invoiceNumber: { type: String, default: null },
    invoiceUrl: { type: String, default: null }, // served under /uploads

    // UPI QR (pay-after) — the payload string + a rendered data-URL.
    qr: {
      payload: { type: String, default: null },
      dataUrl: { type: String, default: null },
    },

    // When the payment actually succeeded.
    paymentDate: { type: Date, default: null },

    // Raw gateway payloads (order + payment + webhook) kept for audit.
    gatewayResponse: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

paymentSchema.index({ user: 1, createdAt: -1 });
paymentSchema.index({ emergency: 1 });

module.exports = mongoose.model('Payment', paymentSchema);
