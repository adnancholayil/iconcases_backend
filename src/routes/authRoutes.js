const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  identify,
  requestOtp,
  verifyOtp,
  completeOtpSignup,
  register,
  login,
  getMe,
} = require('../controllers/authController');
const {
  listAddresses,
  addAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
} = require('../controllers/addressController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

const makeLimiter = (windowMs, max, message) =>
  rateLimit({
    windowMs,
    max,
    message: { success: false, message },
    standardHeaders: true,
    legacyHeaders: false,
  });

const identifyLimiter = makeLimiter(
  10 * 60 * 1000,
  40,
  'Too many requests. Please wait a few minutes and try again.'
);

const otpRequestLimiter = makeLimiter(
  10 * 60 * 1000,
  12,
  'Too many verification codes requested. Please try again in 10 minutes.'
);

const otpVerifyLimiter = makeLimiter(
  15 * 60 * 1000,
  25,
  'Too many verification attempts. Please wait 15 minutes and try again.'
);

const loginLimiter = makeLimiter(
  15 * 60 * 1000,
  15,
  'Too many sign-in attempts. Please wait 15 minutes or sign in with OTP.'
);

// Unified Amazon/Flipkart-style auth routes
router.post('/identify', identifyLimiter, identify);
router.post('/otp/request', otpRequestLimiter, requestOtp);
router.post('/otp/verify', otpVerifyLimiter, verifyOtp);
router.post('/otp/complete', otpVerifyLimiter, completeOtpSignup);

// Classic password auth routes (kept for backwards compatibility)
router.post('/register', otpRequestLimiter, register);
router.post('/login', loginLimiter, login);
router.get('/me', protect, getMe);

// Saved delivery addresses (Amazon-style address book)
router.get('/addresses', protect, listAddresses);
router.post('/addresses', protect, addAddress);
router.patch('/addresses/:id', protect, updateAddress);
router.patch('/addresses/:id/default', protect, setDefaultAddress);
router.delete('/addresses/:id', protect, deleteAddress);

module.exports = router;
