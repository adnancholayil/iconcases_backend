const Cart = require('../models/Cart');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const getCartIdentifier = (req) => {
  if (req.user && req.user._id) {
    return { user: req.user._id };
  }
  const sessionId = req.headers['x-session-id'] || req.query.sessionId || req.body?.sessionId;
  if (!sessionId || String(sessionId).trim().length < 4) {
    throw new ApiError(400, 'A valid cart session ID or user sign-in is required.');
  }
  return { sessionId: String(sessionId).trim() };
};

const formatCart = (cart) => {
  const items = cart ? cart.items : [];
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = Number(items.reduce((sum, i) => sum + i.price * i.quantity, 0).toFixed(2));
  const freeShippingThreshold = 1999;
  const shippingPrice = subtotal === 0 || subtotal >= freeShippingThreshold ? 0 : 99;
  return {
    items,
    itemCount,
    subtotal,
    shippingPrice,
    freeShippingThreshold,
    remainingForFreeShipping: Math.max(0, Number((freeShippingThreshold - subtotal).toFixed(2))),
    total: Number((subtotal + shippingPrice).toFixed(2)),
  };
};

// @desc    Get current cart
// @route   GET /api/cart
// @access  Public (session) / Private (user)
const getCart = asyncHandler(async (req, res) => {
  const filter = getCartIdentifier(req);
  const cart = await Cart.findOne(filter);
  res.json({ success: true, data: formatCart(cart) });
});

// @desc    Add item to cart
// @route   POST /api/cart/items
// @access  Public (session) / Private (user)
const addToCart = asyncHandler(async (req, res) => {
  const {
    productId,
    quantity = 1,
    deviceModel = 'iPhone 16 Pro',
    colorName = '',
    purchaseOption = 'Case Only',
  } = req.body;
  const qty = Math.max(1, Math.min(20, Number(quantity) || 1));

  if (!productId) {
    throw new ApiError(400, 'Product ID is required');
  }

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  if (product.countInStock < 1) {
    throw new ApiError(400, 'This product is currently out of stock');
  }

  const matchedVariant = colorName
    ? (product.variants || []).find(
        (v) => v.name.toLowerCase() === String(colorName).toLowerCase()
      )
    : product.variants?.[0] || null;

  const variantStock =
    matchedVariant && typeof matchedVariant.countInStock === 'number'
      ? Math.min(product.countInStock, matchedVariant.countInStock)
      : product.countInStock;

  if (variantStock < 1) {
    throw new ApiError(400, `${product.name} (${matchedVariant?.name || 'selected color'}) is currently out of stock.`);
  }

  const basePrice =
    matchedVariant && matchedVariant.price !== null && matchedVariant.price !== undefined
      ? matchedVariant.price
      : product.price;
  const unitPrice = Math.round(basePrice);
  const effectiveColor = matchedVariant?.name || colorName || '';
  const variantDeviceImg =
    matchedVariant?.deviceImages && typeof matchedVariant.deviceImages === 'object'
      ? matchedVariant.deviceImages[deviceModel]
      : '';
  const deviceImg =
    product.deviceImages && typeof product.deviceImages === 'object'
      ? product.deviceImages[deviceModel]
      : '';
  const effectiveImage = variantDeviceImg || deviceImg || matchedVariant?.image || product.image;

  const filter = getCartIdentifier(req);
  let cart = await Cart.findOne(filter);
  if (!cart) {
    cart = new Cart({
      ...filter,
      items: [],
    });
  }

  const existingIndex = cart.items.findIndex(
    (item) =>
      item.product.toString() === product._id.toString() &&
      (item.deviceModel || 'iPhone 16 Pro') === deviceModel &&
      (item.colorName || '') === effectiveColor &&
      (item.purchaseOption || 'Case Only') === purchaseOption
  );

  if (existingIndex >= 0) {
    const nextQty = cart.items[existingIndex].quantity + qty;
    if (nextQty > variantStock) {
      throw new ApiError(400, `Only ${variantStock} unit(s) available in stock.`);
    }
    cart.items[existingIndex].quantity = nextQty;
    cart.items[existingIndex].price = unitPrice;
    cart.items[existingIndex].image = effectiveImage;
    cart.items[existingIndex].compareAtPrice = product.compareAtPrice;
  } else {
    cart.items.push({
      product: product._id,
      name: product.name,
      slug: product.slug,
      image: effectiveImage,
      category: product.category,
      price: unitPrice,
      compareAtPrice: product.compareAtPrice,
      deviceModel,
      colorName: effectiveColor,
      purchaseOption,
      quantity: Math.min(variantStock, qty),
    });
  }

  await cart.save();
  res.status(201).json({ success: true, data: formatCart(cart) });
});

