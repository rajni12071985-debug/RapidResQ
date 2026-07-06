/**
 * server.js
 * ------------------------------------------------------------
 * Application entry point. Responsibilities:
 *   1. Load environment variables (dotenv) FIRST.
 *   2. Connect to MongoDB.
 *   3. Create the raw HTTP server from the Express app.
 *   4. Attach Socket.IO for real-time tracking.
 *   5. Start listening and handle graceful shutdown.
 *
 * Keeping this separate from app.js means the app can be imported
 * in tests without opening ports or sockets.
 * ------------------------------------------------------------
 */
require('dotenv').config();

const http = require('http');
const app = require('./app');
const connectDB = require('./config/db');
const { initSocket } = require('./config/socket');

const PORT = process.env.PORT || 5000;

const start = async () => {
  // 1. Database.
  await connectDB();

  // 2. HTTP server wrapping the Express app.
  const server = http.createServer(app);

  // 3. Real-time layer.
  initSocket(server);

  // 4. Listen.
  server.listen(PORT, () => {
    console.log(`🚑 RapidResQ API running on http://localhost:${PORT} [${process.env.NODE_ENV}]`);
  });

  // 5. Safety nets — log and exit so a process manager can restart.
  process.on('unhandledRejection', (err) => {
    console.error('Unhandled Rejection:', err);
    server.close(() => process.exit(1));
  });
  process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully...');
    server.close(() => process.exit(0));
  });
};

start();
