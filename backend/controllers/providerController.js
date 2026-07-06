/**
 * controllers/providerController.js
 * ------------------------------------------------------------
 * Responder ("Life Saver") side of the platform:
 *   - become a provider + upload KYC documents
 *   - register a vehicle (ambulance / fire unit) + equipment
 *   - check verification status
 *   - go online/offline
 *   - accept / reject / complete an assigned emergency
 *
 * Job state changes are broadcast in real time and trigger user
 * notifications through the notificationService.
 * ------------------------------------------------------------
 */
const Provider = require('../models/Provider');
const Ambulance = require('../models/Ambulance');
const FireUnit = require('../models/FireUnit');
const User = require('../models/User');
const EmergencyRequest = require('../models/EmergencyRequest');
const Payment = require('../models/Payment');
const { asyncHandler, ApiError } = require('../middleware/errorHandler');
const { notify } = require('../services/notificationService');
const { getDistanceAndEta } = require('../services/locationService');
const { emitToRoom } = require('../config/socket');
const { calculateEstimate } = require('../utils/estimate');
const gateway = require('../services/paymentGateway');
const { markPaid } = require('./paymentController');

/** Load the Provider profile owned by the logged-in user. */
const getMyProvider = async (userId) => Provider.findOne({ user: userId });

/**
 * @route   POST /api/provider/register
 * @desc    "Become a Life Saver" — create a provider profile and
 *          promote the user's role to `provider`.
 * @access  Private
 */
const becomeLifeSaver = asyncHandler(async (req, res) => {
  const existing = await getMyProvider(req.user._id);
  if (existing) throw new ApiError(409, 'You are already registered as a provider');

  const { serviceType, organizationName, licenseNumber } = req.body;

  const provider = await Provider.create({
    user: req.user._id,
    serviceType,
    organizationName,
    licenseNumber,
  });

  // Promote the account role.
  await User.findByIdAndUpdate(req.user._id, { role: 'provider' });

  res.status(201).json({
    success: true,
    message: 'Provider profile created. Please upload documents for verification.',
    data: provider,
  });
});

/**
 * @route   POST /api/provider/documents
 * @desc    Upload KYC documents (multipart -> Cloudinary via multer).
 * @access  Private (provider)
 */
const uploadDocuments = asyncHandler(async (req, res) => {
  const provider = await getMyProvider(req.user._id);
  if (!provider) throw new ApiError(404, 'Provider profile not found');
  if (!req.files || req.files.length === 0) throw new ApiError(400, 'No files uploaded');

  const labels = [].concat(req.body.labels || []); // optional parallel array
  const docs = req.files.map((f, i) => ({
    label: labels[i] || f.originalname,
    url: f.path, // Cloudinary secure_url
    publicId: f.filename, // Cloudinary public_id
  }));

  provider.documents.push(...docs);
  // Re-submitting documents moves verification back to pending.
  provider.verificationStatus = 'pending';
  await provider.save();

  res.status(201).json({ success: true, message: 'Documents uploaded', data: provider.documents });
});

/**
 * @route   POST /api/provider/vehicle
 * @desc    Register a vehicle. Creates an Ambulance or FireUnit
 *          depending on the provider's serviceType.
 * @access  Private (provider)
 */
const vehicleRegistration = asyncHandler(async (req, res) => {
  const provider = await getMyProvider(req.user._id);
  if (!provider) throw new ApiError(404, 'Provider profile not found');

  if (provider.serviceType === 'ambulance') {
    const { vehicleNumber, model, type, capacity } = req.body;
    const ambulance = await Ambulance.create({
      provider: provider._id,
      vehicleNumber,
      model,
      type,
      capacity,
    });
    return res.status(201).json({ success: true, message: 'Ambulance registered', data: ambulance });
  }

  if (provider.serviceType === 'fire') {
    const { vehicleNumber, stationName, type, waterCapacityLitres, crewSize } = req.body;
    const unit = await FireUnit.create({
      provider: provider._id,
      vehicleNumber,
      stationName,
      type,
      waterCapacityLitres,
      crewSize,
    });
    return res.status(201).json({ success: true, message: 'Fire unit registered', data: unit });
  }

  throw new ApiError(400, 'Vehicle registration is not applicable for this service type');
});

