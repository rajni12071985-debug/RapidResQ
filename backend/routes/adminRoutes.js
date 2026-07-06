/**
 * routes/adminRoutes.js
 * ------------------------------------------------------------
 * Mounted at /api/admin. Every route requires an authenticated
 * admin (protect + authorize('admin')). Provider verification,
 * fleet approvals, user management, analytics and reports.
 * ------------------------------------------------------------
 */
const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/adminController');

const router = express.Router();
router.use(protect, authorize('admin'));

// Provider verification.
router.get('/providers', ctrl.listProviders);
router.put('/providers/:id/verify', ctrl.verifyProvider);

// Fleet approvals.
router.put('/ambulances/:id/approve', ctrl.approveAmbulance);
router.put('/fire-units/:id/approve', ctrl.approveFireUnit);

// User management.
router.get('/users', ctrl.manageUsersList);
router.put('/users/:id', ctrl.updateUser);
router.delete('/users/:id', ctrl.deleteUser);

// Analytics & reports.
router.get('/dashboard', ctrl.dashboardAnalytics);
router.get('/reports', ctrl.reports);

// Payment analytics & transaction reports (+ CSV export).
router.get('/payments/dashboard', ctrl.paymentsDashboard);
router.get('/payments/report', ctrl.paymentsReport);

module.exports = router;
