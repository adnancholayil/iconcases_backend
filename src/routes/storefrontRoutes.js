const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  getStorefrontConfig,
  validateOffer,
  lookupPincode,
  syncCustomerSession,
} = require('../controllers/storefrontController');
const { getSocialMedia } = require('../controllers/communityController');

const router = express.Router();

const sessionLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

router.get('/config', getStorefrontConfig);
router.get('/media', getSocialMedia);
router.get('/pincode/:pin', lookupPincode);
router.post('/offers/validate', validateOffer);
router.post('/customer-session', sessionLimiter, syncCustomerSession);

module.exports = router;
