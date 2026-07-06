/**
 * models/EmergencyRequest.js
 * ------------------------------------------------------------
 * The heart of the system: a citizen's call for help. Records the
 * emergency type, the pickup/incident location (GeoJSON), the
 * responder assigned, a status lifecycle, and an embedded tracking
 * trail of GPS points for post-incident review.
 *
 * Status lifecycle:
 *   pending -> accepted -> en-route -> arrived -> completed
 *                       \-> rejected
 *   pending/accepted -> cancelled   (by the user)
 * ------------------------------------------------------------
 */
const mongoose = require('mongoose');

const emergencyRequestSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    // Which service is needed.
    type: {
      type: String,
      enum: ['ambulance', 'fire', 'disaster'],
      required: true,
    },

    // Free-text description + optional severity for triage.
    description: { type: String, default: '' },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'high',
    },

    // Optional photos of the incident (Cloudinary URLs).
    images: [{ url: String, publicId: String }],

    // Incident location (GeoJSON Point) — required for matching.
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: true,
      },
      address: { type: String, default: '' },
    },

    // The responder that took the job (polymorphic-ish references).
    assignedProvider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      default: null,
    },
    assignedVehicle: {
      // Points at an Ambulance or FireUnit depending on `type`.
      kind: { type: String, enum: ['Ambulance', 'FireUnit', null], default: null },
      ref: { type: mongoose.Schema.Types.ObjectId, refPath: 'assignedVehicle.kind' },
    },

    status: {
      type: String,
      enum: [
        'pending',
        'accepted',
        'rejected',
        'en-route',
        'arrived',
        'completed',
        'cancelled',
      ],
      default: 'pending',
    },

    // Snapshot metrics computed at assignment / arrival time.
    distanceKm: { type: Number, default: null },
    etaMinutes: { type: Number, default: null },

    // Breadcrumb trail of the responder's live location.
    trackingTrail: [
      {
        coordinates: [Number], // [lng, lat]
        at: { type: Date, default: Date.now },
      },
    ],

    // Timeline stamps for analytics / reports.
    acceptedAt: Date,
    arrivedAt: Date,
    completedAt: Date,
    cancelledAt: Date,
    cancelReason: String,
  },
  { timestamps: true }
);

emergencyRequestSchema.index({ location: '2dsphere' });
emergencyRequestSchema.index({ status: 1, type: 1 });

module.exports = mongoose.model('EmergencyRequest', emergencyRequestSchema);
