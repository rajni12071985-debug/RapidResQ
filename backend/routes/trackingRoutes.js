/**
 * routes/trackingRoutes.js
 * ------------------------------------------------------------
 * Mounted at /api/tracking. REST side of live tracking: push GPS
 * points, read current location, compute distance/ETA, and the
 * admin live-map snapshot. High-frequency streaming happens over
 * Socket.IO (see config/socket.js).
 * ------------------------------------------------------------
 */
const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/trackingController');

const router = express.Router();
router.use(protect);

// On-demand distance & ETA helpers.
router.get('/distance', ctrl.distanceCalculation);
router.get('/eta', ctrl.etaCalculation);

// Admin live map snapshot.
router.get('/live-map', authorize('admin'), ctrl.liveMap);

// Per-emergency tracking.
router.post('/:emergencyId/location', authorize('provider'), ctrl.liveGpsUpdate);
router.get('/:emergencyId/current', ctrl.currentLocation);

module.exports = router;
