/**
 * models/Notification.js
 * ------------------------------------------------------------
 * Persisted in-app notification. The notificationService writes a
 * row here for every push/email/SMS it sends so the user has a
 * history and an unread badge count.
 * ------------------------------------------------------------
 */
const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    title: { type: String, required: true },
    message: { type: String, required: true },

    // Categorises the notification for the client UI.
    type: {
      type: String,
      enum: ['emergency', 'assignment', 'status', 'system', 'verification'],
      default: 'system',
    },

    // Which channels this notification was delivered through.
    channels: [{ type: String, enum: ['push', 'email', 'sms', 'in-app'] }],

    // Optional deep-link payload (e.g. the related emergency id).
    data: { type: mongoose.Schema.Types.Mixed, default: {} },

    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, isRead: 1 });

module.exports = mongoose.model('Notification', notificationSchema);
