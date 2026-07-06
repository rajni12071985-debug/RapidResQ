/**
 * controllers/paymentController.js
 * ------------------------------------------------------------
 * Secure payment endpoints, fully integrated with the emergency
 * booking flow. Two checkout flows are supported:
 *
 *   PAY NOW      create-order -> (client pays) -> verify
 *                On verify the signature is checked, an invoice is
 *                generated and the emergency is auto-confirmed.
 *
 *   PAY AFTER    pay-after-service confirms the emergency immediately;
 *                the provider later completes the service, which raises
 *                a final bill + UPI QR (see providerController), and the
 *                citizen pays online — verified here or via webhook.
 *
 * All amounts are computed server-side (utils/estimate.js); the client
 * never sends a price. Gateway secrets live in env only.
 * ------------------------------------------------------------
 */
const Payment = require('../models/Payment');
const EmergencyRequest = require('../models/EmergencyRequest');
const { asyncHandler, ApiError } = require('../middleware/errorHandler');
const { calculateEstimate } = require('../utils/estimate');
const gateway = require('../services/paymentGateway');
const { generateInvoice, nextInvoiceNumber } = require('../services/invoiceService');
const { notify } = require('../services/notificationService');
const { emitToRoom } = require('../config/socket');

const VALID_METHODS = ['upi', 'card', 'debit_card', 'netbanking', 'wallet'];

/** Load an emergency the caller owns, or throw. */
const loadOwnedEmergency = async (emergencyId, userId) => {
  const emergency = await EmergencyRequest.findById(emergencyId);
  if (!emergency) throw new ApiError(404, 'Emergency request not found');
  if (String(emergency.user) !== String(userId)) {
    throw new ApiError(403, 'You can only pay for your own emergency request');
  }
  return emergency;
};

/**
 * Build the authoritative estimate for an emergency from client-chosen
 * options (category/severity/distance) — never a client-supplied price.
 */
const estimateFor = (emergency, body) =>
  calculateEstimate({
    serviceId: body.serviceId,
    type: emergency.type,
    categoryId: body.categoryId,
    severity: body.severity || emergency.severity,
    distanceKm: body.distanceKm ?? emergency.distanceKm ?? undefined,
    waitMin: body.waitMin,
  });

/**
 * @route   POST /api/payment/create-order
 * @desc    Create a gateway order for the "Pay Now" flow.
 * @access  Private (user)
 */
const createOrder = asyncHandler(async (req, res) => {
  const { emergencyId } = req.body;
  if (!emergencyId) throw new ApiError(400, 'emergencyId is required');

  const emergency = await loadOwnedEmergency(emergencyId, req.user._id);
  const est = estimateFor(emergency, req.body);
  if (!est.total || est.total <= 0) throw new ApiError(400, 'Nothing to charge for this request');

  // Create the local Payment first so we have a stable receipt id.
  const payment = await Payment.create({
    user: req.user._id,
    emergency: emergency._id,
    provider: emergency.assignedProvider || null,
    flow: 'pay-now',
    amount: est.total,
    currency: est.currency,
    breakdown: [
      ...est.lines,
      { label: `Taxes (${est.taxPercent}%)`, amount: est.tax },
    ],
    status: 'created',
  });

  const order = await gateway.createOrder({
    amount: est.total,
    currency: est.currency,
    receipt: String(payment._id),
    notes: { emergencyId: String(emergency._id), userId: String(req.user._id) },
  });

  payment.orderId = order.id;
  payment.gatewayResponse = { order: order.raw };
  await payment.save();

  res.status(201).json({
    success: true,
    message: 'Order created',
    data: {
      paymentId: payment._id,
      orderId: order.id,
      amount: est.total,
      amountMinor: order.amount,
      currency: est.currency,
      breakdown: payment.breakdown,
      estimate: est,
      // The client needs the public key to open Razorpay Checkout.
      keyId: gateway.keyId() || null,
      // In mock mode the client can request a signed test payment.
      mock: gateway.isMock(),
    },
  });
});

/**
 * @route   POST /api/payment/verify
 * @desc    Verify a completed "Pay Now" payment, generate the invoice
 *          and auto-confirm the emergency.
 * @access  Private (user)
 * body: { paymentId, razorpayPaymentId, razorpaySignature, method }
 */
const verify = asyncHandler(async (req, res) => {
  const { paymentId, razorpayPaymentId, razorpaySignature, method } = req.body;

  const payment = await Payment.findById(paymentId);
  if (!payment) throw new ApiError(404, 'Payment not found');
  if (String(payment.user) !== String(req.user._id)) {
    throw new ApiError(403, 'Not your payment');
  }
  if (payment.status === 'paid') {
    return res.json({ success: true, message: 'Already verified', data: shapePayment(payment) });
  }

  const ok = gateway.verifyPaymentSignature({
    orderId: payment.orderId,
    paymentId: razorpayPaymentId,
    signature: razorpaySignature,
  });
  if (!ok) {
    payment.status = 'failed';
    payment.gatewayResponse = {
      ...payment.gatewayResponse,
      verifyFailure: { razorpayPaymentId, at: new Date() },
    };
    await payment.save();
    throw new ApiError(400, 'Payment signature verification failed');
  }

  await markPaid(payment, { transactionId: razorpayPaymentId, method });

  // Auto-confirm the emergency now that payment succeeded.
  const emergency = await EmergencyRequest.findById(payment.emergency).populate('user');
  if (emergency && emergency.status === 'pending') {
    emergency.status = 'accepted';
    emergency.acceptedAt = new Date();
    await emergency.save();
    emitToRoom(`emergency:${emergency._id}`, 'emergency:confirmed', {
      emergencyId: emergency._id,
      via: 'payment',
    });
  }

  res.json({
    success: true,
    message: 'Payment verified and emergency confirmed',
    data: shapePayment(payment),
  });
});

