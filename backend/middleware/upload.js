/**
 * middleware/upload.js
 * ------------------------------------------------------------
 * Multer middleware that streams uploaded files straight to
 * Cloudinary (no files linger on the server disk). Used for
 * provider KYC documents and emergency incident photos.
 *
 * Exports a configured `upload` multer instance. Use like:
 *   router.post('/docs', upload.array('documents', 5), handler)
 *   router.post('/photo', upload.single('image'), handler)
 * ------------------------------------------------------------
 */
const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('../config/cloudinary');

// Store everything under a "rapidresq" folder in Cloudinary.
const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'rapidresq',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
    resource_type: 'auto',
  },
});

// Reject anything that isn't an image or PDF, cap size at 5 MB.
const fileFilter = (req, file, cb) => {
  const allowed = /jpeg|jpg|png|webp|pdf/;
  if (allowed.test(file.mimetype)) cb(null, true);
  else cb(new Error('Only image and PDF files are allowed'), false);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});

module.exports = upload;