/**
 * @route   PUT /api/provider/equipment/:vehicleId
 * @desc    Update the equipment/capability inventory of a vehicle.
 * @access  Private (provider)
 */
const equipmentDetails = asyncHandler(async (req, res) => {
  const provider = await getMyProvider(req.user._id);
  if (!provider) throw new ApiError(404, 'Provider profile not found');

  const Model = provider.serviceType === 'fire' ? FireUnit : Ambulance;
  const vehicle = await Model.findOne({ _id: req.params.vehicleId, provider: provider._id });
  if (!vehicle) throw new ApiError(404, 'Vehicle not found');

  // For ambulances update `equipment`, for fire units update `capabilities`.
  const field = provider.serviceType === 'fire' ? 'capabilities' : 'equipment';
  vehicle[field] = { ...vehicle[field].toObject(), ...(req.body.equipment || req.body) };
  await vehicle.save();

  res.json({ success: true, message: 'Equipment updated', data: vehicle });
});

/**
 * @route   GET /api/provider/verification-status
 * @desc    Check where the provider sits in the verification flow.
 * @access  Private (provider)
 */
const verificationStatus = asyncHandler(async (req, res) => {
  const provider = await getMyProvider(req.user._id);
  if (!provider) throw new ApiError(404, 'Provider profile not found');
  res.json({
    success: true,
    data: {
      status: provider.verificationStatus,
      note: provider.verificationNote,
      documents: provider.documents.length,
    },
  });
});

/**
 * @route   PUT /api/provider/availability
 * @desc    Toggle online/offline. When going online the responder
 *          also pushes their current location.
 * @access  Private (provider)
 */
const toggleAvailability = asyncHandler(async (req, res) => {
  const provider = await getMyProvider(req.user._id);
  if (!provider) throw new ApiError(404, 'Provider profile not found');
  if (provider.verificationStatus !== 'verified') {
    throw new ApiError(403, 'You must be verified before going online');
  }

  const { isOnline, lat, lng } = req.body;
  provider.isOnline = Boolean(isOnline);
  if (lat != null && lng != null) {
    provider.currentLocation = {
      type: 'Point',
      coordinates: [Number(lng), Number(lat)],
      updatedAt: new Date(),
    };
  }
  await provider.save();

  // Keep any linked vehicles in sync (available when online).
  const vehicleStatus = provider.isOnline ? 'available' : 'offline';
  await Ambulance.updateMany({ provider: provider._id }, { status: vehicleStatus });
  await FireUnit.updateMany({ provider: provider._id }, { status: vehicleStatus });

  res.json({
    success: true,
    message: `You are now ${provider.isOnline ? 'online' : 'offline'}`,
    data: { isOnline: provider.isOnline },
  });
});

/**
 * @route   PUT /api/provider/requests/:id/accept
 * @desc    Accept an emergency request, assign self + vehicle,
 *          compute distance/ETA, and notify the caller.
 * @access  Private (provider)
 */
const acceptRequest = asyncHandler(async (req, res) => {
  const provider = await getMyProvider(req.user._id);
  if (!provider) throw new ApiError(404, 'Provider profile not found');

  const request = await EmergencyRequest.findById(req.params.id).populate('user');
  if (!request) throw new ApiError(404, 'Request not found');
  if (request.status !== 'pending') {
    throw new ApiError(409, 'This request has already been handled');
  }

  // Pick the provider's first available vehicle of the right kind.
  let vehicle = null;
  let kind = null;
  if (provider.serviceType === 'ambulance') {
    vehicle = await Ambulance.findOne({ provider: provider._id, status: 'available' });
    kind = 'Ambulance';
  } else if (provider.serviceType === 'fire') {
    vehicle = await FireUnit.findOne({ provider: provider._id, status: 'available' });
    kind = 'FireUnit';
  }

  // Distance/ETA from responder to the incident.
  const [pLng, pLat] = provider.currentLocation.coordinates;
  const [iLng, iLat] = request.location.coordinates;
  const { distanceKm, etaMinutes } = await getDistanceAndEta(
    { lat: pLat, lng: pLng },
    { lat: iLat, lng: iLng }
  );

  request.status = 'accepted';
  request.assignedProvider = provider._id;
  request.assignedVehicle = vehicle ? { kind, ref: vehicle._id } : { kind: null, ref: null };
  request.distanceKm = distanceKm;
  request.etaMinutes = etaMinutes;
  request.acceptedAt = new Date();
  await request.save();

  if (vehicle) {
    vehicle.status = 'busy';
    await vehicle.save();
  }

  // Notify the caller (in-app + push + SMS).
  await notify({
    recipient: request.user,
    title: 'Help is on the way 🚑',
    message: `A responder accepted your request. ETA ~${etaMinutes} min (${distanceKm} km).`,
    type: 'assignment',
    channels: ['in-app', 'push', 'sms'],
    data: { emergencyId: request._id, providerId: provider._id, etaMinutes, distanceKm },
  });

  // Real-time update to the emergency room.
  emitToRoom(`emergency:${request._id}`, 'emergency:accepted', {
    emergencyId: request._id,
    providerId: provider._id,
    etaMinutes,
    distanceKm,
  });

  res.json({ success: true, message: 'Request accepted', data: request });
});

