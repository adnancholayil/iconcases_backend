const crypto = require('crypto');
const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const Offer = require('../models/Offer');
const SiteSettings = require('../models/SiteSettings');
const CustomerLead = require('../models/CustomerLead');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { normalizeIdentifier } = require('../utils/identifier');
const { saveOrderAddressToUser } = require('./addressController');
const {
  deductOrderStock,
  restoreOrderStockOnce,
  clearOrderCartOnce,
  releaseExpiredReservations,
} = require('../utils/inventory');
const { sendPushToAllAdmins } = require('../utils/webPush');

const RESERVATION_TTL_MS = 15 * 60 * 1000; // 15 minutes for online payment completion

const generateOrderNumber = async () => {
  for (let i = 0; i < 6; i += 1) {
    const random = Math.floor(100000 + Math.random() * 900000);
    const candidate = `ICN-${random}`;
    const exists = await Order.exists({ orderNumber: candidate });
    if (!exists) return candidate;
  }
  return `ICN-${Date.now().toString(36).toUpperCase().slice(-6)}`;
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

const getPhonePeConfig = () => {
  const isProdNode = process.env.NODE_ENV === 'production';
  const envMode = (process.env.PHONEPE_ENV || (isProdNode ? 'production' : 'sandbox'))
    .trim()
    .toLowerCase();
  const merchantId = (process.env.PHONEPE_MERCHANT_ID || '').trim();
  const saltKey = (process.env.PHONEPE_SALT_KEY || '').trim();
  const saltIndex = (process.env.PHONEPE_SALT_INDEX || '1').trim();
  const baseUrl =
    envMode === 'production'
      ? 'https://api.phonepe.com/apis/hermes'
      : 'https://api-preprod.phonepe.com/apis/pg-sandbox';
  return {
    isProduction: isProdNode || envMode === 'production',
    envMode,
    merchantId,
    saltKey,
    saltIndex,
    baseUrl,
    configured: Boolean(merchantId && saltKey),
  };
};

const safeTimingEqual = (a, b) => {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

const isOrderOwnerOrPhoneMatch = (order, req, phoneInput = '') => {
  const sessionId = req.headers['x-session-id'];
  const isOwner =
    (req.user && order.user && order.user.toString() === req.user._id.toString()) ||
    (sessionId && order.sessionId && order.sessionId === sessionId);
  if (isOwner) return true;
  const orderPhoneDigits = normalizePhoneDigits(order.shippingAddress?.phone);
  const supplied = normalizePhoneDigits(phoneInput);
  return supplied.length === 10 && orderPhoneDigits === supplied;
};

// Official PhonePe PG v1 payment initializer
const initiatePhonePePayment = async (order) => {
  const cfg = getPhonePeConfig();
  const txnId = `ICN_${order.orderNumber.replace(/[^A-Z0-9]/g, '')}_${Date.now()
    .toString(36)
    .toUpperCase()}`;

  if (!cfg.configured) {
    throw new ApiError(
      503,
      cfg.isProduction
        ? 'Online payment gateway is currently unavailable. Please choose Cash on Delivery or try again later.'
        : 'PhonePe credentials are not configured in backend/.env. Set PHONEPE_MERCHANT_ID and PHONEPE_SALT_KEY to enable online payments, or choose Cash on Delivery.'
    );
  }

  const storefrontUrl = (process.env.STOREFRONT_URL || 'http://localhost:3000').replace(
    /\/$/,
    ''
  );
  const apiPublicUrl = (process.env.API_PUBLIC_URL || 'http://localhost:5000').replace(
    /\/$/,
    ''
  );
  const mobileDigits = normalizePhoneDigits(order.shippingAddress?.phone);

  const requestBody = {
    merchantId: cfg.merchantId,
    merchantTransactionId: txnId,
    merchantUserId: order.user ? String(order.user) : `GUEST_${order.orderNumber}`,
    amount: Math.round(order.totalPrice * 100), // paise
    redirectUrl: `${storefrontUrl}/track?order=${encodeURIComponent(
      order.orderNumber
    )}&payment=phonepe`,
    redirectMode: 'REDIRECT',
    callbackUrl: `${apiPublicUrl}/api/orders/phonepe/callback`,
    ...(mobileDigits.length === 10 ? { mobileNumber: mobileDigits } : {}),
    paymentInstrument: { type: 'PAY_PAGE' },
  };

  const base64Payload = Buffer.from(JSON.stringify(requestBody)).toString('base64');
  const xVerify =
    crypto
      .createHash('sha256')
      .update(`${base64Payload}/pg/v1/pay${cfg.saltKey}`)
      .digest('hex') + `###${cfg.saltIndex}`;

  const response = await fetch(`${cfg.baseUrl}/pg/v1/pay`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-VERIFY': xVerify,
    },
    body: JSON.stringify({ request: base64Payload }),
  });

  const json = await response.json().catch(() => null);
  const redirectUrl = json?.data?.instrumentResponse?.redirectInfo?.url;

  if (!response.ok || !json?.success || !redirectUrl) {
    console.error('[PhonePe PG Init Error]', json?.code, json?.message);
    throw new ApiError(
      502,
      'Could not initialize PhonePe payment right now. Your cart has been preserved. Please try again.'
    );
  }

  return {
    mode: 'redirect',
    merchantTransactionId: txnId,
    redirectUrl,
  };
};

