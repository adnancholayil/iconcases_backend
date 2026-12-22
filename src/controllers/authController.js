const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Cart = require('../models/Cart');
const OtpChallenge = require('../models/OtpChallenge');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const generateToken = require('../utils/generateToken');
const { normalizeIdentifier, maskIdentifier } = require('../utils/identifier');

const OTP_TTL_SECONDS = 5 * 60; // 5 minutes
const OTP_RESEND_COOLDOWN_SECONDS = 30;
const OTP_MAX_ATTEMPTS = 5;
const MAX_PASSWORD_FAILS = 5;
const PASSWORD_LOCK_MS = 10 * 60 * 1000; // 10 minutes

const getOtpSecret = () => {
  const secret = process.env.OTP_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new ApiError(500, 'Authentication secret is not configured.');
  }
  return secret;
};

const hashOtp = (identifier, code) =>
  crypto
    .createHmac('sha256', getOtpSecret())
    .update(`${identifier}:${code}`)
    .digest('hex');

const safeCompareHex = (a, b) => {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

const formatUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email || null,
  phone: user.phone || null,
  emailVerified: Boolean(user.emailVerified),
  phoneVerified: Boolean(user.phoneVerified),
  hasPassword: Boolean(user.password || user._hasPassword),
  role: user.role,
  createdAt: user.createdAt,
});

const findUserByParsed = (parsed, includeSecrets = false) => {
  const query =
    parsed.channel === 'email'
      ? User.findOne({ email: parsed.value })
      : User.findOne({ phone: parsed.value });
  return includeSecrets
    ? query.select('+password +failedLoginAttempts +lockUntil')
    : query;
};

// Merge guest session cart into user cart on login/register
const mergeGuestCart = async (userId, sessionId) => {
  if (!sessionId) return;
  const guestCart = await Cart.findOne({ sessionId, user: null });
  if (!guestCart || guestCart.items.length === 0) return;

  let userCart = await Cart.findOne({ user: userId });
  if (!userCart) {
    guestCart.user = userId;
    guestCart.sessionId = undefined;
    await guestCart.save();
    return;
  }

  for (const item of guestCart.items) {
    const existing = userCart.items.find(
      (uItem) =>
        uItem.product.toString() === item.product.toString() &&
        (uItem.deviceModel || '') === (item.deviceModel || '') &&
        (uItem.colorName || '') === (item.colorName || '')
    );
    if (existing) {
      existing.quantity = Math.min(20, existing.quantity + item.quantity);
    } else {
      userCart.items.push(item);
    }
  }
  await userCart.save();
  await guestCart.deleteOne();
};

const issueSession = async (user, sessionId) => {
  user.lastLoginAt = new Date();
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  await user.save({ validateBeforeSave: false });
  await mergeGuestCart(user._id, sessionId);
  const token = generateToken(user._id);
  return { user: formatUser(user), token };
};

// @desc    Step 1 (Amazon/Flipkart style): identify email or mobile number
// @route   POST /api/auth/identify
// @access  Public
const identify = asyncHandler(async (req, res) => {
  const parsed = normalizeIdentifier(req.body?.identifier);
  if (!parsed) {
    throw new ApiError(
      400,
      'Please enter a valid 10-digit Indian mobile number or email address.'
    );
  }

  const user = await findUserByParsed(parsed, true);
  if (!user) {
    return res.json({
      success: true,
      data: {
        channel: parsed.channel,
        identifier: parsed.value,
        display: parsed.display,
        exists: false,
        hasPassword: false,
        allowOtp: true,
        nameHint: '',
      },
    });
  }

  const isAdmin = user.role === 'admin';
  const firstName = (user.name || '').trim().split(/\s+/)[0] || '';

  return res.json({
    success: true,
    data: {
      channel: parsed.channel,
      identifier: parsed.value,
      display: parsed.display,
      exists: true,
      hasPassword: Boolean(user.password),
      allowOtp: !isAdmin, // Admin accounts always require password login
      nameHint: isAdmin ? '' : firstName,
    },
  });
});

