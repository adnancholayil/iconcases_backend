const Newsletter = require('../models/Newsletter');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Subscribe email to newsletter
// @route   POST /api/newsletter
// @access  Public
const subscribe = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    throw new ApiError(400, 'Please enter a valid email address.');
  }

  const normalized = email.trim().toLowerCase();
  const existing = await Newsletter.findOne({ email: normalized });
  if (existing) {
    return res.json({
      success: true,
      message: 'You are already subscribed to Icon drops.',
      alreadySubscribed: true,
    });
  }

  await Newsletter.create({ email: normalized });
  res.status(201).json({
    success: true,
    message: 'Welcome to Icon. You are subscribed to new releases and studio updates.',
  });
});

module.exports = { subscribe };
