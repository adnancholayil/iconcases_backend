const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  getProducts,
  getProductBySlug,
  getSupportedDevices,
} = require('../controllers/productController');
const {
  getProductReviews,
  createProductReview,
  uploadReviewMedia,
} = require('../controllers/communityController');

const router = express.Router();

const reviewUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: {
    success: false,
    message: 'Too many review uploads. Please wait a moment and try again.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

router.get('/', getProducts);
router.get('/devices', getSupportedDevices);
router.post(
  '/:slug/reviews/media',
  reviewUploadLimiter,
  express.raw({ type: ['image/*', 'video/*'], limit: '25mb' }),
  uploadReviewMedia
);
router.get('/:slug/reviews', getProductReviews);
router.post('/:slug/reviews', createProductReview);
router.get('/:slug', getProductBySlug);

module.exports = router;
