/**
 * models/User.js
 * ------------------------------------------------------------
 * The core account model. Every human in the system (citizen,
 * responder/provider, or admin) has a User document. Role-specific
 * data (vehicles, documents, etc.) lives in the Provider model,
 * which references a User.
 *
 * Security:
 *   - Passwords are hashed with bcrypt in a pre-save hook.
 *   - OTP and password-reset tokens are stored hashed with an
 *     expiry so a leaked DB row can't be replayed forever.
 * ------------------------------------------------------------
 */
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true },

    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },

    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },

    // Hidden from query results by default; select('+password') to load it.
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 6,
      select: false,
    },

    role: {
      type: String,
      enum: ['user', 'provider', 'admin'],
      default: 'user',
    },

    // Account is usable only after OTP verification.
    isVerified: { type: Boolean, default: false },

    // Hashed OTP + expiry for phone/email verification.
    otp: { type: String, select: false },
    otpExpires: { type: Date, select: false },

    // Password reset flow.
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },

    // Last known location (GeoJSON) — used for finding nearby help.
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        default: [0, 0],
      },
      address: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

// Geospatial index for "$near" queries on the user's location.
userSchema.index({ location: '2dsphere' });

/**
 * Hash the password whenever it is set or changed.
 */
userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  return next();
});

/**
 * Instance helper to compare a plaintext candidate against the hash.
 * @param {string} candidate
 * @returns {Promise<boolean>}
 */
userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

module.exports = mongoose.model('User', userSchema);
