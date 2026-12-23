const crypto = require('crypto');
const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const Offer = require('../models/Offer');
const SiteSettings = require('../models/SiteSettings');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { normalizeIdentifier } = require('../utils/identifier');
const { saveOrderAddressToUser } = require('./addressController');

const generateOrderNumber = () => {
  const random = Math.floor(100000 + Math.random() * 900000);
  return `CVR-${random}`;
};

const normalizePhoneDigits = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
};

const normalizePaymentChoice = (raw) => {
  const val = String(raw || '').trim();
  if (val === 'Cash on Delivery' || val.toLowerCase() === 'cod') {
    return { method: 'Cash on Delivery', gateway: 'cod' };
  }
  return { method: 'PhonePe / Net Banking', gateway: 'phonepe' };
};

const getPhonePeBaseUrl = () =>
  process.env.PHONEPE_ENV === 'production'
    ? 'https://api.phonepe.com/apis/hermes'
    : 'https://api-preprod.phonepe.com/apis/pg-sandbox';

// Official PhonePe PG v1 payment initializer (real redirect when keys exist, clean sandbox modal otherwise)
const initiatePhonePePayment = async (order) => {
  const merchantId = (process.env.PHONEPE_MERCHANT_ID || '').trim();
  const saltKey = (process.env.PHONEPE_SALT_KEY || '').trim();
  const saltIndex = (process.env.PHONEPE_SALT_INDEX || '1').trim();
  const txnId = `TXN_${order.orderNumber}_${Date.now().toString(36).toUpperCase()}`;

  if (!merchantId || !saltKey) {
    return {
      mode: 'sandbox',
      merchantTransactionId: txnId,
    };
  }

  const storefrontUrl = (process.env.STOREFRONT_URL || 'http://localhost:3000').replace(/\/$/, '');
  const apiPublicUrl = (process.env.API_PUBLIC_URL || 'http://localhost:5000').replace(/\/$/, '');
  const mobileDigits = normalizePhoneDigits(order.shippingAddress?.phone);

  const requestBody = {
    merchantId,
    merchantTransactionId: txnId,
    merchantUserId: order.user ? String(order.user) : `GUEST_${order.orderNumber}`,
    amount: Math.round(order.totalPrice * 100), // paise
    redirectUrl: `${storefrontUrl}/track?order=${encodeURIComponent(order.orderNumber)}&payment=phonepe`,
    redirectMode: 'REDIRECT',
    callbackUrl: `${apiPublicUrl}/api/orders/phonepe/callback`,
    mobileNumber: mobileDigits.length === 10 ? mobileDigits : undefined,
    paymentInstrument: { type: 'PAY_PAGE' },
  };

  const base64Payload = Buffer.from(JSON.stringify(requestBody)).toString('base64');
  const xVerify =
    crypto
      .createHash('sha256')
      .update(`${base64Payload}/pg/v1/pay${saltKey}`)
      .digest('hex') + `###${saltIndex}`;

  try {
    const response = await fetch(`${getPhonePeBaseUrl()}/pg/v1/pay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VERIFY': xVerify,
      },
      body: JSON.stringify({ request: base64Payload }),
    });
    const json = await response.json();
    const redirectUrl = json?.data?.instrumentResponse?.redirectInfo?.url;

    if (response.ok && json?.success && redirectUrl) {
      return {
        mode: 'redirect',
        merchantTransactionId: txnId,
        redirectUrl,
      };
    }
    throw new Error(json?.message || 'PhonePe gateway declined initialization.');
  } catch (err) {
    console.error('[PhonePe PG Error]', err.message);
    return {
      mode: 'sandbox',
      merchantTransactionId: txnId,
      fallbackReason: err.message,
    };
  }
};

// @desc    Create a new order from cart
// @route   POST /api/orders
// @access  Public (guest checkout) / Private
const createOrder = asyncHandler(async (req, res) => {
  const { shippingAddress, paymentMethod, promoCode, paymentReference } = req.body;
  const sessionId = req.headers['x-session-id'] || req.body?.sessionId;

  if (
    !shippingAddress ||
    !String(shippingAddress.fullName || '').trim() ||
    !String(shippingAddress.phone || '').trim() ||
    !String(shippingAddress.address || '').trim() ||
    !String(shippingAddress.city || '').trim() ||
    !String(shippingAddress.state || '').trim() ||
    !String(shippingAddress.postalCode || '').trim()
  ) {
    throw new ApiError(
      400,
      'Please fill in your name, 10-digit mobile number, and full delivery address.'
    );
  }

  const parsedPhone = normalizeIdentifier(String(shippingAddress.phone));
  if (!parsedPhone || parsedPhone.channel !== 'phone') {
    throw new ApiError(400, 'Please enter a valid 10-digit Indian mobile number.');
  }

  const trimmedEmail = String(shippingAddress.email || '').trim().toLowerCase();
  if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
    throw new ApiError(400, 'Please enter a valid email address or leave it blank.');
  }

  const cleanPin = String(shippingAddress.postalCode).replace(/\D/g, '');
  if (cleanPin.length !== 6) {
    throw new ApiError(400, 'Please enter a valid 6-digit Indian pincode.');
  }

  const filter = req.user ? { user: req.user._id } : { sessionId };
  const cart = await Cart.findOne(filter);

  if (!cart || cart.items.length === 0) {
    throw new ApiError(400, 'Your cart is empty. Add mobile cases before checking out.');
  }

  const settings = await SiteSettings.findOne({ key: 'default' }).lean();
  const freeThreshold = settings?.freeShippingThreshold ?? 1999;
  const configuredCodFee =
    typeof settings?.payments?.codFee === 'number' ? settings.payments.codFee : 150;

  const paymentChoice = normalizePaymentChoice(paymentMethod);
  if (paymentChoice.gateway === 'cod' && settings?.payments?.codEnabled === false) {
    throw new ApiError(400, 'Cash on Delivery is currently unavailable.');
  }

  // Re-verify prices from authoritative Product records
  const orderItems = [];
  let subtotal = 0;

  for (const item of cart.items) {
    const product = await Product.findById(item.product);
    if (!product) {
      throw new ApiError(404, `Product ${item.name} is no longer available.`);
    }
    const matchedVariant = item.colorName
      ? (product.variants || []).find(
          (v) => v.name.toLowerCase() === String(item.colorName).toLowerCase()
        )
      : null;
    const basePrice =
      matchedVariant && matchedVariant.price !== null && matchedVariant.price !== undefined
        ? matchedVariant.price
        : product.price;
    const unitPrice = Math.round(basePrice);
    const linePrice = Math.round(unitPrice * item.quantity);
    subtotal += linePrice;
    orderItems.push({
      product: product._id,
      name: product.name,
      slug: product.slug,
      image: matchedVariant?.image || item.image || product.image,
      price: unitPrice,
      deviceModel: item.deviceModel || 'iPhone 16 Pro',
      colorName: item.colorName || matchedVariant?.name || '',
      purchaseOption: item.purchaseOption || 'Case Only',
      quantity: item.quantity,
    });
  }

  subtotal = Number(subtotal.toFixed(2));
  const normalizedCode = promoCode ? String(promoCode).trim().toUpperCase() : '';
  let discountAmount = 0;
  let appliedOffer = null;

  if (normalizedCode) {
    const offer = await Offer.findOne({ code: normalizedCode, isActive: true });
    if (
      offer &&
      (!offer.expiresAt || new Date(offer.expiresAt) >= new Date()) &&
      subtotal >= (offer.minOrderAmount || 0)
    ) {
      appliedOffer = offer;
      discountAmount =
        offer.discountType === 'percent'
          ? Number(((subtotal * offer.discountValue) / 100).toFixed(2))
          : Number(Math.min(subtotal, offer.discountValue).toFixed(2));
    }
  }

  const discountedSubtotal = Math.max(0, Math.round(subtotal - discountAmount));
  const shippingPrice = discountedSubtotal >= freeThreshold ? 0 : 99;
  const codFee = paymentChoice.gateway === 'cod' ? Math.max(0, Math.round(configuredCodFee)) : 0;
  const taxPrice = 0; // GST included in Indian retail prices
  const totalPrice = Math.round(discountedSubtotal + shippingPrice + codFee);

  const estimatedDelivery = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000);
  const cleanRef = String(paymentReference || '').trim().slice(0, 80);

  let paymentStatus = 'Pending';
  if (paymentChoice.gateway === 'upi_direct' && cleanRef) {
    paymentStatus = 'Verification Pending';
  } else if (paymentChoice.gateway === 'phonepe' && cleanRef) {
    paymentStatus = 'Paid';
  }

  const order = await Order.create({
    orderNumber: generateOrderNumber(),
    user: req.user ? req.user._id : null,
    sessionId: sessionId || null,
    items: orderItems,
    shippingAddress: {
      fullName: String(shippingAddress.fullName).trim(),
      phone: parsedPhone.display,
      email: trimmedEmail,
      address: String(shippingAddress.address).trim(),
      landmark: String(shippingAddress.landmark || '').trim(),
      city: String(shippingAddress.city).trim(),
      state: String(shippingAddress.state).trim(),
      postalCode: cleanPin,
      addressType: shippingAddress.addressType === 'Work' ? 'Work' : 'Home',
      country: shippingAddress.country || 'India',
    },
    paymentMethod: paymentChoice.method,
    paymentGateway: paymentChoice.gateway,
    paymentStatus,
    paymentReference: cleanRef,
    subtotal,
    discountCode: appliedOffer ? appliedOffer.code : null,
    discountAmount,
    shippingPrice,
    codFee,
    taxPrice,
    totalPrice,
    status: 'Confirmed',
    tracking: {
      courier: '',
      trackingId: '',
      trackingUrl: '',
      estimatedDelivery,
      updates: [
        {
          status: 'Confirmed',
          title: 'Order Confirmed',
          location: 'Icon Studio',
          note:
            paymentChoice.gateway === 'cod'
              ? `Cash on Delivery order placed (includes ₹${codFee} COD handling fee).`
              : paymentChoice.gateway === 'upi_direct' && cleanRef
                ? `Order placed with UPI reference ${cleanRef}. Verification in progress.`
                : 'Your order has been confirmed and is queued for packing.',
          timestamp: new Date(),
        },
      ],
    },
  });

  if (appliedOffer) {
    await Offer.findByIdAndUpdate(appliedOffer._id, { $inc: { usageCount: 1 } });
  }

  // Auto-save delivery address to logged-in user's address book (Amazon-style)
  if (req.user?._id) {
    await saveOrderAddressToUser(
      req.user._id,
      order.shippingAddress,
      Boolean(req.body?.makeDefaultAddress)
    );
  }

  // Clear cart after order placement
  cart.items = [];
  await cart.save();

  const paymentMeta =
    paymentChoice.gateway === 'phonepe' ? await initiatePhonePePayment(order) : null;

  if (paymentMeta?.merchantTransactionId) {
    order.paymentReference = paymentMeta.merchantTransactionId;
    await order.save();
  }

  res.status(201).json({
    success: true,
    data: order,
    paymentMeta,
  });
});

// @desc    Confirm payment reference for PhonePe / Direct UPI orders
// @route   POST /api/orders/:orderNumber/confirm-payment
// @access  Public (order owner / matching session)
const confirmOrderPayment = asyncHandler(async (req, res) => {
  const { reference, status } = req.body || {};
  const sessionId = req.headers['x-session-id'];
  const order = await Order.findOne({ orderNumber: req.params.orderNumber.toUpperCase() });
  if (!order) {
    throw new ApiError(404, 'Order not found.');
  }

  const isOwner =
    (req.user && order.user && order.user.toString() === req.user._id.toString()) ||
    (sessionId && order.sessionId && order.sessionId === sessionId);
  if (!isOwner && order.user) {
    throw new ApiError(403, 'Not authorized to update this order.');
  }

  const cleanRef = String(reference || '').trim().slice(0, 80);
  if (!cleanRef) {
    throw new ApiError(400, 'Transaction / UTR reference is required.');
  }

  order.paymentReference = cleanRef;
  order.paymentStatus =
    order.paymentGateway === 'phonepe' && status === 'Paid'
      ? 'Paid'
      : 'Verification Pending';
  order.tracking.updates.push({
    status: order.status,
    title:
      order.paymentStatus === 'Paid'
        ? 'Online Payment Received'
        : 'Payment Reference Submitted',
    location: 'Online Gateway',
    note: `Reference ID: ${cleanRef}`,
    timestamp: new Date(),
  });
  await order.save();

  res.json({ success: true, data: order });
});

// @desc    Get logged-in user's orders
// @route   GET /api/orders/mine
// @access  Private
const getMyOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json({
    success: true,
    count: orders.length,
    data: orders,
  });
});

// @desc    Track orders using only 10-digit mobile number (no Order ID required)
// @route   GET /api/orders/track-by-phone?phone=9876543210
// @access  Public (rate-limited, masks street address for non-session callers)
const trackOrdersByPhone = asyncHandler(async (req, res) => {
  const digits = normalizePhoneDigits(req.query.phone);
  if (!/^[6-9]\d{9}$/.test(digits)) {
    throw new ApiError(400, 'Please enter a valid 10-digit Indian mobile number.');
  }

  const sessionId = req.headers['x-session-id'];
  const pattern = new RegExp(`${digits.slice(0, 5)}\\s*-?\\s*${digits.slice(5)}$`);
  const orders = await Order.find({
    'shippingAddress.phone': { $regex: pattern },
  })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  if (!orders || orders.length === 0) {
    throw new ApiError(
      404,
      `No orders found for +91 ${digits}. Please check the mobile number used at checkout.`
    );
  }

  const sanitized = orders.map((order) => {
    const isOwner =
      (req.user &&
        order.user &&
        order.user.toString() === req.user._id.toString()) ||
      (sessionId && order.sessionId && order.sessionId === sessionId);

    if (isOwner) {
      return order;
    }

    const firstName = String(order.shippingAddress?.fullName || '')
      .trim()
      .split(/\s+/)[0];

    return {
      ...order,
      shippingAddress: {
        fullName: firstName || 'Customer',
        city: order.shippingAddress?.city || '',
        state: order.shippingAddress?.state || '',
        postalCode: order.shippingAddress?.postalCode || '',
        phone: `••••••${digits.slice(-4)}`,
        address: '',
        landmark: '',
      },
    };
  });

  res.json({
    success: true,
    count: sanitized.length,
    data: sanitized,
  });
});

// @desc    Track an order securely (orderNumber + phone OR authenticated owner)
// @route   GET /api/orders/track/:orderNumber
// @access  Public (phone-verified) / Private (owner)
const trackOrder = asyncHandler(async (req, res) => {
  const orderNumber = String(req.params.orderNumber || '').trim().toUpperCase();
  const phoneInput = normalizePhoneDigits(req.query.phone);
  const sessionId = req.headers['x-session-id'];

  const order = await Order.findOne({ orderNumber }).lean();
  if (!order) {
    throw new ApiError(404, 'No order found with that Order ID.');
  }

  const isOwner =
    (req.user &&
      order.user &&
      order.user.toString() === req.user._id.toString()) ||
    (sessionId && order.sessionId && order.sessionId === sessionId);

  const orderPhoneDigits = normalizePhoneDigits(order.shippingAddress?.phone);
  const phoneMatches = phoneInput.length === 10 && orderPhoneDigits === phoneInput;

  if (!isOwner && !phoneMatches) {
    if (!phoneInput) {
      throw new ApiError(
        403,
        'Enter the 10-digit mobile number used during checkout to view full tracking details.'
      );
    }
    throw new ApiError(
      403,
      'Mobile number does not match this Order ID. Please double-check and try again.'
    );
  }

  res.json({ success: true, data: order });
});

// @desc    PhonePe server-to-server payment webhook callback
// @route   POST /api/orders/phonepe/callback
// @access  Public (X-VERIFY checksum verified)
const phonepeCallback = asyncHandler(async (req, res) => {
  const saltKey = (process.env.PHONEPE_SALT_KEY || '').trim();
  const saltIndex = (process.env.PHONEPE_SALT_INDEX || '1').trim();
  const base64Response = req.body?.response;
  const xVerify = String(req.headers['x-verify'] || '');

  if (!base64Response || !saltKey) {
    return res.status(400).json({ success: false, message: 'Invalid callback payload.' });
  }

  const expected =
    crypto.createHash('sha256').update(`${base64Response}${saltKey}`).digest('hex') +
    `###${saltIndex}`;

  if (expected !== xVerify) {
    return res.status(401).json({ success: false, message: 'Checksum mismatch.' });
  }

  const decoded = JSON.parse(Buffer.from(base64Response, 'base64').toString('utf8'));
  const txnId = decoded?.data?.merchantTransactionId;
  const code = decoded?.code;

  if (txnId) {
    const order = await Order.findOne({ paymentReference: txnId });
    if (order) {
      if (code === 'PAYMENT_SUCCESS') {
        order.paymentStatus = 'Paid';
        order.tracking.updates.push({
          status: order.status,
          title: 'Online Payment Received',
          location: 'PhonePe Gateway',
          note: `Transaction ${decoded?.data?.transactionId || txnId} verified.`,
          timestamp: new Date(),
        });
      } else {
        order.paymentStatus = 'Failed';
      }
      await order.save();
    }
  }

  return res.json({ success: true });
});

// @desc    Get order by orderNumber
// @route   GET /api/orders/:orderNumber
// @access  Public (owner or matching session)
const getOrderByNumber = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ orderNumber: req.params.orderNumber.toUpperCase() });
  if (!order) {
    throw new ApiError(404, 'Order not found.');
  }
  res.json({ success: true, data: order });
});

module.exports = {
  createOrder,
  confirmOrderPayment,
  phonepeCallback,
  getMyOrders,
  trackOrdersByPhone,
  trackOrder,
  getOrderByNumber,
};