/**
 * @route   PUT /api/provider/requests/:id/reject
 * @desc    Reject a request (stays pending for other responders).
 * @access  Private (provider)
 */
const rejectRequest = asyncHandler(async (req, res) => {
  const request = await EmergencyRequest.findById(req.params.id);
  if (!request) throw new ApiError(404, 'Request not found');
  // Rejection here is a decline-to-take; the request remains open
  // so other nearby responders can still accept it.
  res.json({
    success: true,
    message: 'You declined this request. It remains open for other responders.',
    data: { emergencyId: request._id },
  });
});

/**
 * @route   PUT /api/provider/requests/:id/complete
 * @desc    Mark an accepted request as completed, free the vehicle,
 *          bump the provider's completed-jobs counter.
 * @access  Private (provider)
 */
const completeRequest = asyncHandler(async (req, res) => {
  const provider = await getMyProvider(req.user._id);
  if (!provider) throw new ApiError(404, 'Provider profile not found');

  const request = await EmergencyRequest.findById(req.params.id).populate('user');
  if (!request) throw new ApiError(404, 'Request not found');
  if (String(request.assignedProvider) !== String(provider._id)) {
    throw new ApiError(403, 'This request is not assigned to you');
  }
  if (!['accepted', 'en-route', 'arrived'].includes(request.status)) {
    throw new ApiError(400, `Cannot complete a ${request.status} request`);
  }

  request.status = 'completed';
  request.completedAt = new Date();
  await request.save();

  // Free the assigned vehicle.
  if (request.assignedVehicle?.kind === 'Ambulance') {
    await Ambulance.findByIdAndUpdate(request.assignedVehicle.ref, { status: 'available' });
  } else if (request.assignedVehicle?.kind === 'FireUnit') {
    await FireUnit.findByIdAndUpdate(request.assignedVehicle.ref, { status: 'available' });
  }

  provider.completedJobs += 1;
  await provider.save();

  await notify({
    recipient: request.user,
    title: 'Emergency resolved ✅',
    message: 'Your emergency request has been marked as completed. Stay safe!',
    type: 'status',
    channels: ['in-app', 'push'],
    data: { emergencyId: request._id },
  });

  emitToRoom(`emergency:${request._id}`, 'emergency:completed', { emergencyId: request._id });

  // ---- Final bill + UPI QR for the "Pay After Service" flow ----------
  // If the citizen chose pay-after (a pending Payment exists) OR no
  // payment has been made at all, raise the final bill and generate a
  // QR the citizen can scan to pay online.
  let finalBill = null;
  const alreadyPaid = await Payment.findOne({ emergency: request._id, status: 'paid' });
  if (!alreadyPaid) {
    finalBill = await raiseFinalBill(request, provider);
    emitToRoom(`emergency:${request._id}`, 'payment:qr', {
      emergencyId: request._id,
      paymentId: finalBill.paymentId,
      amount: finalBill.amount,
      currency: finalBill.currency,
      qr: finalBill.qr,
    });
    await notify({
      recipient: request.user,
      title: 'Final bill ready 🧾',
      message: `Your service is complete. Amount due: ${finalBill.currency} ${finalBill.amount}. Scan the QR to pay.`,
      type: 'status',
      channels: ['in-app', 'push'],
      data: { emergencyId: request._id, paymentId: finalBill.paymentId },
    });
  }

  res.json({ success: true, message: 'Request completed', data: request, finalBill });
});

