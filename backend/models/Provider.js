/**
 * models/Provider.js
 * ------------------------------------------------------------
 * A "Life Saver" — the responder profile attached to a User whose
 * role is `provider`. Holds the responder's service type, KYC
 * documents, verification status, live availability and rating.
 *
 * A Provider owns exactly one User account. Vehicle-specific detail
 * lives in Ambulance / FireUnit which reference this Provider.
 * ------------------------------------------------------------
 */
const mongoose = require('mongoose');

const providerSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },

    // What kind of emergencies this responder handles.
    serviceType: {
      type: String,
      enum: ['ambulance', 'fire', 'disaster'],
      required: true,
    },

    organizationName: { type: String, trim: true },
    licenseNumber: { type: String, trim: true },

    // KYC / verification documents uploaded to Cloudinary.
    documents: [
      {
        label: String, // e.g. "Driving License", "Registration Cert"
        url: String, // Cloudinary secure_url
        publicId: String, // Cloudinary public_id (for deletion)
        uploadedAt: { type: Date, default: Date.now },
      },
    ],

    // Admin-driven verification lifecycle.
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
    },
    verificationNote: { type: String, default: '' },

    // Availability toggle controlled by the responder.
    isOnline: { type: Boolean, default: false },

    // Live position (GeoJSON) updated via GPS while on duty.
    currentLocation: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: { type: [Number], default: [0, 0] }, // [lng, lat]
      updatedAt: { type: Date, default: Date.now },
    },

    // Simple performance stats.
    rating: { type: Number, default: 5, min: 0, max: 5 },
    totalRatings: { type: Number, default: 0 },
    completedJobs: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Enables geospatial "nearest online responder" lookups.
providerSchema.index({ currentLocation: '2dsphere' });

module.exports = mongoose.model('Provider', providerSchema);