/**
 * @route   POST /api/payment/pay-after-service
 * @desc    Confirm the emergency immediately; payment is collected
 *          after the provider completes the service.
 * @access  Private (user)
 */
const payAfterService = asyncHandler(async (req, res) => {
  const { emergencyId } = req.body;
  if (!emergencyId) throw new ApiError(400, 'emergencyId is required');

  const emergency = await loadOwnedEmergency(emergencyId, req.user._id);
  const est = estimateFor(emergency, req.body);

  // Reuse an existing pay-after placeholder if one exists for this
  // emergency (idempotent for double taps).
  let payment = await Payment.findOne({
    emergency: emergency._id,
    flow: 'pay-after',
    status: { $in: ['created', 'pending'] },
  });

  if (!payment) {
    payment = await Payment.create({
      user: req.user._id,
      emergency: emergency._id,
      provider: emergency.assignedProvider || null,
      flow: 'pay-after',
      amount: est.total,
      currency: est.currency,
      breakdown: [...est.lines, { label: `Taxes (${est.taxPercent}%)`, amount: est.tax }],
      status: 'pending',
    });
  }

  // Confirm the emergency straight away.
  if (emergency.status === 'pending') {
    emergency.status = 'accepted';
    emergency.acceptedAt = new Date();
    await emergency.save();
    emitToRoom(`emergency:${emergency._id}`, 'emergency:confirmed', {
      emergencyId: emergency._id,
      via: 'pay-after',
    });
  }

  res.status(201).json({
    success: true,
    message: 'Payment will be collected after service completion.',
    data: {
      paymentId: payment._id,
      emergencyId: emergency._id,
      status: payment.status,
      estimate: est,
    },
  });
});

/**
 * @route   POST /api/payment/webhook   (raw body, no auth)
 * @desc    Razorpay server-to-server events. Verifies the HMAC over the
 *          raw body and updates payment status idempotently.
 * @access  Public (signature-gated)
 */
const webhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  // req.body is a Buffer here (express.raw). Verify before parsing.
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));

  if (!gateway.verifyWebhookSignature(rawBody, signature)) {
    return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, message: 'Bad JSON' });
  }

  const entity = event?.payload?.payment?.entity || {};
  const orderId = entity.order_id;
  const paymentId = entity.id;
  const method = entity.method;

  if (orderId) {
    const payment = await Payment.findOne({ orderId });
    if (payment && payment.status !== 'paid' && payment.status !== 'refunded') {
      if (event.event === 'payment.captured' || event.event === 'order.paid') {
        await markPaid(payment, { transactionId: paymentId, method, webhook: event });
        const emergency = await EmergencyRequest.findById(payment.emergency);
        if (emergency && emergency.status === 'pending') {
          emergency.status = 'accepted';
          emergency.acceptedAt = new Date();
          await emergency.save();
        }
        emitToRoom(`emergency:${payment.emergency}`, 'payment:updated', {
          emergencyId: payment.emergency,
          status: 'paid',
        });
      } else if (event.event === 'payment.failed') {
        payment.status = 'failed';
        payment.gatewayResponse = { ...payment.gatewayResponse, webhook: event };
        await payment.save();
      }
    }
  }

  // Always 200 quickly so Razorpay doesn't retry a handled event.
  res.json({ success: true, received: true });
});

/**
 * @route   POST /api/payment/mock-pay
 * @desc    DEV ONLY (mock mode): mint a valid signed test payment for an
 *          order so the prototype checkout can complete without reaching
 *          Razorpay. Refuses to run when live keys are configured.
 * @access  Private (user)
 */
const mockPay = asyncHandler(async (req, res) => {
  if (!gateway.isMock()) {
    throw new ApiError(400, 'Mock payments are disabled when a live gateway is configured');
  }
  const { paymentId, method } = req.body;
  const payment = await Payment.findById(paymentId);
  if (!payment) throw new ApiError(404, 'Payment not found');
  if (String(payment.user) !== String(req.user._id)) throw new ApiError(403, 'Not your payment');
  if (!payment.orderId) throw new ApiError(400, 'Order not created for this payment');

  const { paymentId: razorpayPaymentId, signature } = gateway.mockPaymentFor(
    payment.orderId,
    method
  );
  res.json({
    success: true,
    data: { paymentId: payment._id, razorpayPaymentId, razorpaySignature: signature, method },
  });
});

