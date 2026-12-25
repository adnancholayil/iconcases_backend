const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

const User = require('../models/User');
const Product = require('../models/Product');
const Collection = require('../models/Collection');
const Order = require('../models/Order');
const Offer = require('../models/Offer');
const Newsletter = require('../models/Newsletter');
const SiteSettings = require('../models/SiteSettings');
const Review = require('../models/Review');
const SocialMedia = require('../models/SocialMedia');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getNormalizedPopupSlides } = require('../config/defaultPopupSlides');
const generateToken = require('../utils/generateToken');
const { recalcProductRating } = require('./communityController');
const { restoreOrderStockOnce } = require('../utils/inventory');
const { getVapidPublicKey, sendPushToAllAdmins } = require('../utils/webPush');
const PushSubscription = require('../models/PushSubscription');
const CustomerLead = require('../models/CustomerLead');
const Cart = require('../models/Cart');

const UPLOAD_ROOT = require('../config/uploadDir');
const UPLOAD_DIR = UPLOAD_ROOT;
const VIDEO_UPLOAD_DIR = UPLOAD_ROOT;

const slugify = (text) =>
  String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

// ============ ADMIN AUTH ============

// @desc    Admin login (strict role === 'admin' check)
// @route   POST /api/admin/auth/login
// @access  Public (rate-limited)
const adminLogin = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    throw new ApiError(400, 'Please enter both email and password.');
  }

  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select(
    '+password +failedLoginAttempts +lockUntil'
  );

  // Brute-force lockout protection
  if (user && user.lockUntil && user.lockUntil > new Date()) {
    const waitMin = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    throw new ApiError(
      429,
      `Too many failed login attempts. Try again in ${waitMin} minute(s).`
    );
  }

  const valid = user && user.role === 'admin' && (await user.matchPassword(password));
  if (!valid) {
    if (user && user.role === 'admin') {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= 5) {
        user.lockUntil = new Date(Date.now() + 10 * 60 * 1000);
        user.failedLoginAttempts = 0;
      }
      await user.save({ validateBeforeSave: false });
    }
    // Identical generic error prevents account enumeration
    throw new ApiError(401, 'Invalid administrator credentials.');
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  const token = generateToken(user._id);
  res.json({
    success: true,
    data: {
      admin: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      token,
    },
  });
});

// @desc    Get current verified admin
// @route   GET /api/admin/auth/me
// @access  Admin
const getAdminMe = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: req.user,
  });
});

// @desc    Change admin password
// @route   PATCH /api/admin/auth/password
// @access  Admin
const changeAdminPassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword || String(newPassword).length < 8) {
    throw new ApiError(400, 'New password must be at least 8 characters.');
  }

  const admin = await User.findById(req.user._id).select('+password');
  if (!admin || !(await admin.matchPassword(currentPassword))) {
    throw new ApiError(401, 'Current password is incorrect.');
  }

  admin.password = newPassword;
  await admin.save();
  res.json({ success: true, message: 'Administrator password updated successfully.' });
});

// ============ DASHBOARD ============

const getDashboardStats = asyncHandler(async (req, res) => {
  const marginParam = Number(req.query.margin);
  const defaultMarginPct =
    Number.isFinite(marginParam) && marginParam >= 0 && marginParam <= 95
      ? marginParam
      : 45;

  const [
    totalProducts,
    totalCategories,
    totalOrders,
    activeOffers,
    totalSubscribers,
    allOrders,
    allProducts,
    recentOrders,
    lowStockProducts,
  ] = await Promise.all([
    Product.countDocuments(),
    Collection.countDocuments(),
    Order.countDocuments(),
    Offer.countDocuments({ isActive: true }),
    Newsletter.countDocuments(),
    Order.find()
      .sort({ createdAt: -1 })
      .select('orderNumber status paymentStatus paymentMethod paymentGateway totalPrice subtotal discountAmount shippingPrice codFee items createdAt shippingAddress')
      .lean(),
    Product.find()
      .select('name slug sku price costPrice countInStock image productType')
      .lean(),
    Order.find().sort({ createdAt: -1 }).limit(6).lean(),
    Product.find({ countInStock: { $lte: 40 } })
      .sort({ countInStock: 1 })
      .limit(5)
      .select('name slug sku countInStock image price')
      .lean(),
  ]);

  const costByProductId = {};
  allProducts.forEach((p) => {
    costByProductId[String(p._id)] = Number(p.costPrice) || 0;
  });

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOf7Days = new Date(startOfToday);
  startOf7Days.setDate(startOf7Days.getDate() - 6);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  let totalRevenue = 0;
  let paidRevenue = 0;
  let pendingRevenue = 0;
  let cancelledCount = 0;
  let cancelledValue = 0;
  let deliveredCount = 0;
  let todaySales = 0;
  let todayOrders = 0;
  let weekSales = 0;
  let weekOrders = 0;
  let monthSales = 0;
  let monthOrders = 0;
  let totalItemsSold = 0;
  let totalProductCost = 0;
  let actualProfit = 0;
  let estimatedProfit = 0;
  let itemsWithRealCost = 0;
  let itemsUsingEstimate = 0;
  let productsMissingCostCount = 0;
  allProducts.forEach((p) => {
    if (!Number(p.costPrice) || Number(p.costPrice) <= 0) {
      productsMissingCostCount += 1;
    }
  });
  let totalCodFees = 0;
  let totalDiscounts = 0;
  let onlineCount = 0;
  let onlineValue = 0;
  let codCount = 0;
  let codValue = 0;

  const statusMap = {
    Confirmed: 0,
    Shipped: 0,
    'Out for Delivery': 0,
    Delivered: 0,
    Cancelled: 0,
  };

  const productPerf = {};
  const dailyBuckets = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(startOfToday);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    dailyBuckets.push({
      date: key,
      label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
      dayNum: d.getDate(),
      sales: 0,
      orders: 0,
      profit: 0,
    });
  }
  const bucketMap = Object.fromEntries(dailyBuckets.map((b) => [b.date, b]));

  allOrders.forEach((order) => {
    const rawStatus =
      order.status === 'Processing'
        ? 'Confirmed'
        : order.status === 'Packed'
          ? 'Shipped'
          : order.status;
    if (statusMap[rawStatus] !== undefined) {
      statusMap[rawStatus] += 1;
    }

    const orderTotal = Number(order.totalPrice) || 0;
    const orderDate = new Date(order.createdAt);

    if (order.status === 'Cancelled') {
      cancelledCount += 1;
      cancelledValue += orderTotal;
      return;
    }

    if (order.status === 'Delivered') {
      deliveredCount += 1;
    }

    totalRevenue += orderTotal;
    totalCodFees += Number(order.codFee) || 0;
    totalDiscounts += Number(order.discountAmount) || 0;

    if (order.paymentStatus === 'Paid') {
      paidRevenue += orderTotal;
    } else {
      pendingRevenue += orderTotal;
    }

    const isCod =
      order.paymentGateway === 'cod' ||
      String(order.paymentMethod || '').toLowerCase().includes('cash');
    if (isCod) {
      codCount += 1;
      codValue += orderTotal;
    } else {
      onlineCount += 1;
      onlineValue += orderTotal;
    }

    let orderCost = 0;
    let orderHasAllRealCost = (order.items || []).length > 0;
    (order.items || []).forEach((it) => {
      const qty = Number(it.quantity) || 1;
      const lineRev = (Number(it.price) || 0) * qty;
      totalItemsSold += qty;

      const realUnitCost = costByProductId[String(it.product)] || 0;
      const unitCost =
        realUnitCost > 0
          ? realUnitCost
          : (Number(it.price) || 0) * (1 - defaultMarginPct / 100);
      if (realUnitCost > 0) itemsWithRealCost += qty;
      else {
        itemsUsingEstimate += qty;
        orderHasAllRealCost = false;
      }
      orderCost += unitCost * qty;

      const pid = String(it.product || it.slug || it.name);
      if (!productPerf[pid]) {
        productPerf[pid] = {
          name: it.name,
          slug: it.slug || '',
          image: it.image || '',
          qty: 0,
          revenue: 0,
        };
      }
      productPerf[pid].qty += qty;
      productPerf[pid].revenue += lineRev;
    });

    totalProductCost += orderCost;
    const orderProfit = Math.max(0, (Number(order.subtotal) || orderTotal) - (Number(order.discountAmount) || 0) - orderCost);
    if (orderHasAllRealCost) actualProfit += orderProfit;
    else estimatedProfit += orderProfit;

    if (orderDate >= startOfToday) {
      todaySales += orderTotal;
      todayOrders += 1;
    }
    if (orderDate >= startOf7Days) {
      weekSales += orderTotal;
      weekOrders += 1;
      const dayKey = new Date(orderDate.getFullYear(), orderDate.getMonth(), orderDate.getDate())
        .toISOString()
        .slice(0, 10);
      if (bucketMap[dayKey]) {
        bucketMap[dayKey].sales += orderTotal;
        bucketMap[dayKey].orders += 1;
        bucketMap[dayKey].profit += orderProfit;
      }
    }
    if (orderDate >= startOfMonth) {
      monthSales += orderTotal;
      monthOrders += 1;
    }
  });

  const activeOrderCount = Math.max(0, totalOrders - cancelledCount);
  const netSalesBeforeFees = Math.max(0, totalRevenue - totalCodFees);
  const netProfit = Math.round(Math.max(0, netSalesBeforeFees - totalProductCost));
  const profitMarginPct =
    totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0;

  const topProducts = Object.values(productPerf)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  const inventoryValue = allProducts.reduce(
    (sum, p) => sum + (Number(p.price) || 0) * Math.max(0, Number(p.countInStock) || 0),
    0
  );

  res.json({
    success: true,
    data: {
      totalRevenue: Math.round(totalRevenue),
      paidRevenue: Math.round(paidRevenue),
      pendingRevenue: Math.round(pendingRevenue),
      totalCost: Math.round(totalProductCost),
      netProfit,
      actualProfit: Math.round(actualProfit),
      estimatedProfit: Math.round(estimatedProfit),
      hasMixedProfitEstimate: itemsUsingEstimate > 0,
      productsMissingCostCount,
      profitMarginPct,
      defaultMarginPct,
      usingRealCostCount: itemsWithRealCost,
      usingEstimateCount: itemsUsingEstimate,
      totalDiscounts: Math.round(totalDiscounts),
      totalCodFees: Math.round(totalCodFees),
      avgOrderValue: activeOrderCount > 0 ? Math.round(totalRevenue / activeOrderCount) : 0,
      todaySales: Math.round(todaySales),
      todayOrders,
      weekSales: Math.round(weekSales),
      weekOrders,
      monthSales: Math.round(monthSales),
      monthOrders,
      totalItemsSold,
      inventoryValue: Math.round(inventoryValue),
      totalOrders,
      activeOrderCount,
      deliveredCount,
      cancelledCount,
      cancelledValue: Math.round(cancelledValue),
      totalProducts,
      totalCategories,
      activeOffers,
      totalSubscribers,
      paymentSplit: {
        onlineCount,
        onlineValue: Math.round(onlineValue),
        codCount,
        codValue: Math.round(codValue),
      },
      statusCounts: Object.entries(statusMap).map(([_id, count]) => ({ _id, count })),
      dailySales: dailyBuckets.map((b) => ({
        ...b,
        sales: Math.round(b.sales),
        profit: Math.round(b.profit),
      })),
      topProducts,
      recentOrders,
      lowStockProducts,
    },
  });
});

