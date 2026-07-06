/**
 * middleware/validate.js
 * ------------------------------------------------------------
 * Runs after express-validator rule chains. Collects any validation
 * errors and returns a 422 with a clean list, so controllers only
 * ever see valid input.
 * ------------------------------------------------------------
 */
const { validationResult } = require('express-validator');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();

  return res.status(422).json({
    success: false,
    message: 'Validation failed',
    errors: errors.array().map((e) => ({ field: e.path, message: e.msg })),
  });
};

module.exports = validate;
