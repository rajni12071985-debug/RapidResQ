/**
 * routes/fireRoutes.js
 * ------------------------------------------------------------
 * Mounted at /api/fire-units. Browse fire units and let owning
 * providers update live location / status.
 * ------------------------------------------------------------
 */
const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/fireController');

const router = express.Router();
router.use(protect);

// GET /api/fire-units
router.get('/', ctrl.listFireUnits);

// GET /api/fire-units/:id
router.get('/:id', ctrl.getFireUnit);

// Provider-only mutations.
router.put('/:id/location', authorize('provider'), ctrl.updateLocation);
router.put('/:id/status', authorize('provider'), ctrl.updateStatus);

module.exports = router;