// ============ PRODUCTS CRUD ============

const listAdminProducts = asyncHandler(async (req, res) => {
  const { productType } = req.query;
  const filter = {};
  if (productType === 'accessory') {
    filter.productType = 'accessory';
  } else if (productType === 'case') {
    filter.productType = { $ne: 'accessory' };
  }
  const products = await Product.find(filter)
    .select('+costPrice')
    .populate('collectionRef', 'name slug')
    .sort({ displayOrder: 1, createdAt: -1 });
  res.json({ success: true, count: products.length, data: products });
});

const createProduct = asyncHandler(async (req, res) => {
  const body = req.body;
  if (!body.name || !body.category || body.price === undefined) {
    throw new ApiError(400, 'Name, category, and price are required.');
  }

  const slug = slugify(body.slug || body.name);
  const collectionSlug = slugify(body.collectionSlug || body.category);
  const col = await Collection.findOne({ slug: collectionSlug });

  const sku =
    body.sku?.trim().toUpperCase() ||
    `ICN-${slug.slice(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;

  const normalizeDeviceImages = (raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    Object.entries(raw).forEach(([model, url]) => {
      const k = String(model || '').trim();
      const v = String(url || '').trim();
      if (k && v) out[k] = v;
    });
    return out;
  };

  const normalizeVariants = (raw) => {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((v) => v && v.name && v.name.trim() && (v.image || (v.gallery && v.gallery[0])))
      .map((v) => {
        const cleanGallery = Array.isArray(v.gallery) ? v.gallery.filter(Boolean) : [];
        const mainImg = v.image || cleanGallery[0];
        return {
          name: String(v.name).trim(),
          colorHex: /^#[0-9a-fA-F]{3,8}$/.test(String(v.colorHex || '')) ? v.colorHex : '#123123',
          image: mainImg,
          gallery: cleanGallery.length > 0 ? cleanGallery : [mainImg],
          deviceImages: normalizeDeviceImages(v.deviceImages),
          price: v.price !== '' && v.price !== null && v.price !== undefined ? Number(v.price) : null,
          countInStock: Number(v.countInStock) >= 0 ? Number(v.countInStock) : 25,
        };
      });
  };

  const variants = normalizeVariants(body.variants);
  const deviceImages = normalizeDeviceImages(body.deviceImages);
  const rawGallery = Array.isArray(body.gallery) ? body.gallery.filter(Boolean) : [];
  const mainImage = body.image || rawGallery[0] || variants[0]?.image || '/uploads/hero-sage-leather.webp';
  const finalGallery = rawGallery.length > 0 ? rawGallery : [mainImage];

  const product = await Product.create({
    name: body.name.trim(),
    slug,
    sku,
    productType: body.productType === 'accessory' ? 'accessory' : 'case',
    category: body.category,
    collectionRef: col?._id || undefined,
    collectionSlug,
    price: Number(body.price),
    costPrice: Math.max(0, Number(body.costPrice) || 0),
    compareAtPrice:
      body.compareAtPrice !== '' && body.compareAtPrice !== null && body.compareAtPrice !== undefined
        ? Number(body.compareAtPrice)
        : null,
    badge: body.badge || null,
    shortDescription: body.shortDescription || `${body.name} crafted by Icon.`,
    description: body.description || body.shortDescription || `${body.name} crafted by Icon.`,
    image: mainImage,
    gallery: finalGallery,
    variants,
    benefits: Array.isArray(body.benefits)
      ? body.benefits.filter(Boolean)
      : typeof body.benefits === 'string'
      ? body.benefits.split('\n').map((s) => s.trim()).filter(Boolean)
      : [],
    materials: Array.isArray(body.materials) ? body.materials : [],
    compatibility: Array.isArray(body.compatibility)
      ? body.compatibility.filter(Boolean)
      : typeof body.compatibility === 'string'
      ? body.compatibility.split(',').map((s) => s.trim()).filter(Boolean)
      : body.productType === 'accessory'
        ? []
        : ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 16', 'iPhone 15 Pro'],
    deviceImages,
    dropRating:
      body.dropRating ||
      (body.productType === 'accessory' ? '1-Year Warranty' : '10 ft / 3.0 m drop tested'),
    thickness:
      body.thickness ||
      (body.productType === 'accessory' ? 'Precision Tech' : '1.6 mm slim profile'),
    specLabel: body.specLabel || '',
    magsafe: body.productType === 'accessory' ? Boolean(body.magsafe) : body.magsafe !== false,
    countInStock: Number(body.countInStock) >= 0 ? Number(body.countInStock) : 50,
    rating: Number(body.rating) || 4.8,
    reviewCount: Number(body.reviewCount) || 0,
    isBestSeller: Boolean(body.isBestSeller),
    isNewArrival: Boolean(body.isNewArrival),
    isFeatured: body.isFeatured !== false,
    displayOrder: Number(body.displayOrder) || 99,
  });

  res.status(201).json({ success: true, data: product });
});

const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new ApiError(404, 'Product not found.');

  const body = req.body;
  const updatable = [
    'name',
    'sku',
    'productType',
    'category',
    'shortDescription',
    'description',
    'image',
    'dropRating',
    'thickness',
    'specLabel',
  ];
  updatable.forEach((field) => {
    if (body[field] !== undefined) product[field] = body[field];
  });

  if (body.slug) product.slug = slugify(body.slug);
  if (body.collectionSlug) {
    product.collectionSlug = slugify(body.collectionSlug);
    const col = await Collection.findOne({ slug: product.collectionSlug });
    product.collectionRef = col?._id || product.collectionRef;
  }
  if (body.price !== undefined) product.price = Number(body.price);
  if (body.costPrice !== undefined) product.costPrice = Math.max(0, Number(body.costPrice) || 0);
  if (body.compareAtPrice !== undefined) {
    product.compareAtPrice =
      body.compareAtPrice === '' || body.compareAtPrice === null
        ? null
        : Number(body.compareAtPrice);
  }
  if (body.badge !== undefined) product.badge = body.badge || null;
  if (body.countInStock !== undefined) product.countInStock = Math.max(0, Number(body.countInStock));
  if (body.displayOrder !== undefined) product.displayOrder = Number(body.displayOrder);
  if (body.magsafe !== undefined) product.magsafe = Boolean(body.magsafe);
  if (body.isBestSeller !== undefined) product.isBestSeller = Boolean(body.isBestSeller);
  if (body.isNewArrival !== undefined) product.isNewArrival = Boolean(body.isNewArrival);
  if (body.isFeatured !== undefined) product.isFeatured = Boolean(body.isFeatured);
  if (body.benefits !== undefined) {
    product.benefits = Array.isArray(body.benefits)
      ? body.benefits.filter(Boolean)
      : String(body.benefits).split('\n').map((s) => s.trim()).filter(Boolean);
  }
  if (body.compatibility !== undefined) {
    product.compatibility = Array.isArray(body.compatibility)
      ? body.compatibility.filter(Boolean)
      : String(body.compatibility).split(',').map((s) => s.trim()).filter(Boolean);
  }
  if (body.deviceImages !== undefined && typeof body.deviceImages === 'object' && body.deviceImages !== null && !Array.isArray(body.deviceImages)) {
    const cleanDeviceImages = {};
    Object.entries(body.deviceImages).forEach(([model, url]) => {
      const k = String(model || '').trim();
      const v = String(url || '').trim();
      if (k && v) cleanDeviceImages[k] = v;
    });
    product.deviceImages = cleanDeviceImages;
    product.markModified('deviceImages');
  }
  if (Array.isArray(body.gallery)) {
    const cleanGallery = body.gallery.filter(Boolean);
    product.gallery = cleanGallery;
    if (cleanGallery.length > 0 && !body.image) {
      product.image = cleanGallery[0];
    }
  } else if (body.image && (!product.gallery || product.gallery.length === 0)) {
    product.gallery = [body.image];
  }
  if (Array.isArray(body.variants)) {
    const cleanMap = (raw) => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
      const out = {};
      Object.entries(raw).forEach(([model, url]) => {
        const k = String(model || '').trim();
        const v = String(url || '').trim();
        if (k && v) out[k] = v;
      });
      return out;
    };
    product.variants = body.variants
      .filter((v) => v && v.name && v.name.trim() && (v.image || (v.gallery && v.gallery[0])))
      .map((v) => {
        const cleanGallery = Array.isArray(v.gallery) ? v.gallery.filter(Boolean) : [];
        const mainImg = v.image || cleanGallery[0];
        return {
          name: String(v.name).trim(),
          colorHex: /^#[0-9a-fA-F]{3,8}$/.test(String(v.colorHex || '')) ? v.colorHex : '#123123',
          image: mainImg,
          gallery: cleanGallery.length > 0 ? cleanGallery : [mainImg],
          deviceImages: cleanMap(v.deviceImages),
          price: v.price !== '' && v.price !== null && v.price !== undefined ? Number(v.price) : null,
          countInStock: Number(v.countInStock) >= 0 ? Number(v.countInStock) : 25,
        };
      });
    product.markModified('variants');
  }

  await product.save();
  res.json({ success: true, data: product });
});

const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) throw new ApiError(404, 'Product not found.');
  res.json({ success: true, message: 'Product deleted.' });
});

// ============ COLLECTIONS / CATEGORIES CRUD ============

const listAdminCollections = asyncHandler(async (req, res) => {
  const collections = await Collection.find().sort({ order: 1, createdAt: 1 }).lean();
  const counts = await Product.aggregate([
    { $group: { _id: '$collectionSlug', count: { $sum: 1 } } },
  ]);
  const countMap = counts.reduce((acc, c) => {
    acc[c._id] = c.count;
    return acc;
  }, {});

  const data = collections.map((col) => ({
    ...col,
    productCount: countMap[col.slug] || 0,
  }));
  res.json({ success: true, count: data.length, data });
});

const createCollection = asyncHandler(async (req, res) => {
  const { name, slug, eyebrow, description, image, featured, order } = req.body;
  if (!name || !description) {
    throw new ApiError(400, 'Category name and description are required.');
  }
  const collection = await Collection.create({
    name: name.trim(),
    slug: slugify(slug || name),
    eyebrow: eyebrow || 'COLLECTION',
    description: description.trim(),
    image: image || '/images/cases/col-magsafe.svg',
    featured: Boolean(featured),
    order: Number(order) || 0,
  });
  res.status(201).json({ success: true, data: collection });
});

const updateCollection = asyncHandler(async (req, res) => {
  const col = await Collection.findById(req.params.id);
  if (!col) throw new ApiError(404, 'Category not found.');
  const { name, slug, eyebrow, description, image, featured, order } = req.body;
  if (name !== undefined) col.name = name.trim();
  if (slug !== undefined && slug.trim()) col.slug = slugify(slug);
  if (eyebrow !== undefined) col.eyebrow = eyebrow.trim();
  if (description !== undefined) col.description = description.trim();
  if (image !== undefined) col.image = image;
  if (featured !== undefined) col.featured = Boolean(featured);
  if (order !== undefined) col.order = Number(order) || 0;
  await col.save();
  res.json({ success: true, data: col });
});

const deleteCollection = asyncHandler(async (req, res) => {
  const col = await Collection.findByIdAndDelete(req.params.id);
  if (!col) throw new ApiError(404, 'Category not found.');
  res.json({ success: true, message: 'Category deleted.' });
});

// ============ OFFERS CRUD ============

const listOffers = asyncHandler(async (req, res) => {
  const offers = await Offer.find().sort({ createdAt: -1 });
  res.json({ success: true, count: offers.length, data: offers });
});

const createOffer = asyncHandler(async (req, res) => {
  const {
    code,
    title,
    description,
    discountType = 'percent',
    discountValue,
    minOrderAmount = 0,
    isActive = true,
    showBanner = false,
    expiresAt = null,
  } = req.body;
  if (!code || !title || discountValue === undefined) {
    throw new ApiError(400, 'Promo code, title, and discount value are required.');
  }
  const offer = await Offer.create({
    code: String(code).trim().toUpperCase(),
    title: title.trim(),
    description: description || '',
    discountType,
    discountValue: Number(discountValue),
    minOrderAmount: Number(minOrderAmount) || 0,
    isActive: Boolean(isActive),
    showBanner: Boolean(showBanner),
    expiresAt: expiresAt ? new Date(expiresAt) : null,
  });
  res.status(201).json({ success: true, data: offer });
});

const updateOffer = asyncHandler(async (req, res) => {
  const offer = await Offer.findById(req.params.id);
  if (!offer) throw new ApiError(404, 'Offer not found.');
  const fields = [
    'title',
    'description',
    'discountType',
    'isActive',
    'showBanner',
  ];
  fields.forEach((f) => {
    if (req.body[f] !== undefined) offer[f] = req.body[f];
  });
  if (req.body.code) offer.code = String(req.body.code).trim().toUpperCase();
  if (req.body.discountValue !== undefined) offer.discountValue = Number(req.body.discountValue);
  if (req.body.minOrderAmount !== undefined) offer.minOrderAmount = Number(req.body.minOrderAmount) || 0;
  if (req.body.expiresAt !== undefined) {
    offer.expiresAt = req.body.expiresAt ? new Date(req.body.expiresAt) : null;
  }
  await offer.save();
  res.json({ success: true, data: offer });
});

const deleteOffer = asyncHandler(async (req, res) => {
  const offer = await Offer.findByIdAndDelete(req.params.id);
  if (!offer) throw new ApiError(404, 'Offer not found.');
  res.json({ success: true, message: 'Offer deleted.' });
});

// ============ SITE SETTINGS / BANNERS / COLOR THEME ============

const getSettings = asyncHandler(async (req, res) => {
  let settings = await SiteSettings.findOne({ key: 'default' });
  if (!settings) {
    settings = await SiteSettings.create({ key: 'default' });
  }
  const data = settings.toObject();
  data.promoPopup = {
    ...(data.promoPopup || {}),
    slides: getNormalizedPopupSlides(data.promoPopup),
  };
  res.json({ success: true, data });
});

const updateSettings = asyncHandler(async (req, res) => {
  let settings = await SiteSettings.findOne({ key: 'default' });
  if (!settings) {
    settings = new SiteSettings({ key: 'default' });
  }

  const {
    brandName,
    announcementEnabled,
    announcementText,
    newsletterHeadline,
    freeShippingThreshold,
    business,
    payments,
    theme,
    heroSlides,
    promoPopup,
  } = req.body;

  if (brandName !== undefined) settings.brandName = String(brandName).trim() || 'icon';
  if (announcementEnabled !== undefined) settings.announcementEnabled = Boolean(announcementEnabled);
  if (announcementText !== undefined) settings.announcementText = String(announcementText);
  if (newsletterHeadline !== undefined) settings.newsletterHeadline = String(newsletterHeadline);
  if (freeShippingThreshold !== undefined) {
    settings.freeShippingThreshold = Math.max(0, Number(freeShippingThreshold) || 0);
  }
  if (business && typeof business === 'object') {
    const existingBiz = settings.business || {};
    settings.business = {
      contactEmail:
        business.contactEmail !== undefined
          ? String(business.contactEmail).trim().slice(0, 120)
          : existingBiz.contactEmail || '',
      whatsappNumber:
        business.whatsappNumber !== undefined
          ? String(business.whatsappNumber).replace(/[^\d+]/g, '').slice(0, 16)
          : existingBiz.whatsappNumber || '',
      instagramUrl:
        business.instagramUrl !== undefined
          ? String(business.instagramUrl).trim().slice(0, 200)
          : existingBiz.instagramUrl || '',
      businessAddress:
        business.businessAddress !== undefined
          ? String(business.businessAddress).trim().slice(0, 300)
          : existingBiz.businessAddress || '',
      returnWindowDays:
        business.returnWindowDays !== undefined
          ? Math.max(0, Math.min(60, Math.round(Number(business.returnWindowDays) || 7)))
          : typeof existingBiz.returnWindowDays === 'number'
            ? existingBiz.returnWindowDays
            : 7,
      lowStockThreshold:
        business.lowStockThreshold !== undefined
          ? Math.max(1, Math.min(500, Math.round(Number(business.lowStockThreshold) || 10)))
          : typeof existingBiz.lowStockThreshold === 'number'
            ? existingBiz.lowStockThreshold
            : 10,
    };
  }
  if (payments && typeof payments === 'object') {
    const existingPayments = settings.payments || {};
    settings.payments = {
      codEnabled:
        payments.codEnabled !== undefined
          ? Boolean(payments.codEnabled)
          : existingPayments.codEnabled !== false,
      codFee:
        payments.codFee !== undefined
          ? Math.max(0, Math.round(Number(payments.codFee) || 0))
          : typeof existingPayments.codFee === 'number'
            ? existingPayments.codFee
            : 150,
      upiEnabled:
        payments.upiEnabled !== undefined
          ? Boolean(payments.upiEnabled)
          : existingPayments.upiEnabled !== false,
      upiId:
        payments.upiId !== undefined
          ? String(payments.upiId).trim()
          : existingPayments.upiId || 'icon@upi',
      upiPayeeName:
        payments.upiPayeeName !== undefined
          ? String(payments.upiPayeeName).trim()
          : existingPayments.upiPayeeName || 'Icon Studio',
      phonepeEnabled:
        payments.phonepeEnabled !== undefined
          ? Boolean(payments.phonepeEnabled)
          : existingPayments.phonepeEnabled !== false,
    };
  }
  if (theme && typeof theme === 'object') {
    const safeHex = (val, fallback) =>
      typeof val === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(val.trim()) ? val.trim() : fallback;
    settings.theme = {
      forest: safeHex(theme.forest, settings.theme.forest),
      forestLight: safeHex(theme.forestLight, settings.theme.forestLight),
      sage: safeHex(theme.sage, settings.theme.sage),
      newsletterBg: safeHex(theme.newsletterBg, settings.theme.newsletterBg),
      limepill: safeHex(theme.limepill, settings.theme.limepill),
      cardBg: safeHex(theme.cardBg, settings.theme.cardBg),
      saleBadge: safeHex(theme.saleBadge, settings.theme.saleBadge),
      bestBadge: safeHex(theme.bestBadge, settings.theme.bestBadge),
    };
  }
  if (Array.isArray(heroSlides)) {
    settings.heroSlides = heroSlides.map((s, idx) => ({
      id: s.id || `slide-${Date.now()}-${idx}`,
      mode: s.mode === 'full' ? 'full' : 'split',
      eyebrow: s.eyebrow || '',
      headlineTop: s.headlineTop || 'Precision crafted',
      headlineBottomPrefix: s.headlineBottomPrefix || '',
      headlineBottomItalic: s.headlineBottomItalic || '',
      ctaLabel: s.ctaLabel || 'Shop Now',
      ctaHref: s.ctaHref || '/shop',
      leftImage: s.leftImage || '/uploads/hero-sage-leather.webp',
      rightImage: s.rightImage || '/uploads/hero-tech-flatlay.webp',
      image: s.image || '/uploads/brand-showcase.webp',
      isActive: s.isActive !== false,
      order: s.order !== undefined ? Number(s.order) : idx + 1,
    }));
  }
  if (promoPopup && typeof promoPopup === 'object') {
    const existing = settings.promoPopup || {};
    const incomingSlides = Array.isArray(promoPopup.slides)
      ? promoPopup.slides
          .slice(0, 5)
          .filter((s) => s && typeof s === 'object')
          .map((s, idx) => ({
            id: String(s.id || `popup-slide-${Date.now()}-${idx + 1}`).slice(0, 64),
            eyebrow: String(s.eyebrow || '').trim().slice(0, 60),
            title: String(s.title || 'Featured Collection').trim().slice(0, 120),
            subtitle: String(s.subtitle || '').trim().slice(0, 280),
            image: String(s.image || '/uploads/f8f97e0a.webp').trim(),
            ctaLabel: String(s.ctaLabel || 'Explore').trim().slice(0, 40),
            ctaHref: String(s.ctaHref || '/shop').trim() || '/shop',
            isActive: s.isActive !== false,
            order: idx + 1,
          }))
      : getNormalizedPopupSlides(existing);

    const lead = incomingSlides.find((s) => s.isActive !== false) || incomingSlides[0];

    settings.promoPopup = {
      enabled:
        promoPopup.enabled !== undefined
          ? Boolean(promoPopup.enabled)
          : Boolean(existing.enabled),
      eyebrow:
        lead?.eyebrow !== undefined
          ? lead.eyebrow
          : promoPopup.eyebrow !== undefined
            ? String(promoPopup.eyebrow).trim().slice(0, 60)
            : existing.eyebrow || 'NEW SEASON',
      title:
        lead?.title ||
        (promoPopup.title !== undefined
          ? String(promoPopup.title).trim().slice(0, 120)
          : existing.title || 'Atelier Series — Everyday Carry'),
      subtitle:
        lead?.subtitle !== undefined
          ? lead.subtitle
          : promoPopup.subtitle !== undefined
            ? String(promoPopup.subtitle).trim().slice(0, 280)
            : existing.subtitle || '',
      image:
        lead?.image ||
        (promoPopup.image !== undefined
          ? String(promoPopup.image).trim()
          : existing.image || '/uploads/f8f97e0a.webp'),
      ctaLabel:
        lead?.ctaLabel ||
        (promoPopup.ctaLabel !== undefined
          ? String(promoPopup.ctaLabel).trim().slice(0, 40)
          : existing.ctaLabel || 'Explore Cases'),
      ctaHref:
        lead?.ctaHref ||
        (promoPopup.ctaHref !== undefined
          ? String(promoPopup.ctaHref).trim() || '/shop'
          : existing.ctaHref || '/shop'),
      delaySeconds:
        promoPopup.delaySeconds !== undefined
          ? Math.max(0, Math.min(30, Number(promoPopup.delaySeconds) || 0))
          : typeof existing.delaySeconds === 'number'
            ? existing.delaySeconds
            : 2,
      frequency:
        promoPopup.frequency === 'always' || promoPopup.frequency === 'session'
          ? promoPopup.frequency
          : existing.frequency || 'session',
      updatedStamp: String(Date.now()),
      slides: incomingSlides,
    };
  }

  await settings.save();
  res.json({ success: true, data: settings });
});

// ============ ORDERS & SUBSCRIBERS ============

const listOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find().sort({ createdAt: -1 });
  res.json({ success: true, count: orders.length, data: orders });
});

const updateOrderStatus = asyncHandler(async (req, res) => {
  const allowedStatuses = [
    'Confirmed',
    'Processing',
    'Packed',
    'Shipped',
    'Out for Delivery',
    'Delivered',
    'Cancelled',
  ];
  const allowedPaymentStatuses = [
    'Pending',
    'Verification Pending',
    'Paid',
    'Failed',
    'Refunded',
  ];

  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, 'Order not found.');

  const {
    status,
    paymentStatus,
    courier,
    trackingId,
    trackingUrl,
    estimatedDelivery,
    note,
    location,
    title,
  } = req.body || {};

  const prevStatus = order.status;
  if (status !== undefined) {
    if (!allowedStatuses.includes(status)) {
      throw new ApiError(400, 'Invalid order status.');
    }
    order.status = status;
  }

  if (paymentStatus !== undefined) {
    if (!allowedPaymentStatuses.includes(paymentStatus)) {
      throw new ApiError(400, 'Invalid payment status.');
    }
    order.paymentStatus = paymentStatus;
  }

  if (!order.tracking) {
    order.tracking = { courier: '', trackingId: '', trackingUrl: '', estimatedDelivery: null, updates: [] };
  }

  if (courier !== undefined) order.tracking.courier = String(courier).trim();
  if (trackingId !== undefined) order.tracking.trackingId = String(trackingId).trim();
  if (trackingUrl !== undefined) {
    const cleanUrl = String(trackingUrl).trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      throw new ApiError(400, 'Tracking URL must start with http:// or https://');
    }
    order.tracking.trackingUrl = cleanUrl;
  }
  if (estimatedDelivery !== undefined) {
    order.tracking.estimatedDelivery = estimatedDelivery ? new Date(estimatedDelivery) : null;
  }

  const trimmedNote = String(note || '').trim();
  const trimmedTitle = String(title || '').trim();
  const trimmedLocation = String(location || '').trim();

  if (trimmedNote || trimmedTitle || (status && status !== prevStatus)) {
    const defaultTitles = {
      Confirmed: 'Order Confirmed',
      Processing: 'Order Processing',
      Packed: 'Packed & Ready to Dispatch',
      Shipped: order.tracking.courier ? `Shipped via ${order.tracking.courier}` : 'Order Shipped',
      'Out for Delivery': 'Out for Delivery',
      Delivered: 'Delivered Successfully',
      Cancelled: 'Order Cancelled',
    };
    order.tracking.updates.push({
      status: order.status,
      title: trimmedTitle || defaultTitles[order.status] || order.status,
      location: trimmedLocation || 'Icon Fulfillment Hub',
      note:
        trimmedNote ||
        (order.tracking.trackingId
          ? `Tracking ID: ${order.tracking.trackingId}`
          : `Status updated to ${order.status}.`),
      timestamp: new Date(),
    });
  }

  if (status === 'Delivered' && prevStatus !== 'Delivered' && !order.deliveredAt) {
    order.deliveredAt = new Date();
  }

  await order.save();

  if (status === 'Cancelled' && prevStatus !== 'Cancelled') {
    await restoreOrderStockOnce(order._id);
  }

  res.json({ success: true, data: order });
});

// @desc    Approve or reject a customer cancellation request
// @route   PATCH /api/admin/orders/:id/cancel-request
// @access  Admin
const resolveCancelRequest = asyncHandler(async (req, res) => {
  const { decision, adminNote } = req.body || {};
  if (!['approve', 'reject'].includes(decision)) {
    throw new ApiError(400, 'Decision must be "approve" or "reject".');
  }

  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, 'Order not found.');
  if (order.cancelRequest?.status !== 'requested') {
    throw new ApiError(400, 'No pending cancellation request for this order.');
  }

  const cleanNote = String(adminNote || '').trim().slice(0, 300);
  order.cancelRequest.status = decision === 'approve' ? 'approved' : 'rejected';
  order.cancelRequest.adminNote = cleanNote;
  order.cancelRequest.resolvedAt = new Date();

  if (decision === 'approve') {
    order.status = 'Cancelled';
    order.stockReservedUntil = null;
    order.tracking.updates.push({
      status: 'Cancelled',
      title: 'Cancellation Approved',
      location: 'Icon Studio',
      note: cleanNote || 'Order cancelled as requested. Stock restored.',
      timestamp: new Date(),
    });
    await order.save();
    await restoreOrderStockOnce(order._id);
  } else {
    order.tracking.updates.push({
      status: order.status,
      title: 'Cancellation Request Declined',
      location: 'Icon Studio',
      note: cleanNote || 'Your order is already being processed.',
      timestamp: new Date(),
    });
    await order.save();
  }

  res.json({ success: true, data: order });
});

// @desc    Approve or reject a customer return/exchange request
// @route   PATCH /api/admin/orders/:id/return-request
// @access  Admin
const resolveReturnRequest = asyncHandler(async (req, res) => {
  const { decision, adminNote, restoreStock } = req.body || {};
  if (!['approve', 'reject'].includes(decision)) {
    throw new ApiError(400, 'Decision must be "approve" or "reject".');
  }

  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, 'Order not found.');
  if (order.returnRequest?.status !== 'requested') {
    throw new ApiError(400, 'No pending return/exchange request for this order.');
  }

  const cleanNote = String(adminNote || '').trim().slice(0, 300);
  const label = order.returnRequest.type === 'exchange' ? 'Exchange' : 'Return';
  order.returnRequest.status = decision === 'approve' ? 'approved' : 'rejected';
  order.returnRequest.adminNote = cleanNote;
  order.returnRequest.resolvedAt = new Date();

  order.tracking.updates.push({
    status: order.status,
    title: decision === 'approve' ? `${label} Approved` : `${label} Request Declined`,
    location: 'Icon Studio',
    note:
      cleanNote ||
      (decision === 'approve'
        ? `Our team approved your ${label.toLowerCase()} request and will coordinate pickup.`
        : `Your ${label.toLowerCase()} request could not be approved under policy.`),
    timestamp: new Date(),
  });

  await order.save();
  if (decision === 'approve' && restoreStock === true) {
    await restoreOrderStockOnce(order._id);
  }

  res.json({ success: true, data: order });
});

// @desc    Live admin alerts (recent orders, low stock, pending cancel/return requests)
// @route   GET /api/admin/alerts
// @access  Admin
const getAdminAlerts = asyncHandler(async (req, res) => {
  const settings = await SiteSettings.findOne({ key: 'default' }).lean();
  const threshold =
    typeof settings?.business?.lowStockThreshold === 'number'
      ? settings.business.lowStockThreshold
      : 10;

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [recentOrders, lowStockProducts, pendingCancels, pendingReturns] = await Promise.all([
    Order.find({ createdAt: { $gte: since24h } })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('orderNumber totalPrice paymentMethod paymentStatus status shippingAddress.fullName createdAt')
      .lean(),
    Product.find({ countInStock: { $lte: threshold } })
      .sort({ countInStock: 1 })
      .limit(15)
      .select('name slug sku countInStock productType')
      .lean(),
    Order.find({ 'cancelRequest.status': 'requested' })
      .sort({ 'cancelRequest.requestedAt': -1 })
      .limit(10)
      .select('orderNumber cancelRequest shippingAddress.fullName')
      .lean(),
    Order.find({ 'returnRequest.status': 'requested' })
      .sort({ 'returnRequest.requestedAt': -1 })
      .limit(10)
      .select('orderNumber returnRequest shippingAddress.fullName')
      .lean(),
  ]);

  res.json({
    success: true,
    data: {
      lowStockThreshold: threshold,
      recentOrders,
      lowStockProducts,
      pendingCancels,
      pendingReturns,
      counts: {
        newOrders: recentOrders.length,
        lowStock: lowStockProducts.length,
        pendingRequests: pendingCancels.length + pendingReturns.length,
        total: lowStockProducts.length + pendingCancels.length + pendingReturns.length,
      },
    },
  });
});

// ============ ADMIN WEB PUSH NOTIFICATIONS (MOBILE & DESKTOP) ============

const getPushPublicKey = asyncHandler(async (req, res) => {
  const [publicKey, subscribedCount] = await Promise.all([
    getVapidPublicKey(),
    PushSubscription.countDocuments(),
  ]);
  res.json({ success: true, data: { publicKey, subscribedCount } });
});

const subscribeAdminPush = asyncHandler(async (req, res) => {
  const { subscription, deviceLabel } = req.body || {};
  if (
    !subscription ||
    !subscription.endpoint ||
    !subscription.keys?.p256dh ||
    !subscription.keys?.auth
  ) {
    throw new ApiError(400, 'Invalid push subscription object.');
  }

  const saved = await PushSubscription.findOneAndUpdate(
    { endpoint: String(subscription.endpoint).trim() },
    {
      $set: {
        admin: req.user._id,
        endpoint: String(subscription.endpoint).trim(),
        keys: {
          p256dh: String(subscription.keys.p256dh),
          auth: String(subscription.keys.auth),
        },
        userAgent: String(req.headers['user-agent'] || '').slice(0, 240),
        deviceLabel: String(deviceLabel || 'Admin Device').trim().slice(0, 80),
      },
    },
    { upsert: true, new: true }
  );

  const subscribedCount = await PushSubscription.countDocuments();
  res.status(201).json({
    success: true,
    data: { id: saved._id, subscribedCount },
  });
});

const unsubscribeAdminPush = asyncHandler(async (req, res) => {
  const endpoint = String(req.body?.endpoint || '').trim();
  if (!endpoint) {
    throw new ApiError(400, 'Endpoint is required.');
  }
  await PushSubscription.deleteOne({ endpoint });
  const subscribedCount = await PushSubscription.countDocuments();
  res.json({ success: true, data: { subscribedCount } });
});

const sendTestAdminPush = asyncHandler(async (req, res) => {
  const endpoint = String(req.body?.endpoint || '').trim();
  const result = await sendPushToAllAdmins(
    {
      title: 'Icon Admin · Test Order Alert',
      body: 'Mobile push notifications are working! New orders will alert you here.',
      url: '/adnangalaxy/orders',
      tag: `icon-test-${Date.now()}`,
    },
    endpoint ? { endpoint } : {}
  );
  res.json({ success: true, data: result });
});

// ============ CUSTOMERS DIRECTORY & RECONNECT ============

const normalizePhone10 = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.length === 10 ? digits : '';
};

const listAdminCustomers = asyncHandler(async (req, res) => {
  const { search = '', segment = 'all', source = 'all', payment = 'all', sort = 'recent' } =
    req.query || {};

  const [leads, legacyUsers, allOrders, allCarts] = await Promise.all([
    CustomerLead.find().sort({ lastActiveAt: -1 }).lean(),
    User.find({ role: { $ne: 'admin' } })
      .select('name email phone createdAt lastLoginAt addresses')
      .lean(),
    Order.find()
      .sort({ createdAt: -1 })
      .select(
        'orderNumber shippingAddress totalPrice paymentMethod paymentGateway paymentStatus status items createdAt sessionId'
      )
      .lean(),
    Cart.find({ 'items.0': { $exists: true } })
      .select('sessionId user items updatedAt')
      .lean(),
  ]);

  const cartBySession = new Map();
  const cartByUser = new Map();
  allCarts.forEach((c) => {
    const itemsCount = (c.items || []).reduce((s, it) => s + (it.quantity || 1), 0);
    const value = (c.items || []).reduce(
      (s, it) => s + (Number(it.price) || 0) * (it.quantity || 1),
      0
    );
    const summary = {
      itemsCount,
      value: Math.round(value),
      topItem: c.items?.[0]?.name || '',
      updatedAt: c.updatedAt,
    };
    if (c.sessionId) cartBySession.set(c.sessionId, summary);
    if (c.user) cartByUser.set(String(c.user), summary);
  });

  const map = new Map();

  const ensureCustomer = (key, initial = {}) => {
    if (!map.has(key)) {
      map.set(key, {
        key,
        phone: '',
        name: '',
        email: '',
        city: '',
        state: '',
        source: 'bag',
        lastProductName: '',
        lastProductSlug: '',
        wishlistCount: 0,
        sessionId: '',
        ordersCount: 0,
        totalSpent: 0,
        lastOrderNumber: '',
        lastOrderStatus: '',
        lastOrderAt: null,
        paymentTypes: [],
        cartItemsCount: 0,
        cartValue: 0,
        cartTopItem: '',
        lastActiveAt: null,
        createdAt: null,
        ...initial,
      });
    }
    return map.get(key);
  };

  leads.forEach((l) => {
    const p10 = normalizePhone10(l.phone);
    if (!p10) return;
    const rec = ensureCustomer(p10, { phone: p10 });
    rec.name = rec.name || l.name || '';
    rec.email = rec.email || l.email || '';
    rec.city = rec.city || l.city || '';
    rec.state = rec.state || l.state || '';
    rec.source = l.source || rec.source;
    rec.lastProductName = l.lastProductName || rec.lastProductName;
    rec.lastProductSlug = l.lastProductSlug || rec.lastProductSlug;
    rec.wishlistCount = Math.max(rec.wishlistCount, l.wishlistCount || 0);
    rec.sessionId = l.sessionId || rec.sessionId;
    rec.lastActiveAt = l.lastActiveAt || l.updatedAt || l.createdAt;
    rec.createdAt = l.createdAt;

    if (l.sessionId && cartBySession.has(l.sessionId)) {
      const c = cartBySession.get(l.sessionId);
      rec.cartItemsCount = c.itemsCount;
      rec.cartValue = c.value;
      rec.cartTopItem = c.topItem;
    }
  });

  legacyUsers.forEach((u) => {
    const p10 = normalizePhone10(u.phone);
    const key = p10 || (u.email ? `email:${u.email}` : `user:${u._id}`);
    const rec = ensureCustomer(key, { phone: p10 });
    rec.name = rec.name || u.name || '';
    rec.email = rec.email || u.email || '';
    const defAddr = (u.addresses || [])[0];
    if (defAddr) {
      rec.city = rec.city || defAddr.city || '';
      rec.state = rec.state || defAddr.state || '';
    }
    const uTime = u.lastLoginAt || u.createdAt;
    if (!rec.lastActiveAt || (uTime && new Date(uTime) > new Date(rec.lastActiveAt))) {
      rec.lastActiveAt = uTime;
    }
    if (!rec.createdAt) rec.createdAt = u.createdAt;

    if (cartByUser.has(String(u._id))) {
      const c = cartByUser.get(String(u._id));
      rec.cartItemsCount = Math.max(rec.cartItemsCount, c.itemsCount);
      rec.cartValue = Math.max(rec.cartValue, c.value);
      rec.cartTopItem = rec.cartTopItem || c.topItem;
    }
  });

  allOrders.forEach((o) => {
    const p10 = normalizePhone10(o.shippingAddress?.phone);
    const email = String(o.shippingAddress?.email || '').trim().toLowerCase();
    const key = p10 || (email ? `email:${email}` : `ord:${o.orderNumber}`);
    const rec = ensureCustomer(key, { phone: p10 });
    rec.name = rec.name || o.shippingAddress?.fullName || '';
    rec.email = rec.email || email;
    rec.city = rec.city || o.shippingAddress?.city || '';
    rec.state = rec.state || o.shippingAddress?.state || '';
    if (!rec.lastProductName && o.items?.[0]?.name) {
      rec.lastProductName = o.items[0].name;
    }
    if (o.status !== 'Cancelled') {
      rec.ordersCount += 1;
      rec.totalSpent += Math.round(Number(o.totalPrice) || 0);
    }
    if (!rec.lastOrderAt || new Date(o.createdAt) > new Date(rec.lastOrderAt)) {
      rec.lastOrderAt = o.createdAt;
      rec.lastOrderNumber = o.orderNumber;
      rec.lastOrderStatus = o.status;
    }
    const gw =
      o.paymentGateway === 'cod' ||
      String(o.paymentMethod || '').toLowerCase().includes('cash')
        ? 'cod'
        : 'phonepe';
    if (!rec.paymentTypes.includes(gw)) {
      rec.paymentTypes.push(gw);
    }
    if (!rec.lastActiveAt || new Date(o.createdAt) > new Date(rec.lastActiveAt)) {
      rec.lastActiveAt = o.createdAt;
    }
    if (!rec.createdAt) rec.createdAt = o.createdAt;
    if (o.sessionId && cartBySession.has(o.sessionId) && rec.cartItemsCount === 0) {
      const c = cartBySession.get(o.sessionId);
      rec.cartItemsCount = c.itemsCount;
      rec.cartValue = c.value;
      rec.cartTopItem = c.topItem;
    }
  });

  const allCustomers = Array.from(map.values());

  // Compute summary metrics before applying filters
  const summary = {
    total: allCustomers.length,
    ordered: allCustomers.filter((c) => c.ordersCount > 0).length,
    leads: allCustomers.filter((c) => c.ordersCount === 0).length,
    withCart: allCustomers.filter((c) => c.cartItemsCount > 0).length,
    repeat: allCustomers.filter((c) => c.ordersCount >= 2).length,
  };

  let filtered = allCustomers;
  const q = String(search || '').trim().toLowerCase();
  if (q) {
    filtered = filtered.filter((c) =>
      [c.name, c.phone, c.email, c.city, c.state, c.lastProductName, c.lastOrderNumber]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }

  if (segment === 'ordered') filtered = filtered.filter((c) => c.ordersCount > 0);
  else if (segment === 'leads') filtered = filtered.filter((c) => c.ordersCount === 0);
  else if (segment === 'cart') filtered = filtered.filter((c) => c.cartItemsCount > 0);
  else if (segment === 'repeat') filtered = filtered.filter((c) => c.ordersCount >= 2);

  if (source !== 'all') {
    filtered = filtered.filter((c) => c.source === source);
  }
  if (payment !== 'all') {
    filtered = filtered.filter((c) => c.paymentTypes.includes(payment));
  }

  filtered.sort((a, b) => {
    if (sort === 'spent') return b.totalSpent - a.totalSpent;
    if (sort === 'orders') return b.ordersCount - a.ordersCount;
    if (sort === 'newest') {
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    }
    return new Date(b.lastActiveAt || 0).getTime() - new Date(a.lastActiveAt || 0).getTime();
  });

  res.json({
    success: true,
    count: filtered.length,
    summary,
    data: filtered,
  });
});

const listSubscribers = asyncHandler(async (req, res) => {
  const subs = await Newsletter.find().sort({ createdAt: -1 });
  res.json({ success: true, count: subs.length, data: subs });
});

const deleteSubscriber = asyncHandler(async (req, res) => {
  await Newsletter.findByIdAndDelete(req.params.id);
  res.json({ success: true, message: 'Subscriber removed.' });
});

// ============ SAFE IMAGE UPLOAD ============

const ALLOWED_MIME = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

const uploadImage = asyncHandler(async (req, res) => {
  const { dataUrl, filename } = req.body;
  if (!dataUrl || typeof dataUrl !== 'string') {
    throw new ApiError(400, 'Image data is required.');
  }

  const match = dataUrl.match(/^data:([^;,]+)(?:;[^;,]+)*;base64,(.+)$/);
  if (!match) {
    throw new ApiError(400, 'Invalid image format. Please upload PNG, JPG, WebP, AVIF, GIF, or SVG.');
  }

  const mime = match[1].toLowerCase().trim();
  const ext = ALLOWED_MIME[mime];
  if (!ext) {
    throw new ApiError(400, `Unsupported image type (${mime}). Allowed: PNG, JPG, WebP, AVIF, GIF, SVG.`);
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 10 * 1024 * 1024) {
    throw new ApiError(400, 'Image must be smaller than 10 MB.');
  }

  // Basic SVG sanitization check (reject script tags / event handlers)
  if (ext === 'svg') {
    const svgText = buffer.toString('utf8');
    if (/<script|on\w+\s*=/i.test(svgText)) {
      throw new ApiError(400, 'SVG file contains disallowed active scripts.');
    }
  }

  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  const shortId = crypto.randomBytes(4).toString('hex');

  // Safe SVGs stay vector
  if (ext === 'svg') {
    const safeName = `${shortId}.svg`;
    fs.writeFileSync(path.join(UPLOAD_ROOT, safeName), buffer);
    return res.status(201).json({
      success: true,
      data: {
        url: `/uploads/${safeName}`,
        filename: safeName,
        format: 'svg',
        sizeBytes: buffer.length,
      },
    });
  }

  // Convert every raster image to high-quality WebP (preserves PNG alpha, zero visible loss, smaller size)
  const tmpIn = path.join(os.tmpdir(), `adm-${shortId}.${ext}`);
  const safeName = `${shortId}.webp`;
  const fullPath = path.join(UPLOAD_ROOT, safeName);
  fs.writeFileSync(tmpIn, buffer);
  try {
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-i',
        tmpIn,
        '-vf',
        "scale='min(1600,iw)':'min(1600,ih)':force_original_aspect_ratio=decrease",
        '-frames:v',
        '1',
        '-c:v',
        'libwebp',
        '-q:v',
        '88',
        '-compression_level',
        '6',
        fullPath,
      ],
      { timeout: 20000 }
    );
  } catch {
    if (ext === 'webp') {
      fs.writeFileSync(fullPath, buffer);
    } else {
      try { if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn); } catch {}
      try { if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath); } catch {}
      throw new ApiError(400, 'Could not convert image to WebP. Please try a valid PNG/JPG/WebP.');
    }
  } finally {
    try { if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn); } catch {}
  }

  const outSize = fs.statSync(fullPath).size;
  res.status(201).json({
    success: true,
    data: {
      url: `/uploads/${safeName}`,
      filename: safeName,
      format: 'webp',
      sizeBytes: outSize,
    },
  });
});

// ============ SAFE VIDEO UPLOAD (DIRECT MP4/WEBM/MOV) ============

const ALLOWED_VIDEO_MIME = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/ogg': 'ogv',
};

const uploadVideo = asyncHandler(async (req, res) => {
  const rawType = String(req.headers['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const ext = ALLOWED_VIDEO_MIME[rawType];
  if (!ext) {
    throw new ApiError(
      400,
      `Unsupported video type (${rawType || 'unknown'}). Allowed: MP4, WebM, MOV, OGG.`
    );
  }

  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw new ApiError(400, 'Video file data is required.');
  }

  if (req.body.length > 40 * 1024 * 1024) {
    throw new ApiError(400, 'Video must be smaller than 40 MB.');
  }

  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  const safeName = `v${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const fullPath = path.join(UPLOAD_ROOT, safeName);
  fs.writeFileSync(fullPath, req.body);

  res.status(201).json({
    success: true,
    data: {
      url: `/uploads/${safeName}`,
      filename: safeName,
    },
  });
});

// ============ REVIEWS & SOCIAL MEDIA MANAGEMENT ============

const listAdminReviews = asyncHandler(async (req, res) => {
  const reviews = await Review.find().sort({ createdAt: -1 }).lean();
  res.json({ success: true, count: reviews.length, data: reviews });
});

const createAdminReview = asyncHandler(async (req, res) => {
  const { productSlug, authorName, rating = 5, title = '', comment, deviceModel = 'iPhone 16 Pro', verified = true, photos = [] } = req.body;
  if (!productSlug || !authorName || !comment) {
    throw new ApiError(400, 'Product, author name, and comment are required.');
  }
  const product = await Product.findOne({ slug: String(productSlug).toLowerCase() });
  if (!product) throw new ApiError(404, 'Selected product not found.');

  const review = await Review.create({
    product: product._id,
    productSlug: product.slug,
    authorName: String(authorName).trim(),
    rating: Math.max(1, Math.min(5, Math.round(Number(rating) || 5))),
    title: String(title || '').trim(),
    comment: String(comment).trim(),
    deviceModel: String(deviceModel || product.compatibility?.[0] || 'iPhone 16 Pro').trim(),
    verified: Boolean(verified),
    isApproved: true,
    photos: Array.isArray(photos) ? photos.filter(Boolean) : [],
  });

  await recalcProductRating(product._id);
  res.status(201).json({ success: true, data: review });
});

const updateAdminReview = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) throw new ApiError(404, 'Review not found.');
  if (req.body.isApproved !== undefined) review.isApproved = Boolean(req.body.isApproved);
  if (req.body.verified !== undefined) review.verified = Boolean(req.body.verified);
  if (req.body.rating !== undefined) review.rating = Math.max(1, Math.min(5, Math.round(Number(req.body.rating))));
  if (req.body.title !== undefined) review.title = String(req.body.title).trim();
  if (req.body.comment !== undefined) review.comment = String(req.body.comment).trim();
  await review.save();
  await recalcProductRating(review.product);
  res.json({ success: true, data: review });
});

