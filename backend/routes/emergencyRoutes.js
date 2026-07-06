/**
 * routes/emergencyRoutes.js
 * ------------------------------------------------------------
 * Mounted at /api/emergency. Citizen emergency lifecycle: create,
 * find/recommend responders, cancel, history. All routes require
 * authentication.
 * ------------------------------------------------------------
 */
const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');
const ctrl = require('../controllers/emergencyController');

const router = express.Router();

// Everything below requires a logged-in user.
router.use(protect);

// POST /api/emergency  (optional incident photos)
router.post(
  '/',
  upload.array('images', 4),
  [body('type').isIn(['ambulance', 'fire', 'disaster']).withMessage('Invalid emergency type')],
  validate,
  ctrl.createRequest
);

// GET /api/emergency/nearby?type=&lat=&lng=&radius=
router.get('/nearby', ctrl.getNearby);

// Recommendation endpoints.
router.post('/recommend/ambulance', ctrl.recommendAmbulance);
router.post('/recommend/fire', ctrl.recommendFire);
router.post('/recommend/disaster', ctrl.recommendDisaster);

// GET /api/emergency/history
router.get('/history', ctrl.emergencyHistory);

// PUT /api/emergency/:id/cancel
router.put('/:id/cancel', ctrl.cancelRequest);

// GET /api/emergency/:id
router.get('/:id', ctrl.getRequest);

module.exports = router;
