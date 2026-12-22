const express = require('express');
const {
  getStorefrontConfig,
  validateOffer,
  lookupPincode,
} = require('../controllers/storefrontController');
const { getSocialMedia } = require('../controllers/communityController');

const router = express.Router();

router.get('/config', getStorefrontConfig);
router.get('/media', getSocialMedia);
router.get('/pincode/:pin', lookupPincode);
router.post('/offers/validate', validateOffer);

module.exports = router;
