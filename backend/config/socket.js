/**
 * config/socket.js
 * ------------------------------------------------------------
 * Central Socket.IO setup for real-time GPS tracking.
 *
 * Responsibilities:
 *   - Initialise the Socket.IO server (called once from server.js).
 *   - Authenticate socket connections with the same JWT used by REST.
 *   - Manage "rooms" so location updates only reach the people
 *     involved in a given emergency (the requesting user + the
 *     responder, plus any admins watching the live map).
 *   - Expose helper getters (getIO / emitToRoom) so other layers
 *     (controllers, services) can push events without importing
 *     the raw socket object everywhere.
 *
 * Room naming convention:
 *   emergency:<emergencyRequestId>   -> everyone tracking one request
 *   provider:<providerId>            -> a single responder's channel
 *   admins                           -> all connected admin dashboards
 * ------------------------------------------------------------
 */
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');

// Holds the singleton io instance once initialised.
let io = null;

/**
 * Verify the JWT sent by the client during the socket handshake.
 * Token can be supplied as `auth.token` (preferred) or in the
 * Authorization header. Attaches the decoded user to socket.user.
 */
const socketAuth = (socket, next) => {
  try {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace('Bearer ', '');

    if (!token) return next(new Error('Authentication error: no token'));

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.user = decoded; // { id, role, ... }
    return next();
  } catch (err) {
    return next(new Error('Authentication error: invalid token'));
  }
};

/**
 * Initialise Socket.IO on top of the shared HTTP server.
 * @param {http.Server} httpServer - the server created in server.js
 * @returns {Server} the io instance
 */
const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || '*',
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Every connection must present a valid JWT.
  io.use(socketAuth);

  io.on('connection', (socket) => {
    console.log(`🔌 Socket connected: ${socket.id} (user ${socket.user?.id})`);

    // Personal room so the notificationService can push to one user.
    if (socket.user?.id) socket.join(`user:${socket.user.id}`);

    // Admins can opt into the global live-map feed.
    if (socket.user?.role === 'admin') socket.join('admins');

    /**
     * Client asks to watch a specific emergency (user or responder).
     * payload: { emergencyId }
     */
    socket.on('tracking:join', ({ emergencyId }) => {
      if (!emergencyId) return;
      socket.join(`emergency:${emergencyId}`);
      socket.emit('tracking:joined', { emergencyId });
    });

    /** Leave an emergency room (e.g. request completed/cancelled). */
    socket.on('tracking:leave', ({ emergencyId }) => {
      if (!emergencyId) return;
      socket.leave(`emergency:${emergencyId}`);
    });

    /**
     * A responder streams their live GPS position.
     * payload: { emergencyId, lat, lng, heading?, speed? }
     * We rebroadcast to everyone in that emergency's room.
     */
    socket.on('location:update', (payload) => {
      const { emergencyId } = payload || {};
      if (!emergencyId) return;
      io.to(`emergency:${emergencyId}`).emit('location:changed', {
        ...payload,
        providerId: socket.user?.id,
        at: Date.now(),
      });
      // Mirror to the admin live map.
      io.to('admins').emit('location:changed', {
        ...payload,
        providerId: socket.user?.id,
        at: Date.now(),
      });
    });

    socket.on('disconnect', (reason) => {
      console.log(`🔌 Socket disconnected: ${socket.id} (${reason})`);
    });
  });

  return io;
};

/** Return the initialised io instance (throws if used too early). */
const getIO = () => {
  if (!io) throw new Error('Socket.IO not initialised. Call initSocket() first.');
  return io;
};

/**
 * Convenience helper so services/controllers can emit to a room
 * without touching the raw io object.
 */
const emitToRoom = (room, event, data) => {
  if (!io) return;
  io.to(room).emit(event, data);
};

module.exports = { initSocket, getIO, emitToRoom };
