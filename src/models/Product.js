const mongoose = require('mongoose');

const materialSpecSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    value: { type: String, required: true },
    purpose: { type: String, required: true },
  },
  { _id: false }
);

const variantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    colorHex: { type: String, default: '#123123' },
    image: { type: String, required: true },
    gallery: { type: [String], default: [] },
    deviceImages: { type: mongoose.Schema.Types.Mixed, default: {} },
    price: { type: Number, default: null },
    countInStock: { type: Number, default: 25 },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    sku: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    productType: {
      type: String,
      enum: ['case', 'accessory'],
      default: 'case',
      index: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    collectionRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Collection',
    },
    collectionSlug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    price: {
      type: Number,
      required: [true, 'Product price is required'],
      min: 0,
    },
    costPrice: {
      type: Number,
      default: 0,
      min: 0,
      select: false,
    },
    compareAtPrice: {
      type: Number,
      default: null,
    },
    badge: {
      type: String,
      enum: ['Sale', 'Best Sellers', 'New', null],
      default: null,
    },
    shortDescription: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    image: {
      type: String,
      required: true,
    },
    gallery: {
      type: [String],
      default: [],
    },
    variants: {
      type: [variantSchema],
      default: [],
    },
    benefits: {
      type: [String],
      default: [],
    },
    materials: {
      type: [materialSpecSchema],
      default: [],
    },
    compatibility: {
      type: [String],
      default: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 16', 'iPhone 15 Pro'],
    },
    deviceImages: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    dropRating: {
      type: String,
      default: '10 ft / 3.0 m drop tested',
    },
    thickness: {
      type: String,
      default: '1.6 mm slim profile',
    },
    specLabel: {
      type: String,
      default: '',
      trim: true,
    },
    magsafe: {
      type: Boolean,
      default: true,
    },
    countInStock: {
      type: Number,
      required: true,
      default: 50,
    },
    rating: {
      type: Number,
      default: 4.8,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
    },
    isBestSeller: {
      type: Boolean,
      default: false,
    },
    isNewArrival: {
      type: Boolean,
      default: false,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    displayOrder: {
      type: Number,
      default: 99,
    },
  },
  { timestamps: true }
);

productSchema.index({ name: 'text', shortDescription: 'text', category: 'text' });

module.exports = mongoose.model('Product', productSchema);