/**
 * @route   GET /api/payment/history
 * @desc    Payment history for the logged-in user (or provider's jobs).
 * @access  Private
 */
const history = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 20;

  const filter = { user: req.user._id };
  const [items, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('emergency', 'type status'),
    Payment.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: items.map(shapeHistoryRow),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

/**
 * @route   GET /api/payment/invoice/:id
 * @desc    Download the invoice PDF for a payment (owner/provider/admin).
 * @access  Private
 */
const invoice = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id).populate('emergency', 'type');
  if (!payment) throw new ApiError(404, 'Payment not found');

  const isOwner = String(payment.user) === String(req.user._id);
  const isAdmin = req.user.role === 'admin';
  if (!isOwner && !isAdmin) throw new ApiError(403, 'Not authorized to view this invoice');

  if (payment.status !== 'paid') {
    throw new ApiError(400, 'Invoice is available only after successful payment');
  }

  // Regenerate on the fly if the file reference is missing.
  if (!payment.invoiceUrl) {
    const { invoiceNumber, url } = await generateInvoice({
      payment,
      user: req.user,
      emergency: payment.emergency,
    });
    payment.invoiceNumber = invoiceNumber;
    payment.invoiceUrl = url;
    await payment.save();
  }

  res.json({
    success: true,
    data: {
      invoiceNumber: payment.invoiceNumber,
      url: payment.invoiceUrl,
      amount: payment.amount,
      currency: payment.currency,
    },
  });
});

/* ================= helpers ================= */

/**
 * Mark a payment paid: set status/method/transaction, allocate the
 * invoice number and render the PDF, then notify the citizen.
 */
async function markPaid(payment, { transactionId, method, webhook: wh }) {
  payment.status = 'paid';
  payment.paymentDate = new Date();
  if (transactionId) payment.transactionId = transactionId;
  if (method && VALID_METHODS.includes(normalizeMethod(method))) {
    payment.method = normalizeMethod(method);
  }
  payment.gatewayResponse = {
    ...payment.gatewayResponse,
    ...(wh ? { webhook: wh } : { verifiedAt: new Date() }),
  };

  // Allocate an invoice number + PDF (best-effort; never block payment).
  try {
    const populated = await payment.populate('user', 'name email phone');
    const emergency = await EmergencyRequest.findById(payment.emergency).select('type');
    const { invoiceNumber, url } = await generateInvoice({
      payment,
      user: populated.user,
      emergency,
    });
    payment.invoiceNumber = invoiceNumber;
    payment.invoiceUrl = url;
  } catch (err) {
    // Fall back to at least a number so history looks complete.
    if (!payment.invoiceNumber) {
      try {
        payment.invoiceNumber = await nextInvoiceNumber();
      } catch {
        /* ignore */
      }
    }
    console.error('Invoice generation failed:', err.message);
  }

  await payment.save();

  // Notify the payer.
  try {
    const withUser = await payment.populate('user');
    await notify({
      recipient: withUser.user,
      title: 'Payment successful ✅',
      message: `We received your payment of ${payment.currency} ${payment.amount}. Invoice ${
        payment.invoiceNumber || ''
      }.`,
      type: 'status',
      channels: ['in-app', 'push', 'email'],
      data: { paymentId: payment._id, emergencyId: payment.emergency },
    });
  } catch (err) {
    console.error('Payment notify failed:', err.message);
  }

  return payment;
}

/** Normalise Razorpay method strings to our enum. */
function normalizeMethod(m) {
  const s = String(m || '').toLowerCase();
  if (s === 'netbanking') return 'netbanking';
  if (s === 'wallet') return 'wallet';
  if (s === 'upi') return 'upi';
  if (s === 'debit_card' || s === 'debit') return 'debit_card';
  if (s === 'card' || s === 'credit') return 'card';
  return 'unknown';
}

/** Shape a payment for a single-object API response. */
function shapePayment(p) {
  return {
    paymentId: p._id,
    emergencyId: p.emergency,
    orderId: p.orderId,
    transactionId: p.transactionId,
    amount: p.amount,
    currency: p.currency,
    method: p.method,
    status: p.status,
    flow: p.flow,
    invoiceNumber: p.invoiceNumber,
    invoiceUrl: p.invoiceUrl,
    paymentDate: p.paymentDate,
  };
}

/** Shape a payment for the Payment History screen. */
function shapeHistoryRow(p) {
  return {
    id: p._id,
    transactionId: p.transactionId || p.orderId || '—',
    emergencyType: p.emergency?.type || '—',
    amount: p.amount,
    currency: p.currency,
    method: p.method,
    status: p.status,
    flow: p.flow,
    invoiceNumber: p.invoiceNumber,
    invoiceUrl: p.invoiceUrl,
    hasInvoice: Boolean(p.invoiceUrl),
    dateTime: p.paymentDate || p.createdAt,
  };
}

module.exports = {
  createOrder,
  verify,
  payAfterService,
  webhook,
  mockPay,
  history,
  invoice,
  // exported for provider/admin controllers + tests
  markPaid,
  estimateFor,
  shapePayment,
};
