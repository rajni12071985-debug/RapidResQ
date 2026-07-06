/**
 * middleware/auth.js
 * ------------------------------------------------------------
 * JWT authentication + role-based authorization middleware.
 *
 *   protect        -> verifies the Bearer token, loads the user,
 *                     and attaches it to req.user.
 *   authorize(...) -> factory that restricts a route to given roles.
 *
 * Usage:
 *   router.get('/me', protect, handler)
 *   router.get('/admin', protect, authorize('admin'), handler)
 * ------------------------------------------------------------
 */
const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Ensure the request carries a valid JWT and load the account.
 */
const protect = async (req, res, next) => {
  try {
    let token;
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      token = header.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({ success: false, message: 'Not authorized, no token' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Attach the fresh user (without the password) to the request.
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ success: false, message: 'User no longer exists' });
    }

    req.user = user;
    return next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Not authorized, token failed' });
  }
};

/**
 * Restrict access to one or more roles.
 * @param  {...string} roles - allowed roles, e.g. authorize('admin')
 */
const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: `Role '${req.user?.role}' is not allowed to access this resource`,
    });
  }
  return next();
};

module.exports = { protect, authorize };
