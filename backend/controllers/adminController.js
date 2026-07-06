/**
 * controllers/adminController.js
 * ------------------------------------------------------------
 * Admin console operations:
 *   - verify / reject providers (KYC)
 *   - approve / reject ambulances & fire brigades
 *   - manage users (list, change role, block/delete)
 *   - dashboard analytics (counts + trends)
 *   - operational reports (date-ranged export data)
 *
 * All routes are guarded by protect + authorize('admin').
 * ------------------------------------------------------------
 */
const User = require('../models/User');
const Provider = require('../models/Provider');
const Ambulance = require('../models/Ambulance');
const FireUnit = require('../models/FireUnit');
const EmergencyRequest = require('../models/EmergencyRequest');
const Payment = require('../models/Payment');
const { asyncHandler, ApiError } = require('../middleware/errorHandler');
const { notify } = require('../services/notificationService');

/**
 * @route   PUT /api/admin/providers/:id/verify
 * @desc    Approve or reject a provider's verification.
 *          body: { status: 'verified'|'rejected', note?: string }
 * @access  Admin
 */
const verifyProvider = asyncHandler(async (req, res) => {
  const { status, note } = req.body;
  if (!['verified', 'rejected'].includes(status)) {
    throw new ApiError(400, "status must be 'verified' or 'rejected'");
  }

  const provider = await Provider.findById(req.params.id).populate('user');
  if (!provider) throw new ApiError(404, 'Provider not found');

  provider.verificationStatus = status;
  provider.verificationNote = note || '';
  await provider.save();

  await notify({
    recipient: provider.user,
    title: `Verification ${status}`,
    message:
      status === 'verified'
        ? 'Congratulations! Your Life Saver profile is verified. You can go online now.'
        : `Your verification was rejected. ${note || ''}`,
    type: 'verification',
    channels: ['in-app', 'push', 'email'],
  });

  res.json({ success: true, message: `Provider ${status}`, data: provider });
});

/**
 * @route   GET /api/admin/providers?status=
 * @desc    List providers, optionally by verification status.
 * @access  Admin
 */
const listProviders = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.verificationStatus = req.query.status;
  const providers = await Provider.find(filter).populate('user', 'name email phone');
  res.json({ success: true, count: providers.length, data: providers });
});

/**
 * @route   PUT /api/admin/ambulances/:id/approve
 * @desc    Approve/reject an ambulance registration.
 * @access  Admin
 */
const approveAmbulance = asyncHandler(async (req, res) => {
  const { status } = req.body; // 'approved' | 'rejected'
  if (!['approved', 'rejected'].includes(status)) {
    throw new ApiError(400, "status must be 'approved' or 'rejected'");
  }
  const ambulance = await Ambulance.findByIdAndUpdate(
    req.params.id,
    { approvalStatus: status },
    { new: true }
  );
  if (!ambulance) throw new ApiError(404, 'Ambulance not found');
  res.json({ success: true, message: `Ambulance ${status}`, data: ambulance });
});

/**
 * @route   PUT /api/admin/fire-units/:id/approve
 * @desc    Approve/reject a fire brigade registration.
 * @access  Admin
 */
const approveFireUnit = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['approved', 'rejected'].includes(status)) {
    throw new ApiError(400, "status must be 'approved' or 'rejected'");
  }
  const unit = await FireUnit.findByIdAndUpdate(
    req.params.id,
    { approvalStatus: status },
    { new: true }
  );
  if (!unit) throw new ApiError(404, 'Fire unit not found');
  res.json({ success: true, message: `Fire unit ${status}`, data: unit });
});

/**
 * @route   GET /api/admin/users?role=&q=
 * @desc    List/search users.
 * @access  Admin
 */
const manageUsersList = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.q) {
    filter.$or = [
      { name: new RegExp(req.query.q, 'i') },
      { email: new RegExp(req.query.q, 'i') },
      { phone: new RegExp(req.query.q, 'i') },
    ];
  }
  const users = await User.find(filter).sort({ createdAt: -1 });
  res.json({ success: true, count: users.length, data: users });
});

/**
 * @route   PUT /api/admin/users/:id
 * @desc    Update a user's role or verification flag.
 * @access  Admin
 */
const updateUser = asyncHandler(async (req, res) => {
  const allowed = (({ role, isVerified }) => ({ role, isVerified }))(req.body);
  Object.keys(allowed).forEach((k) => allowed[k] === undefined && delete allowed[k]);

  const user = await User.findByIdAndUpdate(req.params.id, allowed, { new: true });
  if (!user) throw new ApiError(404, 'User not found');
  res.json({ success: true, message: 'User updated', data: user });
});

/**
 * @route   DELETE /api/admin/users/:id
 * @desc    Delete a user (and their provider profile, if any).
 * @access  Admin
 */
const deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  await Provider.findOneAndDelete({ user: user._id });
  res.json({ success: true, message: 'User deleted' });
});

/**
 * @route   GET /api/admin/dashboard
 * @desc    Headline metrics for the admin dashboard.
 * @access  Admin
 */