// Idempotent settlement helper called ONLY after server-side PhonePe verification
const settleVerifiedPhonePeResult = async (order, payload, sourceLabel = 'PhonePe Gateway') => {
  const code = String(payload?.code || '').trim();
  const data = payload?.data || {};
  const returnedTxnId = String(data.merchantTransactionId || '').trim();
  const returnedAmountPaise = Number(data.amount);
  const expectedAmountPaise = Math.round(order.totalPrice * 100);
  const providerTxnId = String(data.transactionId || '').trim();

  if (!returnedTxnId || returnedTxnId !== order.paymentReference) {
    throw new ApiError(400, 'Transaction ID mismatch during payment verification.');
  }

  if (
    Number.isFinite(returnedAmountPaise) &&
    returnedAmountPaise > 0 &&
    Math.round(returnedAmountPaise) !== expectedAmountPaise
  ) {
    order.phonepeStatus = 'AMOUNT_MISMATCH';
    order.paymentStatus = 'Failed';
    order.status = 'Cancelled';
    order.tracking.updates.push({
      status: 'Cancelled',
      title: 'Payment Verification Failed',
      location: sourceLabel,
      note: 'Verified payment amount did not match order total.',
      timestamp: new Date(),
    });
    await order.save();
    await restoreOrderStockOnce(order._id);
    throw new ApiError(400, 'Payment amount mismatch detected.');
  }

  const eventKey = `${code}:${providerTxnId || returnedTxnId}`;
  order.lastPaymentCheckAt = new Date();
  order.phonepeStatus = code || order.phonepeStatus;

  if (code === 'PAYMENT_SUCCESS') {
    if (order.paymentStatus === 'Paid') {
      // Idempotent: already settled; ensure cart is cleared if somehow missed
      await clearOrderCartOnce(order._id);
      return order;
    }

    // Check if stock was already released (late payment after expiry)
    if (order.stockRestored) {
      await deductOrderStock(order.items).catch(() => {
        // Keep Paid status so admin can fulfill or refund manually
      });
      order.stockRestored = false;
    }

    order.paymentStatus = 'Paid';
    order.phonepeTxnId = providerTxnId || returnedTxnId;
    order.stockReservedUntil = null;
    if (order.status === 'Cancelled') {
      order.status = 'Confirmed';
    }
    if (!order.paymentEventIds.includes(eventKey)) {
      order.paymentEventIds.push(eventKey);
    }
    order.tracking.updates.push({
      status: order.status,
      title: 'Online Payment Verified',
      location: sourceLabel,
      note: `Verified transaction ${order.phonepeTxnId}.`,
      timestamp: new Date(),
    });
    await order.save();
    await clearOrderCartOnce(order._id);
    // Notify subscribed admin mobile/desktop devices of verified paid order
    sendPushToAllAdmins({
      title: `New Paid Order · ${order.orderNumber}`,
      body: `${order.shippingAddress?.fullName || 'Customer'} · ₹${Math.round(order.totalPrice).toLocaleString('en-IN')} · PhonePe Verified`,
      url: '/adnangalaxy/orders',
      tag: `order-paid-${order.orderNumber}`,
    }).catch(() => {});
    return order;
  }

  if (code === 'PAYMENT_PENDING' || code === 'INTERNAL_SERVER_ERROR') {
    order.paymentStatus = 'Pending';
    await order.save();
    return order;
  }

  // PAYMENT_ERROR / PAYMENT_DECLINED / PAYMENT_CANCELLED / TIMED_OUT
  if (order.paymentStatus !== 'Paid') {
    order.paymentStatus = 'Failed';
    order.status = 'Cancelled';
    order.stockReservedUntil = null;
    if (!order.paymentEventIds.includes(eventKey)) {
      order.paymentEventIds.push(eventKey);
      order.tracking.updates.push({
        status: 'Cancelled',
        title: 'Online Payment Failed or Cancelled',
        location: sourceLabel,
        note: payload?.message || `Gateway reported status: ${code || 'FAILED'}.`,
        timestamp: new Date(),
      });
    }
    await order.save();
    await restoreOrderStockOnce(order._id);
  }
  return order;
};

