const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  createOrder,
  verifyOrderPayment,
  confirmOrderPayment,
  phonepeCallback,
  getMyOrders,
  trackOrdersByPhone,
  trackOrder,
  submitCancelRequest,
  submitReturnRequest,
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

const orderLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  message: { success: false, message: 'Too many order requests. Please wait a moment.' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post('/', orderLimiter, optionalAuth, createOrder);
router.post('/phonepe/callback', phonepeCallback);
router.post('/:orderNumber/verify-payment', trackLimiter, optionalAuth, verifyOrderPayment);
router.post('/:orderNumber/confirm-payment', optionalAuth, confirmOrderPayment);
router.post('/:orderNumber/cancel-request', trackLimiter, optionalAuth, submitCancelRequest);
router.post('/:orderNumber/return-request', trackLimiter, optionalAuth, submitReturnRequest);
router.get('/mine', protect, getMyOrders);
router.get('/track-by-phone', trackLimiter, optionalAuth, trackOrdersByPhone);
router.get('/track/:orderNumber', trackLimiter, optionalAuth, trackOrder);
router.get('/:orderNumber', trackLimiter, optionalAuth, getOrderByNumber);

module.exports = router;
