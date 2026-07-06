/**
 * controllers/emergencyController.js
 * ------------------------------------------------------------
 * Citizen-facing emergency endpoints: raising a request, finding
 * and recommending responders, cancelling, and viewing history.
 *
 * Heavy lifting (geo queries, scoring, ETA) is delegated to the
 * services layer so these handlers stay thin and readable.
 * ------------------------------------------------------------
 */
const EmergencyRequest = require('../models/EmergencyRequest');
const { asyncHandler, ApiError } = require('../middleware/errorHandler');
const {
  getNearbyResponders,
  recommendBestAmbulance,
  recommendFireUnit,
  recommendDisasterTeam,
} = require('../services/recommendationService');
const { reverseGeocode } = require('../services/locationService');
const { notify } = require('../services/notificationService');
const { emitToRoom } = require('../config/socket');

/** Pull {lat,lng} from the request body and validate it. */
const readIncident = (body) => {
  const lat = Number(body.lat ?? body.latitude);
  const lng = Number(body.lng ?? body.longitude);
  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    throw new ApiError(400, 'Valid lat/lng are required');
  }
  return { lat, lng };
};

/**
 * @route   POST /api/emergency
 * @desc    Create a new emergency request.
 * @access  Private (user)
 */
const createRequest = asyncHandler(async (req, res) => {
  const { type, description, severity } = req.body;
  const { lat, lng } = readIncident(req.body);

  // Any photos uploaded via multer -> Cloudinary.
  const images = (req.files || []).map((f) => ({ url: f.path, publicId: f.filename }));

  // Best-effort human-readable address for the incident.
  const address = (await reverseGeocode(lat, lng)) || req.body.address || '';

  const request = await EmergencyRequest.create({
    user: req.user._id,
    type,
    description,
    severity,
    images,
    location: { type: 'Point', coordinates: [lng, lat], address },
    status: 'pending',
  });

  // Notify all matching online responders in the area (fan-out).
  const responders = await getNearbyResponders(type, { lat, lng });
  responders.forEach((r) => {
    const providerUserId = r.provider?.user || r.user?._id;
    if (providerUserId) {
      emitToRoom(`user:${providerUserId}`, 'emergency:new', {
        emergencyId: request._id,
        type,
        severity,
        location: { lat, lng, address },
      });
    }
  });

  res.status(201).json({
    success: true,
    message: 'Emergency request created. Searching for the nearest responder...',
    data: request,
    nearbyCount: responders.length,
  });
});

/**
 * @route   GET /api/emergency/nearby?type=&lat=&lng=&radius=
 * @desc    List nearby available responders (no assignment).
 * @access  Private
 */
const getNearby = asyncHandler(async (req, res) => {
  const type = req.query.type || 'ambulance';
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const radius = Number(req.query.radius) || undefined;
  if (Number.isNaN(lat) || Number.isNaN(lng)) throw new ApiError(400, 'lat/lng required');

  const responders = await getNearbyResponders(type, { lat, lng }, radius);
  res.json({ success: true, count: responders.length, data: responders });
});

/**
 * @route   POST /api/emergency/recommend/ambulance
 * @desc    Return ranked ambulances + the single best pick.
 * @access  Private
 */
const recommendAmbulance = asyncHandler(async (req, res) => {
  const { lat, lng } = readIncident(req.body);
  const { ranked, best } = await recommendBestAmbulance({ lat, lng }, req.body.severity);
  res.json({ success: true, best, ranked });
});

/**
 * @route   POST /api/emergency/recommend/fire
 * @desc    Return ranked fire units + the best pick.
 * @access  Private
 */
const recommendFire = asyncHandler(async (req, res) => {
  const { lat, lng } = readIncident(req.body);
  const { ranked, best } = await recommendFireUnit({ lat, lng }, req.body.hazard);
  res.json({ success: true, best, ranked });
});

/**
 * @route   POST /api/emergency/recommend/disaster
 * @desc    Return ranked disaster teams + the best pick.
 * @access  Private
 */
const recommendDisaster = asyncHandler(async (req, res) => {
  const { lat, lng } = readIncident(req.body);
  const { ranked, best } = await recommendDisasterTeam({ lat, lng });
  res.json({ success: true, best, ranked });
});

/**
 * @route   PUT /api/emergency/:id/cancel
 * @desc    Cancel a pending/accepted request (owner only).
 * @access  Private (user)
 */
const cancelRequest = asyncHandler(async (req, res) => {
  const request = await EmergencyRequest.findById(req.params.id).populate('assignedProvider');
  if (!request) throw new ApiError(404, 'Request not found');
  if (String(request.user) !== String(req.user._id)) {
    throw new ApiError(403, 'You can only cancel your own request');
  }
  if (['completed', 'cancelled'].includes(request.status)) {
    throw new ApiError(400, `Cannot cancel a ${request.status} request`);
  }

  request.status = 'cancelled';
  request.cancelledAt = new Date();
  request.cancelReason = req.body.reason || 'Cancelled by user';
  await request.save();

  // Let anyone tracking this request know it is off.
  emitToRoom(`emergency:${request._id}`, 'emergency:cancelled', { emergencyId: request._id });

  res.json({ success: true, message: 'Request cancelled', data: request });
});

/**
 * @route   GET /api/emergency/history
 * @desc    Paginated history of the caller's past requests.
 * @access  Private (user)
 */
const emergencyHistory = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;

  const filter = { user: req.user._id };
  const [items, total] = await Promise.all([
    EmergencyRequest.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate({ path: 'assignedProvider', populate: { path: 'user', select: 'name phone' } }),
    EmergencyRequest.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: items,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

/**
 * @route   GET /api/emergency/:id
 * @desc    Fetch one request (owner or assigned provider).
 * @access  Private
 */
const getRequest = asyncHandler(async (req, res) => {
  const request = await EmergencyRequest.findById(req.params.id)
    .populate('user', 'name phone')
    .populate({ path: 'assignedProvider', populate: { path: 'user', select: 'name phone' } });
  if (!request) throw new ApiError(404, 'Request not found');
  res.json({ success: true, data: request });
});

module.exports = {
  createRequest,
  getNearby,
  recommendAmbulance,
  recommendFire,
  recommendDisaster,
  cancelRequest,
  emergencyHistory,
  getRequest,
};
