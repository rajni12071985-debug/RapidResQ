/**
 * routes/authRoutes.js
 * ------------------------------------------------------------
 * Mounted at /api/auth. Handles registration, OTP verification,
 * login, and password management with express-validator rules.
 * ------------------------------------------------------------
 */
const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const ctrl = require('../controllers/authController');

const router = express.Router();

// POST /api/auth/register
router.post(
  '/register',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').isEmail().withMessage('Valid email required'),
    body('phone').trim().notEmpty().withMessage('Phone is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be 6+ chars'),
  ],
  validate,
  ctrl.register
);

// POST /api/auth/verify-otp
router.post(
  '/verify-otp',
  [body('email').isEmail(), body('otp').notEmpty()],
  validate,
  ctrl.verifyOTP
);

// POST /api/auth/resend-otp
router.post('/resend-otp', [body('email').isEmail()], validate, ctrl.resendOTP);

// POST /api/auth/login
router.post(
  '/login',
  [body('email').isEmail(), body('password').notEmpty()],
  validate,
  ctrl.login
);

// POST /api/auth/forgot-password
router.post('/forgot-password', [body('email').isEmail()], validate, ctrl.forgotPassword);

// POST /api/auth/reset-password
router.post(
  '/reset-password',
  [body('email').isEmail(), body('otp').notEmpty(), body('newPassword').isLength({ min: 6 })],
  validate,
  ctrl.resetPassword
);

// PUT /api/auth/change-password  (authenticated)
router.put(
  '/change-password',
  protect,
  [body('currentPassword').notEmpty(), body('newPassword').isLength({ min: 6 })],
  validate,
  ctrl.changePassword
);

// GET /api/auth/me
router.get('/me', protect, ctrl.getMe);

module.exports = router;
