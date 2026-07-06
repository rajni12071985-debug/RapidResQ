/**
 * controllers/fireController.js
 * ------------------------------------------------------------
 * Endpoints scoped to fire units: list/browse, fetch one, update
 * live location, and change operational status. Mirrors
 * ambulanceController but for the FireUnit model.
 * ------------------------------------------------------------
 */
const FireUnit = require('../models/FireUnit');
const Provider = require('../models/Provider');
const { asyncHandler, ApiError } = require('../middleware/errorHandler');

/**
 * @route   GET /api/fire-units
 * @desc    List fire units (optional status/approval filters).
 * @access  Private
 */
const listFireUnits = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.approvalStatus) filter.approvalStatus = req.query.approvalStatus;

  const units = await FireUnit.find(filter).populate({
    path: 'provider',
    populate: { path: 'user', select: 'name phone' },
  });
  res.json({ success: true, count: units.length, data: units });
});

/**
 * @route   GET /api/fire-units/:id
 * @desc    Fetch a single fire unit.
 * @access  Private
 */
const getFireUnit = asyncHandler(async (req, res) => {
  const unit = await FireUnit.findById(req.params.id).populate('provider');
  if (!unit) throw new ApiError(404, 'Fire unit not found');
  res.json({ success: true, data: unit });
});

/**
 * @route   PUT /api/fire-units/:id/location
 * @desc    Update a fire unit's live GPS position.
 * @access  Private (provider)
 */
const updateLocation = asyncHandler(async (req, res) => {
  const { lat, lng } = req.body;
  if (lat == null || lng == null) throw new ApiError(400, 'lat/lng required');

  const provider = await Provider.findOne({ user: req.user._id });
  const unit = await FireUnit.findOne({ _id: req.params.id, provider: provider?._id });
  if (!unit) throw new ApiError(404, 'Fire unit not found or not yours');

  unit.currentLocation = {
    type: 'Point',
    coordinates: [Number(lng), Number(lat)],
    updatedAt: new Date(),
  };
  await unit.save();
  res.json({ success: true, message: 'Location updated', data: unit.currentLocation });
});

/**
 * @route   PUT /api/fire-units/:id/status
 * @desc    Change operational status (available/busy/offline).
 * @access  Private (provider)
 */
const updateStatus = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  const unit = await FireUnit.findOne({ _id: req.params.id, provider: provider?._id });
  if (!unit) throw new ApiError(404, 'Fire unit not found or not yours');

  unit.status = req.body.status;
  await unit.save();
  res.json({ success: true, message: 'Status updated', data: unit });
});

module.exports = { listFireUnits, getFireUnit, updateLocation, updateStatus };
