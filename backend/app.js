/**
 * app.js
 * ------------------------------------------------------------
 * Builds and configures the Express application:
 *   - global middleware (CORS, JSON/urlencoded parsing)
 *   - static serving of the local uploads folder
 *   - all API route mounts
 *   - health check
 *   - 404 + centralised error handling
 *
 * The HTTP server + Socket.IO are wired separately in server.js so
 * this module stays import-safe for testing.
 * ------------------------------------------------------------
 */
const path = require('path');
const express = require('express');
const cors = require('cors');

const { notFound, errorHandler } = require('./middleware/errorHandler');

// Route modules.
const authRoutes = require('./routes/authRoutes');
const emergencyRoutes = require('./routes/emergencyRoutes');
const providerRoutes = require('./routes/providerRoutes');
const ambulanceRoutes = require('./routes/ambulanceRoutes');
const fireRoutes = require('./routes/fireRoutes');
const trackingRoutes = require('./routes/trackingRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const adminRoutes = require('./routes/adminRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const { webhook } = require('./controllers/paymentController');

const app = express();

// ---- Global middleware -------------------------------------------
app.use(
  cors({
    origin: process.env.CLIENT_URL || '*',
    credentials: true,
  })
);

// The Razorpay webhook signature is computed over the RAW request body,
// so this one route must see the untouched bytes. It is registered
// BEFORE express.json() (which would otherwise consume the stream) and
// captures the raw Buffer for the controller to verify.
app.post(
  '/api/payment/webhook',
  express.raw({ type: 'application/json' }),
  webhook
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve any files kept locally (kept minimal — uploads go to Cloudinary).
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ---- Health check ------------------------------------------------
app.get('/api/health', (req, res) => {
  res.json({ success: true, service: 'RapidResQ API', status: 'ok', time: new Date() });
});

// ---- API routes --------------------------------------------------
app.use('/api/auth', authRoutes);
app.use('/api/emergency', emergencyRoutes);
app.use('/api/provider', providerRoutes);
app.use('/api/ambulances', ambulanceRoutes);
app.use('/api/fire-units', fireRoutes);
app.use('/api/tracking', trackingRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/payment', paymentRoutes);

// ---- Error handling (must be last) -------------------------------
app.use(notFound);
app.use(errorHandler);

module.exports = app;
