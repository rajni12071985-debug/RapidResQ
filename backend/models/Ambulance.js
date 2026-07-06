/**
 * models/Ambulance.js
 * ------------------------------------------------------------
 * A registered ambulance owned by a Provider. Carries the vehicle
 * registration, medical equipment inventory, capability level and
 * a live GeoJSON position used by the recommendation engine.
 * ------------------------------------------------------------
 */
const mongoose = require('mongoose');

const ambulanceSchema = new mongoose.Schema(
  {
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      required: true,
    },

    // Vehicle registration details.
    vehicleNumber: { type: String, required: true, unique: true, trim: true },
    model: { type: String, trim: true },

    // BLS = Basic Life Support, ALS = Advanced Life Support, ICU van.
    type: {
      type: String,
      enum: ['BLS', 'ALS', 'ICU', 'patient-transport'],
      default: 'BLS',
    },

    // Equipment influences which emergencies it can be recommended for.
    equipment: {
      oxygen: { type: Boolean, default: false },
      ventilator: { type: Boolean, default: false },
      defibrillator: { type: Boolean, default: false },
      stretcher: { type: Boolean, default: true },
      firstAidKit: { type: Boolean, default: true },
    },
    capacity: { type: Number, default: 1 }, // patients

    // Admin approval independent of the provider's KYC.
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },

    // Operational status.
    status: {
      type: String,
      enum: ['available', 'busy', 'offline'],
      default: 'offline',
    },

    currentLocation: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: [0, 0] }, // [lng, lat]
      updatedAt: { type: Date, default: Date.now },
    },
  },
  { timestamps: true }
);

ambulanceSchema.index({ currentLocation: '2dsphere' });

module.exports = mongoose.model('Ambulance', ambulanceSchema);
