/**
 * middleware/errorHandler.js
 * ------------------------------------------------------------
 * Centralised error handling so controllers can simply `throw`
 * (or call next(err)) and get a consistent JSON error shape.
 *
 * Exports:
 *   notFound      -> 404 handler for unmatched routes.
 *   errorHandler  -> final error-handling middleware (4 args).
 *   ApiError      -> small helper to throw errors with a status.
 *   asyncHandler  -> wraps async controllers so rejected promises
 *                    flow into errorHandler without try/catch noise.
 * ------------------------------------------------------------
 */

/** Lightweight typed error carrying an HTTP status code. */
class ApiError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

/** Wrap an async route handler and forward rejections to next(). */
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

/** 404 for routes that didn't match anything. */
const notFound = (req, res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

/**
 * Final error handler. Normalises common Mongoose/JWT errors into
 * friendly messages and hides stack traces in production.
 */
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';

  // Mongoose: bad ObjectId.
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  }

  // Mongoose: duplicate unique key.
  if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyValue || {})[0];
    message = `Duplicate value for field: ${field}`;
  }

  // Mongoose: schema validation.
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors).map((e) => e.message).join(', ');
  }

  if (process.env.NODE_ENV !== 'production') {
    console.error('💥', err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
  });
};

module.exports = { ApiError, asyncHandler, notFound, errorHandler };
