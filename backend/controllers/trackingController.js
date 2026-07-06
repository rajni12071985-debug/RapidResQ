/**
 * controllers/trackingController.js
 * ------------------------------------------------------------
 * Real-time tracking REST endpoints. These complement the Socket.IO
 * stream (config/socket.js): sockets carry the high-frequency live
 * feed, while these HTTP routes persist breadcrumbs and answer
 * on-demand queries (current location, distance, ETA, live map).
 * ------------------------------------------------------------
 */
const EmergencyRequest = require('../models/EmergencyRequest');
const Provider = require('../models/Provider');
const { asyncHandler, ApiError } = require('../middleware/errorHandler');
const { getDistanceAndEta } = require('../services/locationService');
const { emitToRoom } = require('../config/socket');

/**
 * @route   POST /api/tracking/:emergencyId/location
 * @desc    Responder pushes a live GPS point. We persist it to the
 *          request's trail, refresh distance/ETA, and broadcast.
 * @access  Private (provider)
 */
const liveGpsUpdate = asyncHandler(async (req, res) => {
  const { lat, lng } = req.body;
  if (lat == null || lng == null) throw new ApiError(400, 'lat/lng required');

  const request = await EmergencyRequest.findById(req.params.emergencyId);
  if (!request) throw new ApiError(404, 'Request not found');

  // Also keep the provider's own currentLocation fresh.
  const provider = await Provider.findOne({ user: req.user._id });
  if (provider) {
    provider.currentLocation = {
      type: 'Point',
      coordinates: [Number(lng), Number(lat)],
      updatedAt: new Date(),
    };
    await provider.save();
  }

  // Append breadcrumb (cap the trail length to keep docs small).
  request.trackingTrail.push({ coordinates: [Number(lng), Number(lat)], at: new Date() });
  if (request.trackingTrail.length > 500) request.trackingTrail.shift();

  // Recompute live distance & ETA to the incident.
  const [iLng, iLat] = request.location.coordinates;
  const { distanceKm, etaMinutes } = await getDistanceAndEta(
    { lat: Number(lat), lng: Number(lng) },
    { lat: iLat, lng: iLng }
  );
  request.distanceKm = distanceKm;
  request.etaMinutes = etaMinutes;

  // Auto-advance status to en-route once the responder starts moving.
  if (request.status === 'accepted') request.status = 'en-route';
  await request.save();

  // Broadcast to everyone tracking this request + admin live map.
  const payload = { emergencyId: request._id, lat, lng, distanceKm, etaMinutes, at: Date.now() };
  emitToRoom(`emergency:${request._id}`, 'location:changed', payload);
  emitToRoom('admins', 'location:changed', payload);

  res.json({ success: true, message: 'Location recorded', data: { distanceKm, etaMinutes } });
});

/**
 * @route   GET /api/tracking/:emergencyId/current
 * @desc    Latest known responder location for a request.
 * @access  Private
 */
const currentLocation = asyncHandler(async (req, res) => {
  const request = await EmergencyRequest.findById(req.params.emergencyId);
  if (!request) throw new ApiError(404, 'Request not found');

  const last = request.trackingTrail[request.trackingTrail.length - 1] || null;
  res.json({
    success: true,
    data: {
      current: last ? { lng: last.coordinates[0], lat: last.coordinates[1], at: last.at } : null,
      distanceKm: request.distanceKm,
      etaMinutes: request.etaMinutes,
      status: request.status,
    },
  });
});

/**
 * @route   GET /api/tracking/distance?fromLat=&fromLng=&toLat=&toLng=
 * @desc    On-demand distance between two points.
 * @access  Private
 */
const distanceCalculation = asyncHandler(async (req, res) => {
  const { fromLat, fromLng, toLat, toLng } = req.query;
  const { distanceKm } = await getDistanceAndEta(
    { lat: Number(fromLat), lng: Number(fromLng) },
    { lat: Number(toLat), lng: Number(toLng) }
  );
  res.json({ success: true, data: { distanceKm } });
});

/**
 * @route   GET /api/tracking/eta?fromLat=&fromLng=&toLat=&toLng=
 * @desc    On-demand ETA (with live traffic when Maps key present).
 * @access  Private
 */
const etaCalculation = asyncHandler(async (req, res) => {
  const { fromLat, fromLng, toLat, toLng } = req.query;
  const { distanceKm, etaMinutes, source } = await getDistanceAndEta(
    { lat: Number(fromLat), lng: Number(fromLng) },
    { lat: Number(toLat), lng: Number(toLng) }
  );
  res.json({ success: true, data: { distanceKm, etaMinutes, source } });
});

/**
 * @route   GET /api/tracking/live-map
 * @desc    Snapshot of every active emergency + its responder's last
 *          known position — powers the admin/live dashboard map.
 * @access  Private (admin)
 */
const liveMap = asyncHandler(async (req, res) => {
  const active = await EmergencyRequest.find({
    status: { $in: ['pending', 'accepted', 'en-route', 'arrived'] },
  })
    .select('type severity status location trackingTrail assignedProvider etaMinutes distanceKm')
    .populate({ path: 'assignedProvider', populate: { path: 'user', select: 'name phone' } });

  const markers = active.map((r) => {
    const last = r.trackingTrail[r.trackingTrail.length - 1];
    return {
      emergencyId: r._id,
      type: r.type,
      severity: r.severity,
      status: r.status,
      incident: { lng: r.location.coordinates[0], lat: r.location.coordinates[1] },
      responder: last ? { lng: last.coordinates[0], lat: last.coordinates[1] } : null,
      etaMinutes: r.etaMinutes,
      distanceKm: r.distanceKm,
    };
  });

  res.json({ success: true, count: markers.length, data: markers });
});

module.exports = {
  liveGpsUpdate,
  currentLocation,
  distanceCalculation,
  etaCalculation,
  liveMap,
};