// @desc    Step 2a: Send secure 6-digit OTP to email or mobile
// @route   POST /api/auth/otp/request
// @access  Public
const requestOtp = asyncHandler(async (req, res) => {
  const parsed = normalizeIdentifier(req.body?.identifier);
  if (!parsed) {
    throw new ApiError(
      400,
      'Please enter a valid 10-digit Indian mobile number or email address.'
    );
  }

  const existing = await findUserByParsed(parsed, true);
  if (existing && existing.role === 'admin') {
    throw new ApiError(403, 'Please sign in with your password for this account.');
  }

  // Enforce per-identifier resend cooldown
  const active = await OtpChallenge.findOne({
    identifier: parsed.value,
    consumedAt: null,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  if (active && active.resendAvailableAt > new Date()) {
    const waitSeconds = Math.ceil((active.resendAvailableAt.getTime() - Date.now()) / 1000);
    throw new ApiError(429, `Please wait ${waitSeconds}s before requesting a new code.`);
  }

  // Invalidate previous unconsumed challenges for this identifier
  await OtpChallenge.updateMany(
    { identifier: parsed.value, consumedAt: null },
    { $set: { consumedAt: new Date() } }
  );

  // Cryptographically secure 6-digit code
  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashOtp(parsed.value, code);
  const now = Date.now();

  await OtpChallenge.create({
    identifier: parsed.value,
    channel: parsed.channel,
    codeHash,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    resendAvailableAt: new Date(now + OTP_RESEND_COOLDOWN_SECONDS * 1000),
    expiresAt: new Date(now + OTP_TTL_SECONDS * 1000),
    ip: req.ip || '',
  });

  const isProd = process.env.NODE_ENV === 'production';
  const echoDevOtp = !isProd && process.env.OTP_ECHO_DEV === 'true';
  if (!isProd) {
    console.log(`[Icon OTP · ${parsed.channel}] ${parsed.display} -> ${code}`);
  }

  return res.json({
    success: true,
    message: `A 6-digit verification code was sent to ${maskIdentifier(parsed)}.`,
    data: {
      channel: parsed.channel,
      identifier: parsed.value,
      display: parsed.display,
      masked: maskIdentifier(parsed),
      exists: Boolean(existing),
      hasPassword: Boolean(existing?.password),
      expiresInSeconds: OTP_TTL_SECONDS,
      resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      ...(echoDevOtp ? { devOtp: code } : {}),
    },
  });
});

// @desc    Step 2b: Verify 6-digit OTP and sign in (or return registrationToken for new user)
// @route   POST /api/auth/otp/verify
// @access  Public
const verifyOtp = asyncHandler(async (req, res) => {
  const parsed = normalizeIdentifier(req.body?.identifier);
  const code = String(req.body?.code || '').replace(/\D/g, '');

  if (!parsed) {
    throw new ApiError(400, 'Invalid email address or mobile number.');
  }
  if (code.length !== 6) {
    throw new ApiError(400, 'Please enter the 6-digit verification code.');
  }

  const challenge = await OtpChallenge.findOne({
    identifier: parsed.value,
    consumedAt: null,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  if (!challenge) {
    throw new ApiError(400, 'Verification code expired. Please request a new code.');
  }

  if (challenge.attempts >= challenge.maxAttempts) {
    challenge.consumedAt = new Date();
    await challenge.save();
    throw new ApiError(429, 'Too many incorrect attempts. Please request a new code.');
  }

  const expectedHash = hashOtp(parsed.value, code);
  if (!safeCompareHex(challenge.codeHash, expectedHash)) {
    challenge.attempts += 1;
    const remaining = Math.max(0, challenge.maxAttempts - challenge.attempts);
    if (remaining === 0) {
      challenge.consumedAt = new Date();
    }
    await challenge.save();
    throw new ApiError(
      401,
      remaining > 0
        ? `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
        : 'Too many incorrect attempts. Please request a new code.'
    );
  }

  // Mark challenge as consumed (single-use)
  challenge.consumedAt = new Date();
  await challenge.save();

  const existing = await findUserByParsed(parsed, true);

  if (existing) {
    if (existing.role === 'admin') {
      throw new ApiError(403, 'Please sign in with your password for this account.');
    }
    if (parsed.channel === 'email') existing.emailVerified = true;
    if (parsed.channel === 'phone') existing.phoneVerified = true;
    const session = await issueSession(existing, req.headers['x-session-id']);
    return res.json({
      success: true,
      data: {
        ...session,
        isNewUser: false,
      },
    });
  }

  // New user — issue short-lived signed registration token to finish profile cleanly
  const registrationToken = jwt.sign(
    {
      purpose: 'complete_signup',
      identifier: parsed.value,
      channel: parsed.channel,
    },
    process.env.JWT_SECRET,
    { expiresIn: '10m' }
  );

  return res.json({
    success: true,
    data: {
      isNewUser: true,
      registrationToken,
      channel: parsed.channel,
      identifier: parsed.value,
      display: parsed.display,
    },
  });
});

// @desc    Step 3: Complete account creation after OTP verification
// @route   POST /api/auth/otp/complete
// @access  Public
const completeOtpSignup = asyncHandler(async (req, res) => {
  const { registrationToken, name, password } = req.body || {};

  if (!registrationToken) {
    throw new ApiError(400, 'Verification session missing. Please verify again.');
  }

  let payload;
  try {
    payload = jwt.verify(registrationToken, process.env.JWT_SECRET);
  } catch {
    throw new ApiError(401, 'Verification session expired. Please request a new code.');
  }

  if (payload.purpose !== 'complete_signup' || !payload.identifier || !payload.channel) {
    throw new ApiError(401, 'Invalid verification session.');
  }

  const trimmedName = String(name || '').trim();
  if (trimmedName.length < 2) {
    throw new ApiError(400, 'Please enter your full name.');
  }
  if (password && String(password).length < 6) {
    throw new ApiError(400, 'Password must be at least 6 characters.');
  }

  const parsed = normalizeIdentifier(payload.identifier);
  if (!parsed) {
    throw new ApiError(400, 'Invalid verified identifier.');
  }

  const existing = await findUserByParsed(parsed, true);
  if (existing) {
    const session = await issueSession(existing, req.headers['x-session-id']);
    return res.json({ success: true, data: { ...session, isNewUser: false } });
  }

  const doc = {
    name: trimmedName,
    role: 'user',
    ...(parsed.channel === 'email'
      ? { email: parsed.value, emailVerified: true }
      : { phone: parsed.value, phoneVerified: true }),
    ...(password ? { password: String(password) } : {}),
  };

  const user = await User.create(doc);
  const session = await issueSession(user, req.headers['x-session-id']);

  return res.status(201).json({
    success: true,
    data: {
      ...session,
      isNewUser: true,
    },
  });
});

// @desc    Register a new user (classic password flow kept for compatibility)
// @route   POST /api/auth/register
// @access  Public
const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    throw new ApiError(400, 'Please fill in name, email, and password.');
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const user = await User.create({ name, email, password });
  const session = await issueSession(user, req.headers['x-session-id']);

  res.status(201).json({
    success: true,
    data: session,
  });
});

// @desc    Authenticate user via email or mobile + password (with brute-force lockout)
// @route   POST /api/auth/login
// @access  Public
const login = asyncHandler(async (req, res) => {
  const rawIdentifier = req.body?.identifier || req.body?.email;
  const { password } = req.body || {};

  if (!rawIdentifier || !password) {
    throw new ApiError(400, 'Please enter your email/mobile number and password.');
  }

  const parsed = normalizeIdentifier(rawIdentifier);
  if (!parsed) {
    throw new ApiError(401, 'Invalid email/mobile number or password.');
  }

  const user = await findUserByParsed(parsed, true);
  if (!user) {
    throw new ApiError(401, 'Invalid email/mobile number or password.');
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    const mins = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    throw new ApiError(
      423,
      `Account temporarily locked for security. Please try again in ${mins} min or use OTP.`
    );
  }

  if (!user.password) {
    throw new ApiError(
      401,
      'This account uses OTP sign-in. Please request a one-time code to continue.'
    );
  }

  const isMatch = await user.matchPassword(password);
  if (!isMatch) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= MAX_PASSWORD_FAILS) {
      user.lockUntil = new Date(Date.now() + PASSWORD_LOCK_MS);
    }
    await user.save({ validateBeforeSave: false });
    throw new ApiError(401, 'Invalid email/mobile number or password.');
  }

  const session = await issueSession(user, req.headers['x-session-id']);

  res.json({
    success: true,
    data: session,
  });
});

// @desc    Get current authenticated user
// @route   GET /api/auth/me
// @access  Private
const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!user) {
    throw new ApiError(404, 'User not found.');
  }
  res.json({
    success: true,
    data: formatUser(user),
  });
});

module.exports = {
  identify,
  requestOtp,
  verifyOtp,
  completeOtpSignup,
  register,
  login,
  getMe,
};
