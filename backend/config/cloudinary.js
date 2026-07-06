/**
 * config/cloudinary.js
 * ------------------------------------------------------------
 * Configures the Cloudinary SDK from environment variables and
 * exports the configured instance. Used by middleware/upload.js
 * (multer storage) and utils/uploadImage.js (direct uploads).
 * ------------------------------------------------------------
 */
const { v2: cloudinary } = require('cloudinary');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

module.exports = cloudinary;
