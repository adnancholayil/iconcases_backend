const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  createOrder,
  confirmOrderPayment,
  phonepeCallback,
  getMyOrders,
  trackOrdersByPhone,
  trackOrder,
  getOrderByNumber,
} = require('../controllers/orderController');
const { protect, optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

const trackLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 40,
  message: { success: false, message: 'Too many tracking requests. Please try again shortly.' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post('/', optionalAuth, createOrder);
router.post('/phonepe/callback', phonepeCallback);
router.post('/:orderNumber/confirm-payment', optionalAuth, confirmOrderPayment);
router.get('/mine', protect, getMyOrders);
router.get('/track-by-phone', trackLimiter, optionalAuth, trackOrdersByPhone);
router.get('/track/:orderNumber', trackLimiter, optionalAuth, trackOrder);
router.get('/:orderNumber', optionalAuth, getOrderByNumber);

module.exports = router;
