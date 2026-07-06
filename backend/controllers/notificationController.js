/**
 * controllers/notificationController.js
 * ------------------------------------------------------------
 * User-facing notification endpoints (list history, unread count,
 * mark read) plus an admin/test "send" endpoint that exercises the
 * push / email / SMS channels through the notificationService.
 * ------------------------------------------------------------
 */
const Notification = require('../models/Notification');
const User = require('../models/User');
const { asyncHandler, ApiError } = require('../middleware/errorHandler');
const { notify } = require('../services/notificationService');

/**
 * @route   GET /api/notifications
 * @desc    Paginated list of the caller's notifications.
 * @access  Private
 */
const listNotifications = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 20;

  const [items, total, unread] = await Promise.all([
    Notification.find({ recipient: req.user._id })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Notification.countDocuments({ recipient: req.user._id }),
    Notification.countDocuments({ recipient: req.user._id, isRead: false }),
  ]);

  res.json({
    success: true,
    unread,
    data: items,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

/**
 * @route   GET /api/notifications/unread-count
 * @desc    Badge count of unread notifications.
 * @access  Private
 */
const unreadCount = asyncHandler(async (req, res) => {
  const count = await Notification.countDocuments({ recipient: req.user._id, isRead: false });
  res.json({ success: true, data: { unread: count } });
});

/**
 * @route   PUT /api/notifications/:id/read
 * @desc    Mark one notification as read.
 * @access  Private
 */
const markRead = asyncHandler(async (req, res) => {
  const n = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.user._id },
    { isRead: true },
    { new: true }
  );
  if (!n) throw new ApiError(404, 'Notification not found');
  res.json({ success: true, data: n });
});

/**
 * @route   PUT /api/notifications/read-all
 * @desc    Mark all of the caller's notifications as read.
 * @access  Private
 */
const markAllRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ recipient: req.user._id, isRead: false }, { isRead: true });
  res.json({ success: true, message: 'All notifications marked as read' });
});

/**
 * @route   POST /api/notifications/send
 * @desc    Send a notification to a user through chosen channels.
 *          Handy for admins / testing push, email and SMS.
 * @access  Private (admin)
 */
const sendNotification = asyncHandler(async (req, res) => {
  const { userId, title, message, type, channels } = req.body;
  const recipient = await User.findById(userId);
  if (!recipient) throw new ApiError(404, 'Recipient not found');

  const doc = await notify({
    recipient,
    title,
    message,
    type: type || 'system',
    channels: channels || ['in-app', 'push', 'email'],
  });

  res.status(201).json({ success: true, message: 'Notification dispatched', data: doc });
});

module.exports = {
  listNotifications,
  unreadCount,
  markRead,
  markAllRead,
  sendNotification,
};
