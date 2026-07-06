/**
 * routes/ambulanceRoutes.js
 * ------------------------------------------------------------
 * Mounted at /api/ambulances. Browse ambulances and let owning
 * providers update live location / status.
 * ------------------------------------------------------------
 */
const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/ambulanceController');

const router = express.Router();
router.use(protect);

// GET /api/ambulances
router.get('/', ctrl.listAmbulances);

// GET /api/ambulances/:id
router.get('/:id', ctrl.getAmbulance);

// Provider-only mutations.
router.put('/:id/location', authorize('provider'), ctrl.updateLocation);
router.put('/:id/status', authorize('provider'), ctrl.updateStatus);

module.exports = router;