/**
 * Build (or reuse) the pending Payment for a completed emergency and
 * attach a freshly rendered UPI QR. Returns a small summary object.
 */
async function raiseFinalBill(request, provider) {
  const QRCode = require('qrcode');

  const est = calculateEstimate({
    type: request.type,
    severity: request.severity,
    distanceKm: request.distanceKm ?? undefined,
  });

  let payment = await Payment.findOne({
    emergency: request._id,
    flow: 'pay-after',
    status: { $in: ['created', 'pending'] },
  });

  if (!payment) {
    payment = await Payment.create({
      user: request.user._id || request.user,
      emergency: request._id,
      provider: provider._id,
      flow: 'pay-after',
      amount: est.total,
      currency: est.currency,
      breakdown: [...est.lines, { label: `Taxes (${est.taxPercent}%)`, amount: est.tax }],
      status: 'pending',
    });
  } else {
    // Refresh to the authoritative final amount + link the provider.
    payment.amount = est.total;
    payment.currency = est.currency;
    payment.breakdown = [...est.lines, { label: `Taxes (${est.taxPercent}%)`, amount: est.tax }];
    payment.provider = provider._id;
  }

  const upiPayload = gateway.buildUpiPayload({
    amount: payment.amount,
    transactionRef: String(payment._id),
    note: `RapidResQ ${request.type} service`,
  });
  const dataUrl = await QRCode.toDataURL(upiPayload, { margin: 1, width: 320 });

  payment.qr = { payload: upiPayload, dataUrl };
  await payment.save();

  return {
    paymentId: payment._id,
    amount: payment.amount,
    currency: payment.currency,
    breakdown: payment.breakdown,
    qr: { payload: upiPayload, dataUrl },
  };
}

/**
 * @route   PUT /api/provider/requests/:id/payment-received
 * @desc    Provider manually marks a pay-after payment as received
 *          (e.g. cash / verified UPI). Generates the invoice.
 * @access  Private (provider)
 */
const markPaymentReceived = asyncHandler(async (req, res) => {
  const provider = await getMyProvider(req.user._id);
  if (!provider) throw new ApiError(404, 'Provider profile not found');

  const request = await EmergencyRequest.findById(req.params.id);
  if (!request) throw new ApiError(404, 'Request not found');
  if (String(request.assignedProvider) !== String(provider._id)) {
    throw new ApiError(403, 'This request is not assigned to you');
  }

  const payment = await Payment.findOne({
    emergency: request._id,
    status: { $in: ['created', 'pending'] },
  }).sort({ createdAt: -1 });
  if (!payment) throw new ApiError(404, 'No pending payment for this request');

  const method = req.body.method || payment.method || 'upi';
  await markPaid(payment, { transactionId: payment.transactionId || `manual_${payment._id}`, method });

  emitToRoom(`emergency:${request._id}`, 'payment:updated', {
    emergencyId: request._id,
    paymentId: payment._id,
    status: 'paid',
  });

  res.json({
    success: true,
    message: 'Payment marked as received',
    data: {
      paymentId: payment._id,
      status: payment.status,
      invoiceNumber: payment.invoiceNumber,
      invoiceUrl: payment.invoiceUrl,
    },
  });
});

/**
 * @route   GET /api/provider/requests
 * @desc    Requests currently assigned to this provider.
 * @access  Private (provider)
 */
const myAssignedRequests = asyncHandler(async (req, res) => {
  const provider = await getMyProvider(req.user._id);
  if (!provider) throw new ApiError(404, 'Provider profile not found');
  const requests = await EmergencyRequest.find({
    assignedProvider: provider._id,
    status: { $in: ['accepted', 'en-route', 'arrived'] },
  })
    .sort({ createdAt: -1 })
    .populate('user', 'name phone');
  res.json({ success: true, count: requests.length, data: requests });
});

module.exports = {
  becomeLifeSaver,
  uploadDocuments,
  vehicleRegistration,
  equipmentDetails,
  verificationStatus,
  toggleAvailability,
  acceptRequest,
  rejectRequest,
  completeRequest,
  markPaymentReceived,
  myAssignedRequests,
};
