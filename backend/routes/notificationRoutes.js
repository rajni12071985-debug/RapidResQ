/**
 * routes/notificationRoutes.js
 * ------------------------------------------------------------
 * Mounted at /api/notifications. In-app notification history and
 * the admin/test dispatch endpoint (push / email / SMS).
 * ------------------------------------------------------------
 */
const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/notificationController');

const router = express.Router();
router.use(protect);

// GET /api/notifications
router.get('/', ctrl.listNotifications);

// GET /api/notifications/unread-count
router.get('/unread-count', ctrl.unreadCount);

// PUT /api/notifications/read-all
router.put('/read-all', ctrl.markAllRead);

// PUT /api/notifications/:id/read
router.put('/:id/read', ctrl.markRead);

// POST /api/notifications/send  (admin)
router.post('/send', authorize('admin'), ctrl.sendNotification);

module.exports = router;
