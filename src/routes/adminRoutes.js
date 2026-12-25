const express = require('express');
const rateLimit = require('express-rate-limit');
const { protect, requireAdmin } = require('../middleware/authMiddleware');
const {
  adminLogin,
  getAdminMe,
  changeAdminPassword,
  getDashboardStats,
  listAdminProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  listAdminCollections,
  createCollection,
  updateCollection,
  deleteCollection,
  listOffers,
  createOffer,
  updateOffer,
  deleteOffer,
  getSettings,
  updateSettings,
  listOrders,
  updateOrderStatus,
  resolveCancelRequest,
  resolveReturnRequest,
  getAdminAlerts,
  getPushPublicKey,
  subscribeAdminPush,
  unsubscribeAdminPush,
  sendTestAdminPush,
  listAdminCustomers,
  listSubscribers,
  deleteSubscriber,
  listAdminReviews,
  createAdminReview,
  updateAdminReview,
  deleteAdminReview,
  listAdminMedia,
  createAdminMedia,
  updateAdminMedia,
  deleteAdminMedia,
  uploadImage,
  uploadVideo,
} = require('../controllers/adminController');

const router = express.Router();

// Strict brute-force rate limiter for admin login
const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again in 15 minutes.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Public admin auth endpoint (rate-limited)
router.post('/auth/login', adminLoginLimiter, adminLogin);

// All routes below require a valid JWT AND role === 'admin'
router.use(protect, requireAdmin);

router.get('/auth/me', getAdminMe);
router.patch('/auth/password', changeAdminPassword);

router.get('/dashboard', getDashboardStats);
router.get('/alerts', getAdminAlerts);
router.get('/push/public-key', getPushPublicKey);
router.post('/push/subscribe', subscribeAdminPush);
router.delete('/push/unsubscribe', unsubscribeAdminPush);
router.post('/push/test', sendTestAdminPush);

router.get('/products', listAdminProducts);
router.post('/products', createProduct);
router.patch('/products/:id', updateProduct);
router.delete('/products/:id', deleteProduct);

router.get('/categories', listAdminCollections);
router.post('/categories', createCollection);
router.patch('/categories/:id', updateCollection);
router.delete('/categories/:id', deleteCollection);

router.get('/offers', listOffers);
router.post('/offers', createOffer);
router.patch('/offers/:id', updateOffer);
router.delete('/offers/:id', deleteOffer);

router.get('/settings', getSettings);
router.patch('/settings', updateSettings);

router.get('/orders', listOrders);
router.get('/customers', listAdminCustomers);
router.patch('/orders/:id/status', updateOrderStatus);
router.patch('/orders/:id/cancel-request', resolveCancelRequest);
router.patch('/orders/:id/return-request', resolveReturnRequest);

router.get('/subscribers', listSubscribers);
router.delete('/subscribers/:id', deleteSubscriber);

router.get('/reviews', listAdminReviews);
router.post('/reviews', createAdminReview);
router.patch('/reviews/:id', updateAdminReview);
router.delete('/reviews/:id', deleteAdminReview);

router.get('/media', listAdminMedia);
router.post('/media', createAdminMedia);
router.patch('/media/:id', updateAdminMedia);
router.delete('/media/:id', deleteAdminMedia);

router.post('/upload', uploadImage);
router.post('/upload-video', express.raw({ type: ['video/*'], limit: '40mb' }), uploadVideo);

module.exports = router;
