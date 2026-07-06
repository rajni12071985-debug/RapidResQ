/**
 * controllers/authController.js
 * ------------------------------------------------------------
 * Handles the full authentication lifecycle:
 *   register -> verifyOTP -> login
 *   forgotPassword -> resetPassword
 *   changePassword (authenticated)
 *
 * JWTs are signed with the user id + role. OTPs and reset tokens are
 * stored hashed with an expiry (see utils/generateOTP.js).
 * ------------------------------------------------------------
 */
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { asyncHandler, ApiError } = require('../middleware/errorHandler');
const { generateOTP, hashOTP, otpExpiry } = require('../utils/generateOTP');
const { notify } = require('../services/notificationService');

/** Sign a JWT for a user document. */
const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

/** Shape the safe (public) user object returned to clients. */
const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  isVerified: user.isVerified,
});

/**
 * @route   POST /api/auth/register
 * @desc    Create an account (unverified) and email an OTP.
 * @access  Public
 */
const register = asyncHandler(async (req, res) => {
  const { name, email, phone, password, role } = req.body;

  const exists = await User.findOne({ email });
  if (exists) throw new ApiError(409, 'An account with this email already exists');

  // Only allow self-registration as 'user' or 'provider' (never admin).
  const safeRole = role === 'provider' ? 'provider' : 'user';

  const otp = generateOTP();
  const user = await User.create({
    name,
    email,
    phone,
    password,
    role: safeRole,
    otp: hashOTP(otp),
    otpExpires: otpExpiry(),
  });

  // Deliver the OTP (email + SMS). In dev with no SMTP it is logged.
  await notify({
    recipient: user,
    title: 'Verify your RapidResQ account',
    message: `Your verification code is ${otp}. It expires in ${
      process.env.OTP_EXPIRES_MINUTES || 10
    } minutes.`,
    type: 'verification',
    channels: ['email', 'sms', 'in-app'],
  });

  res.status(201).json({
    success: true,
    message: 'Registered. Please verify the OTP sent to your email/phone.',
    data: publicUser(user),
  });
});

/**
 * @route   POST /api/auth/verify-otp
 * @desc    Verify the OTP and activate the account.
 * @access  Public
 */
const verifyOTP = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;

  const user = await User.findOne({ email }).select('+otp +otpExpires');
  if (!user) throw new ApiError(404, 'User not found');
  if (user.isVerified) return res.json({ success: true, message: 'Already verified' });

  if (!user.otp || user.otpExpires < new Date()) {
    throw new ApiError(400, 'OTP expired, please request a new one');
  }
  if (user.otp !== hashOTP(otp)) throw new ApiError(400, 'Invalid OTP');

  user.isVerified = true;
  user.otp = undefined;
  user.otpExpires = undefined;
  await user.save();

  const token = signToken(user);
  res.json({ success: true, message: 'Account verified', token, data: publicUser(user) });
});

/**
 * @route   POST /api/auth/resend-otp
 * @desc    Regenerate and resend a verification OTP.
 * @access  Public
 */
const resendOTP = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });
  if (!user) throw new ApiError(404, 'User not found');
  if (user.isVerified) throw new ApiError(400, 'Account already verified');

  const otp = generateOTP();
  user.otp = hashOTP(otp);
  user.otpExpires = otpExpiry();
  await user.save();

  await notify({
    recipient: user,
    title: 'Your new RapidResQ code',
    message: `Your verification code is ${otp}.`,
    type: 'verification',
    channels: ['email', 'sms'],
  });

  res.json({ success: true, message: 'A new OTP has been sent' });
});

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate and return a JWT.
 * @access  Public
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // Need the password field, which is select:false by default.
  const user = await User.findOne({ email }).select('+password');
  if (!user) throw new ApiError(401, 'Invalid credentials');

  const match = await user.comparePassword(password);
  if (!match) throw new ApiError(401, 'Invalid credentials');

  if (!user.isVerified) {
    throw new ApiError(403, 'Please verify your account before logging in');
  }

  const token = signToken(user);
  res.json({ success: true, message: 'Logged in', token, data: publicUser(user) });
});

/**
 * @route   POST /api/auth/forgot-password
 * @desc    Email a password-reset OTP.
 * @access  Public
 */
const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });

  // Do not reveal whether the email exists (avoid user enumeration).
  if (!user) {
    return res.json({ success: true, message: 'If that email exists, a reset code was sent' });
  }

  const otp = generateOTP();
  user.resetPasswordToken = hashOTP(otp);
  user.resetPasswordExpires = otpExpiry();
  await user.save();

  await notify({
    recipient: user,
    title: 'RapidResQ password reset',
    message: `Your password reset code is ${otp}. It expires shortly.`,
    type: 'system',
    channels: ['email', 'sms'],
  });

  res.json({ success: true, message: 'If that email exists, a reset code was sent' });
});

/**
 * @route   POST /api/auth/reset-password
 * @desc    Reset the password using the emailed OTP.
 * @access  Public
 */
const resetPassword = asyncHandler(async (req, res) => {
  const { email, otp, newPassword } = req.body;

  const user = await User.findOne({ email }).select(
    '+resetPasswordToken +resetPasswordExpires'
  );
  if (!user || !user.resetPasswordToken) throw new ApiError(400, 'Invalid reset request');
  if (user.resetPasswordExpires < new Date()) throw new ApiError(400, 'Reset code expired');
  if (user.resetPasswordToken !== hashOTP(otp)) throw new ApiError(400, 'Invalid reset code');

  user.password = newPassword; // hashed by the pre-save hook
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();

  res.json({ success: true, message: 'Password reset successful, please log in' });
});

/**
 * @route   PUT /api/auth/change-password
 * @desc    Change password while logged in (requires current password).
 * @access  Private
 */
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+password');
  const match = await user.comparePassword(currentPassword);
  if (!match) throw new ApiError(401, 'Current password is incorrect');

  user.password = newPassword;
  await user.save();

  res.json({ success: true, message: 'Password updated successfully' });
});

/**
 * @route   GET /api/auth/me
 * @desc    Return the authenticated user's profile.
 * @access  Private
 */
const getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, data: publicUser(req.user) });
});

module.exports = {
  register,
  verifyOTP,
  resendOTP,
  login,
  forgotPassword,
  resetPassword,
  changePassword,
  getMe,
};