// Official PhonePe PG v1 server-side status check
const verifyOrderWithPhonePeAPI = async (order) => {
  const cfg = getPhonePeConfig();
  if (!cfg.configured) {
    throw new ApiError(503, 'PhonePe credentials are not configured.');
  }
  if (!order.paymentReference) {
    throw new ApiError(400, 'No PhonePe transaction reference found on this order.');
  }

  const endpoint = `/pg/v1/status/${cfg.merchantId}/${order.paymentReference}`;
  const xVerify =
    crypto
      .createHash('sha256')
      .update(`${endpoint}${cfg.saltKey}`)
      .digest('hex') + `###${cfg.saltIndex}`;

  const response = await fetch(`${cfg.baseUrl}${endpoint}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-VERIFY': xVerify,
      'X-MERCHANT-ID': cfg.merchantId,
    },
  });

  const payload = await response.json().catch(() => null);
  if (!payload || !payload.code) {
    throw new ApiError(502, 'Unable to verify payment status with PhonePe right now.');
  }

  return settleVerifiedPhonePeResult(order, payload, 'PhonePe Status API');
};

// @desc    Create a new order from cart
// @route   POST /api/orders
// @access  Public (guest checkout) / Private
const createOrder = asyncHandler(async (req, res) => {
  // Release any expired online reservations first so real stock is up to date
  await releaseExpiredReservations().catch(() => {});

  const { shippingAddress, paymentMethod, promoCode, idempotencyKey } = req.body;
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

  // Idempotency guard against accidental double-submit
  const cleanIdempotencyKey = idempotencyKey
    ? String(idempotencyKey).trim().slice(0, 80)
    : null;
  if (cleanIdempotencyKey) {
    const existingOrder = await Order.findOne({ idempotencyKey: cleanIdempotencyKey });
    if (existingOrder) {
      return res.status(200).json({
        success: true,
        duplicate: true,
        data: existingOrder,
      });
    }
  }

  const filter = req.user ? { user: req.user._id } : { sessionId };
  const cart = await Cart.findOne(filter);

  if (!cart || cart.items.length === 0) {
    throw new ApiError(400, 'Your bag is empty. Add items before checking out.');
  }

  const settings = await SiteSettings.findOne({ key: 'default' }).lean();
  const freeThreshold = settings?.freeShippingThreshold ?? 1999;
  const configuredCodFee =
    typeof settings?.payments?.codFee === 'number' ? settings.payments.codFee : 150;

  const paymentChoice = normalizePaymentChoice(paymentMethod);
  if (paymentChoice.gateway === 'cod' && settings?.payments?.codEnabled === false) {
    throw new ApiError(400, 'Cash on Delivery is currently unavailable.');
  }
  if (paymentChoice.gateway === 'phonepe') {
    if (settings?.payments?.phonepeEnabled === false) {
      throw new ApiError(400, 'Online payment is currently unavailable. Please choose Cash on Delivery.');
    }
    const cfg = getPhonePeConfig();
    if (!cfg.configured) {
      throw new ApiError(
        503,
        cfg.isProduction
          ? 'Online payment gateway is currently unavailable. Please choose Cash on Delivery or try again later.'
          : 'PhonePe credentials are not configured yet. Please choose Cash on Delivery or configure PHONEPE_MERCHANT_ID and PHONEPE_SALT_KEY.'
      );
    }
  }

  // Re-verify prices & stock from authoritative Product records
  const orderItems = [];
  let subtotal = 0;

  for (const item of cart.items) {
    const product = await Product.findById(item.product);
    if (!product) {
      throw new ApiError(404, `Product ${item.name} is no longer available.`);
    }

    const qty = Math.max(1, Number(item.quantity) || 1);
    const matchedVariant = item.colorName
      ? (product.variants || []).find(
          (v) => v.name.toLowerCase() === String(item.colorName).toLowerCase()
        )
      : null;

    if (product.countInStock < qty) {
      throw new ApiError(
        400,
        product.countInStock <= 0
          ? `${product.name} is currently out of stock.`
          : `Only ${product.countInStock} unit(s) of ${product.name} available.`
      );
    }
    if (
      matchedVariant &&
      typeof matchedVariant.countInStock === 'number' &&
      matchedVariant.countInStock < qty
    ) {
      throw new ApiError(
        400,
        matchedVariant.countInStock <= 0
          ? `${product.name} (${matchedVariant.name}) is currently out of stock.`
          : `Only ${matchedVariant.countInStock} unit(s) of ${product.name} (${matchedVariant.name}) available.`
      );
    }

    const basePrice =
      matchedVariant && matchedVariant.price !== null && matchedVariant.price !== undefined
        ? matchedVariant.price
        : product.price;
    const unitPrice = Math.round(basePrice);
    const linePrice = Math.round(unitPrice * qty);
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
      quantity: qty,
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
  const taxPrice = 0;
  const totalPrice = Math.round(discountedSubtotal + shippingPrice + codFee);
  const estimatedDelivery = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000);

  // Atomically deduct / reserve stock before creating the order
  await deductOrderStock(orderItems);

  const isOnline = paymentChoice.gateway === 'phonepe';
  const orderNumber = await generateOrderNumber();
  let order;

  try {
    order = await Order.create({
      orderNumber,
      user: req.user ? req.user._id : null,
      sessionId: sessionId || null,
      idempotencyKey: cleanIdempotencyKey || undefined,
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
      // ALWAYS Pending for PhonePe — never trust frontend paymentReference or status!
      paymentStatus: 'Pending',
      paymentReference: '',
      stockDeducted: true,
      stockRestored: false,
      stockReservedUntil: isOnline ? new Date(Date.now() + RESERVATION_TTL_MS) : null,
      cartCleared: false,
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
            title: isOnline ? 'Awaiting Online Payment' : 'Order Confirmed',
            location: 'Icon Studio',
            note: isOnline
              ? 'Items reserved for 15 minutes while awaiting verified PhonePe payment.'
              : `Cash on Delivery order confirmed (includes ₹${codFee} COD handling fee).`,
            timestamp: new Date(),
          },
        ],
      },
    });
  } catch (createErr) {
    // Roll back reserved stock if order creation failed
    for (const item of orderItems) {
      await Product.updateOne(
        { _id: item.product },
        { $inc: { countInStock: item.quantity } }
      ).catch(() => {});
      if (item.colorName) {
        await Product.updateOne(
          { _id: item.product, 'variants.name': item.colorName },
          { $inc: { 'variants.$.countInStock': item.quantity } }
        ).catch(() => {});
      }
    }
    throw createErr;
  }

  let paymentMeta = null;
  if (isOnline) {
    try {
      paymentMeta = await initiatePhonePePayment(order);
      order.paymentReference = paymentMeta.merchantTransactionId;
      await order.save();
    } catch (pgErr) {
      // Gateway init failed: cancel order, restore stock, preserve customer's cart!
      order.paymentStatus = 'Failed';
      order.status = 'Cancelled';
      order.stockReservedUntil = null;
      order.tracking.updates.push({
        status: 'Cancelled',
        title: 'Payment Initialization Failed',
        location: 'PhonePe Gateway',
        note: pgErr.message,
        timestamp: new Date(),
      });
      await order.save();
      await restoreOrderStockOnce(order._id);
      throw pgErr;
    }
  } else {
    // COD order: safe to clear cart immediately & increment offer usage
    await clearOrderCartOnce(order._id);
    if (appliedOffer) {
      await Offer.findByIdAndUpdate(appliedOffer._id, { $inc: { usageCount: 1 } });
    }
    // Real-time mobile/desktop push alert to all subscribed admins
    sendPushToAllAdmins({
      title: `New Order · ${order.orderNumber}`,
      body: `${order.shippingAddress?.fullName || 'Customer'} · ₹${Math.round(order.totalPrice).toLocaleString('en-IN')} · COD (${order.items?.length || 1} item${(order.items?.length || 1) > 1 ? 's' : ''})`,
      url: '/adnangalaxy/orders',
      tag: `order-${order.orderNumber}`,
    }).catch(() => {});
  }

  if (req.user?._id) {
    await saveOrderAddressToUser(
      req.user._id,
      order.shippingAddress,
      Boolean(req.body?.makeDefaultAddress)
    );
  }

  // Keep CustomerLead directory synced with checkout details
  const leadPhone = normalizePhoneDigits(order.shippingAddress?.phone);
  if (/^[6-9]\d{9}$/.test(leadPhone)) {
    await CustomerLead.findOneAndUpdate(
      { phone: leadPhone },
      {
        $set: {
          name: order.shippingAddress.fullName || '',
          email: order.shippingAddress.email || '',
          city: order.shippingAddress.city || '',
          state: order.shippingAddress.state || '',
          sessionId: sessionId || '',
          source: 'checkout',
          lastActiveAt: new Date(),
        },
        $setOnInsert: { phone: leadPhone },
      },
      { upsert: true }
    ).catch(() => {});
  }

  res.status(201).json({
    success: true,
    data: order,
    paymentMeta,
  });
});

// @desc    Verify PhonePe payment status directly with PhonePe server API
// @route   POST /api/orders/:orderNumber/verify-payment
// @access  Public (owner/session/phone verified, NEVER trusts client status)
const verifyOrderPayment = asyncHandler(async (req, res) => {
  const order = await Order.findOne({
    orderNumber: String(req.params.orderNumber || '').trim().toUpperCase(),
  });
  if (!order) {
    throw new ApiError(404, 'Order not found.');
  }

  if (!isOrderOwnerOrPhoneMatch(order, req, req.body?.phone || req.query?.phone)) {
    throw new ApiError(403, 'Not authorized to verify this order.');
  }

  if (order.paymentGateway !== 'phonepe') {
    return res.json({ success: true, data: order });
  }

  if (order.paymentStatus === 'Paid') {
    await clearOrderCartOnce(order._id);
    return res.json({ success: true, data: order });
  }

  const updated = await verifyOrderWithPhonePeAPI(order);
  res.json({ success: true, data: updated });
});

// @desc    Deprecated insecure endpoint — blocked to prevent fake payment confirmation
// @route   POST /api/orders/:orderNumber/confirm-payment
// @access  Disabled
const confirmOrderPayment = asyncHandler(async () => {
  throw new ApiError(
    403,
    'Client-side payment confirmation is disabled for security. Use server-side PhonePe verification.'
  );
});

// @desc    PhonePe server-to-server payment webhook callback
// @route   POST /api/orders/phonepe/callback
// @access  Public (constant-time X-VERIFY checksum verified)
const phonepeCallback = asyncHandler(async (req, res) => {
  const cfg = getPhonePeConfig();
  const base64Response = String(req.body?.response || '').trim();
  const xVerify = String(req.headers['x-verify'] || '').trim();

  if (!base64Response || !xVerify || !cfg.saltKey) {
    return res.status(400).json({ success: false, message: 'Invalid callback payload.' });
  }

  const expected =
    crypto.createHash('sha256').update(`${base64Response}${cfg.saltKey}`).digest('hex') +
    `###${cfg.saltIndex}`;

  if (!safeTimingEqual(expected, xVerify)) {
    return res.status(401).json({ success: false, message: 'Checksum mismatch.' });
  }

  let decoded;
  try {
    decoded = JSON.parse(Buffer.from(base64Response, 'base64').toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, message: 'Malformed callback JSON.' });
  }

  const txnId = String(decoded?.data?.merchantTransactionId || '').trim();
  if (!txnId) {
    return res.status(400).json({ success: false, message: 'Missing transaction reference.' });
  }

  const order = await Order.findOne({ paymentReference: txnId });
  if (!order) {
    // Return 200 so PhonePe doesn't endlessly retry unknown/deleted refs
    return res.json({ success: true, ignored: true });
  }

  try {
    await settleVerifiedPhonePeResult(order, decoded, 'PhonePe Webhook');
  } catch (err) {
    console.error('[PhonePe Callback Settle Error]', order.orderNumber, err.message);
    return res.status(400).json({ success: false, message: err.message });
  }

  return res.json({ success: true });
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
  await releaseExpiredReservations().catch(() => {});
  const digits = normalizePhoneDigits(req.query.phone);
  if (!/^[6-9]\d{9}$/.test(digits)) {
    throw new ApiError(400, 'Please enter a valid 10-digit Indian mobile number.');
  }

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

  const settings = await SiteSettings.findOne({ key: 'default' }).lean();
  const returnWindowDays = settings?.business?.returnWindowDays ?? 3;

  const sanitized = orders.map((order) => {
    if (isOrderOwnerOrPhoneMatch(order, req, '')) {
      return { ...order, returnWindowDays };
    }
    const firstName = String(order.shippingAddress?.fullName || '')
      .trim()
      .split(/\s+/)[0];
    return {
      ...order,
      returnWindowDays,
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
  await releaseExpiredReservations().catch(() => {});
  const orderNumber = String(req.params.orderNumber || '').trim().toUpperCase();
  const phoneInput = String(req.query.phone || '');

  const order = await Order.findOne({ orderNumber }).lean();
  if (!order) {
    throw new ApiError(404, 'No order found with that Order ID.');
  }

  if (!isOrderOwnerOrPhoneMatch(order, req, phoneInput)) {
    if (!normalizePhoneDigits(phoneInput)) {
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

  const settings = await SiteSettings.findOne({ key: 'default' }).lean();
  res.json({
    success: true,
    data: {
      ...order,
      returnWindowDays: settings?.business?.returnWindowDays ?? 3,
    },
  });
});

// @desc    Customer request to cancel an eligible Confirmed order
// @route   POST /api/orders/:orderNumber/cancel-request
// @access  Public (owner/session/phone verified)
const submitCancelRequest = asyncHandler(async (req, res) => {
  const { phone, reason, note } = req.body || {};
  const cleanReason = String(reason || '').trim().slice(0, 140);
  const cleanNote = String(note || '').trim().slice(0, 400);

  if (!cleanReason) {
    throw new ApiError(400, 'Please select a reason for cancellation.');
  }

  const order = await Order.findOne({
    orderNumber: String(req.params.orderNumber || '').trim().toUpperCase(),
  });
  if (!order) throw new ApiError(404, 'Order not found.');

  if (!isOrderOwnerOrPhoneMatch(order, req, phone)) {
    throw new ApiError(403, 'Mobile number verification failed for this order.');
  }

  if (order.status !== 'Confirmed') {
    throw new ApiError(
      400,
      `Orders in "${order.status}" status can no longer be cancelled online. Please contact support.`
    );
  }

  if (order.cancelRequest?.status === 'requested') {
    throw new ApiError(409, 'A cancellation request is already pending for this order.');
  }

  order.cancelRequest = {
    status: 'requested',
    reason: cleanReason,
    note: cleanNote,
    adminNote: '',
    requestedAt: new Date(),
    resolvedAt: null,
  };
  order.tracking.updates.push({
    status: order.status,
    title: 'Cancellation Requested',
    location: 'Customer Request',
    note: cleanReason,
    timestamp: new Date(),
  });
  await order.save();
  sendPushToAllAdmins({
    title: `Cancel Request · ${order.orderNumber}`,
    body: `${order.shippingAddress?.fullName || 'Customer'}: ${cleanReason}`,
    url: '/adnangalaxy/orders',
    tag: `cancel-${order.orderNumber}`,
  }).catch(() => {});

  res.json({ success: true, data: order });
});

// @desc    Customer request to return/exchange a Delivered order within policy window
// @route   POST /api/orders/:orderNumber/return-request
// @access  Public (owner/session/phone verified)
const submitReturnRequest = asyncHandler(async (req, res) => {
  const { phone, type = 'return', reason, note } = req.body || {};
  const cleanType = type === 'exchange' ? 'exchange' : 'return';
  const cleanReason = String(reason || '').trim().slice(0, 140);
  const cleanNote = String(note || '').trim().slice(0, 400);

  if (!cleanReason) {
    throw new ApiError(400, 'Please select a reason for your request.');
  }

  const order = await Order.findOne({
    orderNumber: String(req.params.orderNumber || '').trim().toUpperCase(),
  });
  if (!order) throw new ApiError(404, 'Order not found.');

  if (!isOrderOwnerOrPhoneMatch(order, req, phone)) {
    throw new ApiError(403, 'Mobile number verification failed for this order.');
  }

  if (order.status !== 'Delivered') {
    throw new ApiError(400, 'Return or exchange requests are available only after delivery.');
  }

  const settings = await SiteSettings.findOne({ key: 'default' }).lean();
  const windowDays = settings?.business?.returnWindowDays ?? 3;
  const deliveredDate = order.deliveredAt || order.updatedAt || order.createdAt;
  const daysElapsed = (Date.now() - new Date(deliveredDate).getTime()) / (1000 * 60 * 60 * 24);
  if (daysElapsed > windowDays) {
    throw new ApiError(
      400,
      `The ${windowDays}-day ${cleanType} window for this order has expired.`
    );
  }

  if (order.returnRequest?.status === 'requested') {
    throw new ApiError(409, 'A return/exchange request is already pending for this order.');
  }

  order.returnRequest = {
    status: 'requested',
    type: cleanType,
    reason: cleanReason,
    note: cleanNote,
    adminNote: '',
    requestedAt: new Date(),
    resolvedAt: null,
  };
  order.tracking.updates.push({
    status: order.status,
    title: cleanType === 'exchange' ? 'Exchange Requested' : 'Return Requested',
    location: 'Customer Request',
    note: cleanReason,
    timestamp: new Date(),
  });
  await order.save();
  sendPushToAllAdmins({
    title: `${cleanType === 'exchange' ? 'Exchange' : 'Return'} Request · ${order.orderNumber}`,
    body: `${order.shippingAddress?.fullName || 'Customer'}: ${cleanReason}`,
    url: '/adnangalaxy/orders',
    tag: `return-${order.orderNumber}`,
  }).catch(() => {});

  res.json({ success: true, data: order });
});

// @desc    Get order by orderNumber (owner / session / phone verified)
// @route   GET /api/orders/:orderNumber
// @access  Private / Owner / Phone-verified
const getOrderByNumber = asyncHandler(async (req, res) => {
  const order = await Order.findOne({
    orderNumber: String(req.params.orderNumber || '').trim().toUpperCase(),
  });
  if (!order) {
    throw new ApiError(404, 'Order not found.');
  }
  if (!isOrderOwnerOrPhoneMatch(order, req, req.query?.phone)) {
    throw new ApiError(403, 'Not authorized to view this order.');
  }
  res.json({ success: true, data: order });
});

module.exports = {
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
};