// @desc    Update item quantity in cart (variant-aware)
// @route   PATCH /api/cart/items/:productId
// @access  Public (session) / Private (user)
const updateCartItem = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const { quantity, deviceModel, colorName, purchaseOption } = req.body;
  const qty = Number(quantity);

  const filter = getCartIdentifier(req);
  const cart = await Cart.findOne(filter);
  if (!cart) {
    throw new ApiError(404, 'Cart not found');
  }

  const index = cart.items.findIndex((item) => {
    if (item.product.toString() !== productId) return false;
    if (deviceModel && (item.deviceModel || 'iPhone 16 Pro') !== deviceModel) return false;
    if (colorName !== undefined && (item.colorName || '') !== colorName) return false;
    if (purchaseOption && (item.purchaseOption || 'Case Only') !== purchaseOption) return false;
    return true;
  });

  if (index === -1) {
    throw new ApiError(404, 'Item not found in cart');
  }

  if (qty <= 0) {
    cart.items.splice(index, 1);
  } else {
    const product = await Product.findById(productId).select('name countInStock variants').lean();
    if (!product) {
      cart.items.splice(index, 1);
      await cart.save();
      throw new ApiError(404, 'This product is no longer available.');
    }
    const targetItem = cart.items[index];
    const matchedVariant = targetItem.colorName
      ? (product.variants || []).find(
          (v) => v.name.toLowerCase() === String(targetItem.colorName).toLowerCase()
        )
      : null;
    const maxStock =
      matchedVariant && typeof matchedVariant.countInStock === 'number'
        ? Math.min(product.countInStock, matchedVariant.countInStock)
        : product.countInStock;
    if (qty > maxStock) {
      throw new ApiError(
        400,
        maxStock <= 0
          ? `${product.name} is currently out of stock.`
          : `Only ${maxStock} unit(s) of ${product.name} available.`
      );
    }
    cart.items[index].quantity = Math.min(20, qty);
  }

  await cart.save();
  res.json({ success: true, data: formatCart(cart) });
});

// @desc    Remove item from cart (variant-aware)
// @route   DELETE /api/cart/items/:productId
// @access  Public (session) / Private (user)
const removeCartItem = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const deviceModel = req.query.deviceModel || req.body?.deviceModel;
  const colorName = req.query.colorName ?? req.body?.colorName;
  const purchaseOption = req.query.purchaseOption || req.body?.purchaseOption;
  const filter = getCartIdentifier(req);
  const cart = await Cart.findOne(filter);
  if (!cart) {
    throw new ApiError(404, 'Cart not found');
  }

  if (deviceModel || purchaseOption || colorName !== undefined) {
    const idx = cart.items.findIndex((item) => {
      if (item.product.toString() !== productId) return false;
      if (deviceModel && (item.deviceModel || 'iPhone 16 Pro') !== deviceModel) return false;
      if (colorName !== undefined && (item.colorName || '') !== colorName) return false;
      if (purchaseOption && (item.purchaseOption || 'Case Only') !== purchaseOption) return false;
      return true;
    });
    if (idx >= 0) {
      cart.items.splice(idx, 1);
    }
  } else {
    cart.items = cart.items.filter((item) => item.product.toString() !== productId);
  }

  await cart.save();
  res.json({ success: true, data: formatCart(cart) });
});

// @desc    Clear cart
// @route   DELETE /api/cart
// @access  Public (session) / Private (user)
const clearCart = asyncHandler(async (req, res) => {
  const filter = getCartIdentifier(req);
  await Cart.findOneAndUpdate(filter, { $set: { items: [] } });
  res.json({ success: true, data: formatCart(null) });
});

module.exports = { getCart, addToCart, updateCartItem, removeCartItem, clearCart };
