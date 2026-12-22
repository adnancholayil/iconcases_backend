const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Get all products with filters, search, and sorting
// @route   GET /api/products
// @access  Public
const getProducts = asyncHandler(async (req, res) => {
  const {
    category,
    collection,
    productType,
    search,
    bestSeller,
    newArrival,
    featured,
    onSale,
    sort = 'featured',
    limit,
  } = req.query;

  const filter = {};

  if (productType === 'accessory') {
    filter.productType = 'accessory';
  } else if (productType === 'case') {
    filter.productType = { $ne: 'accessory' };
  }

  if (category && category !== 'all') {
    filter.category = { $regex: `^${category}$`, $options: 'i' };
  }

  if (collection && collection !== 'all') {
    filter.collectionSlug = collection.toLowerCase();
  }

  if (bestSeller === 'true') {
    filter.isBestSeller = true;
  }

  if (newArrival === 'true') {
    filter.isNewArrival = true;
  }

  if (featured === 'true') {
    filter.isFeatured = true;
  }

  if (onSale === 'true') {
    filter.compareAtPrice = { $ne: null };
  }

  if (search && search.trim()) {
    const safeRegex = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: safeRegex, $options: 'i' } },
      { category: { $regex: safeRegex, $options: 'i' } },
      { collectionSlug: { $regex: safeRegex, $options: 'i' } },
      { shortDescription: { $regex: safeRegex, $options: 'i' } },
    ];
  }

  let sortOption = { displayOrder: 1, isFeatured: -1, createdAt: 1 };
  if (sort === 'price-asc') sortOption = { price: 1 };
  if (sort === 'price-desc') sortOption = { price: -1 };
  if (sort === 'newest') sortOption = { createdAt: -1 };
  if (sort === 'rating') sortOption = { rating: -1, reviewCount: -1 };
  if (sort === 'name') sortOption = { name: 1 };

  let query = Product.find(filter).populate('collectionRef', 'name slug').sort(sortOption);
  if (limit) {
    query = query.limit(Math.min(Number(limit) || 20, 100));
  }

  const products = await query.lean();

  res.json({
    success: true,
    count: products.length,
    data: products,
  });
});

// @desc    Get single product by slug (or ID)
// @route   GET /api/products/:slug
// @access  Public
const getProductBySlug = asyncHandler(async (req, res) => {
  const { slug } = req.params;
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);

  const product = isObjectId
    ? await Product.findById(slug).populate('collectionRef', 'name slug description').lean()
    : await Product.findOne({ slug: slug.toLowerCase() }).populate('collectionRef', 'name slug description').lean();

  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  const relatedFilter = { _id: { $ne: product._id } };
  if (product.productType === 'accessory') {
    relatedFilter.productType = 'accessory';
  } else {
    relatedFilter.productType = { $ne: 'accessory' };
  }

  const related = await Product.find(relatedFilter)
    .sort({ displayOrder: 1 })
    .limit(4)
    .select('name slug productType category price compareAtPrice badge image variants shortDescription rating reviewCount compatibility')
    .lean();

  res.json({
    success: true,
    data: product,
    related,
  });
});

module.exports = { getProducts, getProductBySlug };
