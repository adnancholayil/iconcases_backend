const Collection = require('../models/Collection');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Get all collections
// @route   GET /api/collections
// @access  Public
const getCollections = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.featured === 'true') {
    filter.featured = true;
  }
  const collections = await Collection.find(filter).sort({ order: 1, createdAt: 1 });

  res.json({
    success: true,
    count: collections.length,
    data: collections,
  });
});

// @desc    Get single collection with its products
// @route   GET /api/collections/:slug
// @access  Public
const getCollectionBySlug = asyncHandler(async (req, res) => {
  const collection = await Collection.findOne({ slug: req.params.slug.toLowerCase() });
  if (!collection) {
    throw new ApiError(404, 'Collection not found');
  }

  const products = await Product.find({ collectionSlug: collection.slug }).sort({
    isBestSeller: -1,
    createdAt: -1,
  });

  res.json({
    success: true,
    data: {
      collection,
      products,
    },
  });
});

module.exports = { getCollections, getCollectionBySlug };
