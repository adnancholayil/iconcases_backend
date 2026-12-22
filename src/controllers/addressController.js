const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { normalizeIdentifier } = require('../utils/identifier');

const sortAddresses = (list = []) =>
  [...list].sort((a, b) => {
    if (Boolean(b.isDefault) !== Boolean(a.isDefault)) return b.isDefault ? 1 : -1;
    return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
  });

const validateAndNormalizeAddress = (raw = {}) => {
  const fullName = String(raw.fullName || '').trim();
  const address = String(raw.address || '').trim();
  const landmark = String(raw.landmark || '').trim();
  const city = String(raw.city || '').trim();
  const state = String(raw.state || '').trim();
  const email = String(raw.email || '').trim().toLowerCase();
  const postalCode = String(raw.postalCode || '').replace(/\D/g, '');
  const addressType = raw.addressType === 'Work' ? 'Work' : 'Home';
  const country = String(raw.country || 'India').trim() || 'India';

  if (!fullName || !raw.phone || !address || !city || !state || postalCode.length !== 6) {
    throw new ApiError(
      400,
      'Please provide name, 10-digit mobile number, street address, city, state, and 6-digit pincode.'
    );
  }

  const parsedPhone = normalizeIdentifier(String(raw.phone));
  if (!parsedPhone || parsedPhone.channel !== 'phone') {
    throw new ApiError(400, 'Please enter a valid 10-digit Indian mobile number.');
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new ApiError(400, 'Please enter a valid email address or leave it blank.');
  }

  return {
    fullName,
    phone: parsedPhone.display,
    email,
    address,
    landmark,
    city,
    state,
    postalCode,
    addressType,
    country,
  };
};

// Automatically save a shipping address on order placement (deduplicated)
const saveOrderAddressToUser = async (userId, shippingAddress, makeDefault = false) => {
  if (!userId || !shippingAddress) return;
  const user = await User.findById(userId);
  if (!user) return;

  const normPin = String(shippingAddress.postalCode || '').replace(/\D/g, '');
  const normAddr = String(shippingAddress.address || '').trim().toLowerCase();
  const normPhone = String(shippingAddress.phone || '').replace(/\D/g, '').slice(-10);

  const existing = user.addresses.find(
    (a) =>
      String(a.postalCode || '') === normPin &&
      String(a.address || '').trim().toLowerCase() === normAddr &&
      String(a.phone || '').replace(/\D/g, '').slice(-10) === normPhone
  );

  if (existing) {
    if (makeDefault && !existing.isDefault) {
      user.addresses.forEach((a) => {
        a.isDefault = a._id.toString() === existing._id.toString();
      });
      await user.save({ validateBeforeSave: false });
    }
    return;
  }

  const shouldBeDefault = user.addresses.length === 0 || Boolean(makeDefault);
  if (shouldBeDefault) {
    user.addresses.forEach((a) => {
      a.isDefault = false;
    });
  }

  user.addresses.push({
    fullName: shippingAddress.fullName,
    phone: shippingAddress.phone,
    email: shippingAddress.email || '',
    address: shippingAddress.address,
    landmark: shippingAddress.landmark || '',
    city: shippingAddress.city,
    state: shippingAddress.state,
    postalCode: normPin,
    addressType: shippingAddress.addressType === 'Work' ? 'Work' : 'Home',
    country: shippingAddress.country || 'India',
    isDefault: shouldBeDefault,
  });

  await user.save({ validateBeforeSave: false });
};

// @desc    List current user's saved addresses
// @route   GET /api/auth/addresses
// @access  Private
const listAddresses = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('addresses').lean();
  res.json({
    success: true,
    data: sortAddresses(user?.addresses || []),
  });
});

// @desc    Add a new saved address
// @route   POST /api/auth/addresses
// @access  Private
const addAddress = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, 'User not found.');

  const cleaned = validateAndNormalizeAddress(req.body);
  const shouldBeDefault = user.addresses.length === 0 || Boolean(req.body?.isDefault);

  if (shouldBeDefault) {
    user.addresses.forEach((a) => {
      a.isDefault = false;
    });
  }

  user.addresses.push({ ...cleaned, isDefault: shouldBeDefault });
  await user.save({ validateBeforeSave: false });

  res.status(201).json({
    success: true,
    data: sortAddresses(user.addresses),
  });
});

// @desc    Update a saved address
// @route   PATCH /api/auth/addresses/:id
// @access  Private
const updateAddress = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, 'User not found.');

  const addr = user.addresses.id(req.params.id);
  if (!addr) throw new ApiError(404, 'Address not found.');

  const cleaned = validateAndNormalizeAddress({
    ...addr.toObject(),
    ...req.body,
  });

  Object.assign(addr, cleaned);

  if (req.body?.isDefault === true) {
    user.addresses.forEach((a) => {
      a.isDefault = a._id.toString() === addr._id.toString();
    });
  }

  await user.save({ validateBeforeSave: false });
  res.json({
    success: true,
    data: sortAddresses(user.addresses),
  });
});

// @desc    Set one address as the default
// @route   PATCH /api/auth/addresses/:id/default
// @access  Private
const setDefaultAddress = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, 'User not found.');

  const target = user.addresses.id(req.params.id);
  if (!target) throw new ApiError(404, 'Address not found.');

  user.addresses.forEach((a) => {
    a.isDefault = a._id.toString() === target._id.toString();
  });

  await user.save({ validateBeforeSave: false });
  res.json({
    success: true,
    data: sortAddresses(user.addresses),
  });
});

// @desc    Delete a saved address
// @route   DELETE /api/auth/addresses/:id
// @access  Private
const deleteAddress = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, 'User not found.');

  const target = user.addresses.id(req.params.id);
  if (!target) throw new ApiError(404, 'Address not found.');

  const wasDefault = Boolean(target.isDefault);
  target.deleteOne();

  if (wasDefault && user.addresses.length > 0) {
    user.addresses[0].isDefault = true;
  }

  await user.save({ validateBeforeSave: false });
  res.json({
    success: true,
    data: sortAddresses(user.addresses),
  });
});

module.exports = {
  listAddresses,
  addAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
  saveOrderAddressToUser,
};
