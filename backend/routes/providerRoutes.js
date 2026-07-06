/**
 * routes/providerRoutes.js
 * ------------------------------------------------------------
 * Mounted at /api/provider. "Become a Life Saver" onboarding,
 * document/vehicle/equipment management, availability toggle, and
 * request handling (accept/reject/complete).
 * ------------------------------------------------------------
 */
const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');
const ctrl = require('../controllers/providerController');

const router = express.Router();
router.use(protect);

// POST /api/provider/register  (any logged-in user can apply)
router.post(
  '/register',
  [body('serviceType').isIn(['ambulance', 'fire', 'disaster'])],
  validate,
  ctrl.becomeLifeSaver
);

// From here on the caller must already be a provider.
router.use(authorize('provider'));

// POST /api/provider/documents  (multipart: documents[], labels[])
router.post('/documents', upload.array('documents', 6), ctrl.uploadDocuments);

// POST /api/provider/vehicle
router.post('/vehicle', ctrl.vehicleRegistration);

// PUT /api/provider/equipment/:vehicleId
router.put('/equipment/:vehicleId', ctrl.equipmentDetails);

// GET /api/provider/verification-status
router.get('/verification-status', ctrl.verificationStatus);

// PUT /api/provider/availability  { isOnline, lat, lng }
router.put('/availability', ctrl.toggleAvailability);

// GET /api/provider/requests  (currently assigned)
router.get('/requests', ctrl.myAssignedRequests);

// Request actions.
router.put('/requests/:id/accept', ctrl.acceptRequest);
router.put('/requests/:id/reject', ctrl.rejectRequest);
router.put('/requests/:id/complete', ctrl.completeRequest);
// Provider confirms a "Pay After Service" payment was received.
router.put('/requests/:id/payment-received', ctrl.markPaymentReceived);

module.exports = router;
