/**
 * routes/paymentRoutes.js
 * ------------------------------------------------------------
 * Mounted at /api/payment. Secure payment flow for the citizen side.
 * All routes here require authentication.
 *
 * NOTE: POST /api/payment/webhook is intentionally NOT defined here —
 * it needs the raw request body for signature verification and is
 * registered directly in app.js before the JSON body parser.
 * ------------------------------------------------------------
 */
const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const ctrl = require('../controllers/paymentController');

const router = express.Router();
router.use(protect);

// POST /api/payment/create-order   { emergencyId, categoryId?, severity?, distanceKm? }
router.post(
  '/create-order',
  [body('emergencyId').notEmpty().withMessage('emergencyId is required')],
  validate,
  ctrl.createOrder
);

// POST /api/payment/verify
router.post(
  '/verify',
  [
    body('paymentId').notEmpty(),
    body('razorpayPaymentId').notEmpty(),
    body('razorpaySignature').notEmpty(),
  ],
  validate,
  ctrl.verify
);

// POST /api/payment/pay-after-service   { emergencyId, categoryId?, severity? }
router.post(
  '/pay-after-service',
  [body('emergencyId').notEmpty().withMessage('emergencyId is required')],
  validate,
  ctrl.payAfterService
);

// POST /api/payment/mock-pay   (dev/mock mode only)
router.post('/mock-pay', [body('paymentId').notEmpty()], validate, ctrl.mockPay);

// GET /api/payment/history
router.get('/history', ctrl.history);

// GET /api/payment/invoice/:id
router.get('/invoice/:id', ctrl.invoice);

module.exports = router;