const dashboardAnalytics = asyncHandler(async (req, res) => {
  const [
    totalUsers,
    totalProviders,
    verifiedProviders,
    totalAmbulances,
    totalFireUnits,
    totalRequests,
    activeRequests,
    completedRequests,
    requestsByType,
  ] = await Promise.all([
    User.countDocuments({ role: 'user' }),
    Provider.countDocuments(),
    Provider.countDocuments({ verificationStatus: 'verified' }),
    Ambulance.countDocuments(),
    FireUnit.countDocuments(),
    EmergencyRequest.countDocuments(),
    EmergencyRequest.countDocuments({
      status: { $in: ['pending', 'accepted', 'en-route', 'arrived'] },
    }),
    EmergencyRequest.countDocuments({ status: 'completed' }),
    EmergencyRequest.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
  ]);

  res.json({
    success: true,
    data: {
      users: totalUsers,
      providers: { total: totalProviders, verified: verifiedProviders },
      fleet: { ambulances: totalAmbulances, fireUnits: totalFireUnits },
      requests: {
        total: totalRequests,
        active: activeRequests,
        completed: completedRequests,
        byType: requestsByType,
      },
    },
  });
});

/**
 * @route   GET /api/admin/reports?from=&to=&type=
 * @desc    Date-ranged report of emergency requests + averages.
 * @access  Admin
 */
const reports = asyncHandler(async (req, res) => {
  const { from, to, type } = req.query;
  const filter = {};
  if (type) filter.type = type;
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }

  const requests = await EmergencyRequest.find(filter)
    .sort({ createdAt: -1 })
    .populate('user', 'name phone')
    .populate({ path: 'assignedProvider', populate: { path: 'user', select: 'name' } });

  // Average response metrics for completed jobs in range.
  const completed = requests.filter((r) => r.status === 'completed');
  const avgEta =
    completed.length > 0
      ? Math.round(completed.reduce((s, r) => s + (r.etaMinutes || 0), 0) / completed.length)
      : 0;
  const avgDistance =
    completed.length > 0
      ? Math.round(
          (completed.reduce((s, r) => s + (r.distanceKm || 0), 0) / completed.length) * 100
        ) / 100
      : 0;

  res.json({
    success: true,
    summary: {
      total: requests.length,
      completed: completed.length,
      avgEtaMinutes: avgEta,
      avgDistanceKm: avgDistance,
    },
    data: requests,
  });
});

/**
 * @route   GET /api/admin/payments/dashboard
 * @desc    Payment headline metrics: total revenue + status counts.
 * @access  Admin
 */
const paymentsDashboard = asyncHandler(async (req, res) => {
  const [byStatus, revenueAgg, methodMix] = await Promise.all([
    Payment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Payment.aggregate([
      { $match: { status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    Payment.aggregate([
      { $match: { status: 'paid' } },
      { $group: { _id: '$method', count: { $sum: 1 }, amount: { $sum: '$amount' } } },
    ]),
  ]);

  const counts = byStatus.reduce((acc, r) => ({ ...acc, [r._id]: r.count }), {});
  const totalRevenue = revenueAgg[0]?.total || 0;

  res.json({
    success: true,
    data: {
      totalRevenue,
      currency: process.env.PAYMENT_CURRENCY || 'INR',
      successfulPayments: counts.paid || 0,
      pendingPayments: (counts.pending || 0) + (counts.created || 0),
      failedPayments: counts.failed || 0,
      refundedPayments: counts.refunded || 0,
      methodMix,
    },
  });
});

/**
 * @route   GET /api/admin/payments/report?from=&to=&status=&format=csv
 * @desc    Transaction report, optionally exported as CSV.
 * @access  Admin
 */
const paymentsReport = asyncHandler(async (req, res) => {
  const { from, to, status, format } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }

  const payments = await Payment.find(filter)
    .sort({ createdAt: -1 })
    .populate('user', 'name email phone')
    .populate('emergency', 'type')
    .populate({ path: 'provider', populate: { path: 'user', select: 'name' } });

  if (format === 'csv') {
    const header = [
      'Transaction ID',
      'Order ID',
      'User',
      'Emergency',
      'Provider',
      'Amount',
      'Currency',
      'Method',
      'Status',
      'Flow',
      'Invoice',
      'Date',
    ];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = payments.map((p) =>
      [
        p.transactionId || '',
        p.orderId || '',
        p.user?.name || '',
        p.emergency?.type || '',
        p.provider?.user?.name || '',
        p.amount,
        p.currency,
        p.method,
        p.status,
        p.flow,
        p.invoiceNumber || '',
        new Date(p.paymentDate || p.createdAt).toISOString(),
      ]
        .map(esc)
        .join(',')
    );
    const csv = [header.map(esc).join(','), ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="payments-report.csv"');
    return res.send(csv);
  }

  const totalRevenue = payments
    .filter((p) => p.status === 'paid')
    .reduce((s, p) => s + p.amount, 0);

  res.json({
    success: true,
    summary: { total: payments.length, totalRevenue, currency: process.env.PAYMENT_CURRENCY || 'INR' },
    data: payments.map((p) => ({
      id: p._id,
      transactionId: p.transactionId || p.orderId || '—',
      user: p.user?.name || '—',
      emergencyType: p.emergency?.type || '—',
      provider: p.provider?.user?.name || '—',
      amount: p.amount,
      currency: p.currency,
      method: p.method,
      status: p.status,
      flow: p.flow,
      invoiceNumber: p.invoiceNumber,
      dateTime: p.paymentDate || p.createdAt,
    })),
  });
});

module.exports = {
  verifyProvider,
  listProviders,
  approveAmbulance,
  approveFireUnit,
  manageUsersList,
  updateUser,
  deleteUser,
  dashboardAnalytics,
  reports,
  paymentsDashboard,
  paymentsReport,
};
