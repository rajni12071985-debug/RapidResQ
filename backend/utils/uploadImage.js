/**
 * utils/uploadImage.js
 * ------------------------------------------------------------
 * Thin wrappers around the Cloudinary SDK for cases where we upload
 * outside of the multer flow (e.g. a base64 string from a mobile
 * client) or need to delete a previously uploaded asset.
 * ------------------------------------------------------------
 */
const cloudinary = require('../config/cloudinary');

/**
 * Upload a file path or base64/data-URI string to Cloudinary.
 * @param {string} file - local path, remote URL, or data URI
 * @param {string} folder - Cloudinary folder
 * @returns {Promise<{url: string, publicId: string}>}
 */
const uploadImage = async (file, folder = 'rapidresq') => {
  const result = await cloudinary.uploader.upload(file, {
    folder,
    resource_type: 'auto',
  });
  return { url: result.secure_url, publicId: result.public_id };
};

/**
 * Delete an asset from Cloudinary by its public_id.
 * @param {string} publicId
 * @returns {Promise<object>}
 */
const deleteImage = async (publicId) => {
  if (!publicId) return null;
  return cloudinary.uploader.destroy(publicId);
};

module.exports = { uploadImage, deleteImage };
