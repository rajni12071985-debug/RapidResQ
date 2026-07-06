/**
 * controllers/ambulanceController.js
 * ------------------------------------------------------------
 * CRUD-ish endpoints scoped to ambulances: list/browse, fetch one,
 * update live location, and change operational status. Admin
 * approval lives in adminController.
 * ------------------------------------------------------------
 */
const Ambulance = require('../models/Ambulance');
const Provider = require('../models/Provider');
const { asyncHandler, ApiError } = require('../middleware/errorHandler');

/**
 * @route   GET /api/ambulances
 * @desc    List ambulances (optionally filter by status/approval).
 * @access  Private
 */
const listAmbulances = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.approvalStatus) filter.approvalStatus = req.query.approvalStatus;

  const ambulances = await Ambulance.find(filter).populate({
    path: 'provider',
    populate: { path: 'user', select: 'name phone' },
  });
  res.json({ success: true, count: ambulances.length, data: ambulances });
});

/**
 * @route   GET /api/ambulances/:id
 * @desc    Fetch a single ambulance.
 * @access  Private
 */
const getAmbulance = asyncHandler(async (req, res) => {
  const ambulance = await Ambulance.findById(req.params.id).populate('provider');
  if (!ambulance) throw new ApiError(404, 'Ambulance not found');
  res.json({ success: true, data: ambulance });
});

/**
 * @route   PUT /api/ambulances/:id/location
 * @desc    Update an ambulance's live GPS position.
 * @access  Private (provider)
 */
const updateLocation = asyncHandler(async (req, res) => {
  const { lat, lng } = req.body;
  if (lat == null || lng == null) throw new ApiError(400, 'lat/lng required');

  // Ensure the caller owns this ambulance.
  const provider = await Provider.findOne({ user: req.user._id });
  const ambulance = await Ambulance.findOne({ _id: req.params.id, provider: provider?._id });
  if (!ambulance) throw new ApiError(404, 'Ambulance not found or not yours');

  ambulance.currentLocation = {
    type: 'Point',
    coordinates: [Number(lng), Number(lat)],
    updatedAt: new Date(),
  };
  await ambulance.save();
  res.json({ success: true, message: 'Location updated', data: ambulance.currentLocation });
});

/**
 * @route   PUT /api/ambulances/:id/status
 * @desc    Change operational status (available/busy/offline).
 * @access  Private (provider)
 */
const updateStatus = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  const ambulance = await Ambulance.findOne({ _id: req.params.id, provider: provider?._id });
  if (!ambulance) throw new ApiError(404, 'Ambulance not found or not yours');

  ambulance.status = req.body.status;
  await ambulance.save();
  res.json({ success: true, message: 'Status updated', data: ambulance });
});

module.exports = { listAmbulances, getAmbulance, updateLocation, updateStatus };