const deleteAdminReview = asyncHandler(async (req, res) => {
  const review = await Review.findByIdAndDelete(req.params.id);
  if (!review) throw new ApiError(404, 'Review not found.');
  await recalcProductRating(review.product);
  res.json({ success: true, message: 'Review deleted.' });
});

const listAdminMedia = asyncHandler(async (req, res) => {
  const items = await SocialMedia.find().sort({ order: 1, createdAt: -1 }).lean();
  res.json({ success: true, count: items.length, data: items });
});

// Resolve Instagram /share/ shortlinks into canonical /reel/<ID>/ URLs
const resolveInstagramShareUrl = async (rawUrl) => {
  const url = String(rawUrl || '').trim();
  if (!/instagram\.com\/share\//i.test(url)) return url;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
    });
    const finalUrl = resp.url || url;
    const match = finalUrl.match(/instagram\.com\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
    if (match && match[1]) {
      return `https://www.instagram.com/reel/${match[1]}/`;
    }
    return finalUrl;
  } catch {
    return url;
  } finally {
    clearTimeout(timer);
  }
};

// Download public MP4 stream from Instagram /embed/ page so cards truly autoplay + loop
// without expiring CDN tokens or iframe restrictions.
const cacheInstagramReelMedia = async (rawUrl, req) => {
  const match = String(rawUrl || '').match(/instagram\.com\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
  if (!match || !match[1]) return { streamUrl: '' };

  const id = match[1];
  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  const filename = `ig-${id}.mp4`;
  const fullPath = path.join(UPLOAD_ROOT, filename);
  const publicStreamUrl = `/uploads/${filename}`;

  // Reuse cached file if already saved
  if (fs.existsSync(fullPath) && fs.statSync(fullPath).size > 1024) {
    return { streamUrl: publicStreamUrl };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const embedResp = await fetch(`https://www.instagram.com/reel/${id}/embed/`, {
      signal: controller.signal,
    });
    if (!embedResp.ok) return { streamUrl: '' };
    const html = await embedResp.text();
    const re = /\\?"video_url\\?":\\?"(https:[^"]+?)(?:\\"|")/;
    const urlMatch = html.match(re);
    if (!urlMatch || !urlMatch[1]) return { streamUrl: '' };

    const videoCdnUrl = urlMatch[1]
      .replace(/\\\\\//g, '/')
      .replace(/\\\//g, '/')
      .replace(/\\u0026/g, '&')
      .replace(/\\$/, '');

    const dlResp = await fetch(videoCdnUrl, { signal: controller.signal });
    if (!dlResp.ok) return { streamUrl: '' };

    const contentType = String(dlResp.headers.get('content-type') || '').toLowerCase();
    const contentLength = Number(dlResp.headers.get('content-length') || 0);
    if (!contentType.startsWith('video/') || contentLength > 50 * 1024 * 1024) {
      return { streamUrl: '' };
    }

    const buffer = Buffer.from(await dlResp.arrayBuffer());
    if (buffer.length < 1024 || buffer.length > 50 * 1024 * 1024) {
      return { streamUrl: '' };
    }

    fs.writeFileSync(fullPath, buffer);
    return { streamUrl: publicStreamUrl };
  } catch (err) {
    console.warn(`Could not cache Instagram reel ${id}:`, err.message);
    return { streamUrl: '' };
  } finally {
    clearTimeout(timer);
  }
};

const createAdminMedia = asyncHandler(async (req, res) => {
  const {
    type = 'image',
    url,
    thumbnail = '',
    caption = '',
    authorHandle = '@iconstudio',
    platform = 'Instagram',
    productSlug = '',
    isActive = true,
    order = 0,
  } = req.body;

  if (!url || !String(url).trim()) {
    throw new ApiError(400, 'Please upload an image or provide a valid video URL.');
  }

  const normalizedType = type === 'video' ? 'video' : 'image';
  const finalUrl =
    normalizedType === 'video' ? await resolveInstagramShareUrl(url) : String(url).trim();

  let streamUrl = '';
  if (normalizedType === 'video' && /instagram\.com\/(?:p|reel|reels|tv)\//i.test(finalUrl)) {
    const cached = await cacheInstagramReelMedia(finalUrl, req);
    streamUrl = cached.streamUrl;
  }

  const item = await SocialMedia.create({
    type: normalizedType,
    url: finalUrl,
    streamUrl,
    thumbnail: String(thumbnail || '').trim(),
    caption: String(caption || '').trim(),
    authorHandle: String(authorHandle || '@iconstudio').trim(),
    platform,
    productSlug: String(productSlug || '').toLowerCase().trim(),
    isActive: Boolean(isActive),
    order: Number(order) || 0,
  });

  res.status(201).json({ success: true, data: item });
});

const updateAdminMedia = asyncHandler(async (req, res) => {
  const item = await SocialMedia.findById(req.params.id);
  if (!item) throw new ApiError(404, 'Media item not found.');
  const fields = ['type', 'url', 'thumbnail', 'caption', 'authorHandle', 'platform', 'isActive', 'order'];
  fields.forEach((f) => {
    if (req.body[f] !== undefined) item[f] = req.body[f];
  });
  if (req.body.productSlug !== undefined) {
    item.productSlug = String(req.body.productSlug || '').toLowerCase().trim();
  }
  if (item.type === 'video' && (req.body.url !== undefined || req.body.type !== undefined)) {
    item.url = await resolveInstagramShareUrl(item.url);
    if (/instagram\.com\/(?:p|reel|reels|tv)\//i.test(item.url)) {
      const cached = await cacheInstagramReelMedia(item.url, req);
      item.streamUrl = cached.streamUrl;
    } else {
      item.streamUrl = '';
    }
  } else if (item.type === 'image') {
    item.streamUrl = '';
  }
  await item.save();
  res.json({ success: true, data: item });
});

const deleteAdminMedia = asyncHandler(async (req, res) => {
  const item = await SocialMedia.findByIdAndDelete(req.params.id);
  if (!item) throw new ApiError(404, 'Media item not found.');
  res.json({ success: true, message: 'Media item deleted.' });
});

module.exports = {
  adminLogin,
  getAdminMe,
  changeAdminPassword,
  getDashboardStats,
  listAdminProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  listAdminCollections,
  createCollection,
  updateCollection,
  deleteCollection,
  listOffers,
  createOffer,
  updateOffer,
  deleteOffer,
  getSettings,
  updateSettings,
  listOrders,
  updateOrderStatus,
  resolveCancelRequest,
  resolveReturnRequest,
  getAdminAlerts,
  getPushPublicKey,
  subscribeAdminPush,
  unsubscribeAdminPush,
  sendTestAdminPush,
  listAdminCustomers,
  listSubscribers,
  deleteSubscriber,
  listAdminReviews,
  createAdminReview,
  updateAdminReview,
  deleteAdminReview,
  listAdminMedia,
  createAdminMedia,
  updateAdminMedia,
  deleteAdminMedia,
  uploadImage,
  uploadVideo,
};
