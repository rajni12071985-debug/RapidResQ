/**
 * models/FireUnit.js
 * ------------------------------------------------------------
 * A fire brigade unit owned by a Provider. Tracks the truck's
 * water capacity, crew size, specialised capabilities and live
 * position for fire-emergency recommendations.
 * ------------------------------------------------------------
 */
const mongoose = require('mongoose');

const fireUnitSchema = new mongoose.Schema(
  {
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      required: true,
    },

    stationName: { type: String, trim: true },
    vehicleNumber: { type: String, required: true, unique: true, trim: true },

    // Type of appliance.
    type: {
      type: String,
      enum: ['water-tender', 'ladder', 'rescue', 'hazmat'],
      default: 'water-tender',
    },

    waterCapacityLitres: { type: Number, default: 0 },
    crewSize: { type: Number, default: 4 },

    capabilities: {
      ladder: { type: Boolean, default: false },
      foamCannon: { type: Boolean, default: false },
      hazmat: { type: Boolean, default: false },
      rescueTools: { type: Boolean, default: true },
    },

    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },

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

fireUnitSchema.index({ currentLocation: '2dsphere' });

module.exports = mongoose.model('FireUnit', fireUnitSchema);
