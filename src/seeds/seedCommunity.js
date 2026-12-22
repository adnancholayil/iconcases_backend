const dotenv = require('dotenv');
dotenv.config();

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Product = require('../models/Product');
const Review = require('../models/Review');
const SocialMedia = require('../models/SocialMedia');

const seedCommunity = async () => {
  try {
    await connectDB();

    const products = await Product.find().lean();
    if (products.length === 0) {
      console.log('No products found to attach community reviews.');
      process.exit(0);
    }

    const existingReviews = await Review.countDocuments();
    if (existingReviews === 0) {
      const sampleTemplates = [
        {
          authorName: 'Rohan Menon',
          rating: 5,
          title: 'Feels way above its price point',
          comment:
            'The tactile grip and raised camera bezel feel genuinely premium. Snaps straight onto my MagSafe car mount without slipping even over rough roads.',
          deviceModel: 'iPhone 16 Pro Max',
        },
        {
          authorName: 'Ananya Krishnan',
          rating: 5,
          title: 'Minimal, clean, zero dust magnet',
          comment:
            'Finally a matte case that slides cleanly into denim pockets and stays spotless. The button click feedback is crisp.',
          deviceModel: 'iPhone 16 Pro',
        },
        {
          authorName: 'Kabir Sharma',
          rating: 4,
          title: 'Slim profile with solid protection',
          comment:
            'Dropped my phone on tiled flooring from waist height on day three—not a single mark on the frame or lenses.',
          deviceModel: 'iPhone 15 Pro',
        },
      ];

      const toInsert = [];
      for (const product of products.slice(0, 6)) {
        for (const tpl of sampleTemplates) {
          toInsert.push({
            product: product._id,
            productSlug: product.slug,
            ...tpl,
            verified: true,
            isApproved: true,
          });
        }
      }
      // Also attach to any user-created products
      for (const product of products.slice(6)) {
        toInsert.push({
          product: product._id,
          productSlug: product.slug,
          authorName: 'Dev Patel',
          rating: 5,
          title: 'Clean finish & tight MagSafe hold',
          comment:
            'Fits snugly with zero flex around the rails. Shipping arrived quickly and packaging felt thoughtfully designed.',
          deviceModel: product.compatibility?.[0] || 'iPhone 16 Pro',
          verified: true,
          isApproved: true,
        });
      }

      await Review.insertMany(toInsert);
      console.log(`Seeded ${toInsert.length} realistic product reviews.`);
    } else {
      console.log(`Reviews already present (${existingReviews}).`);
    }

    const existingMedia = await SocialMedia.countDocuments();
    if (existingMedia === 0) {
      const mediaSeeds = [
        {
          type: 'image',
          url: '/images/cases/hero-duo.svg',
          caption: 'Morning desk carry — Slate & Cream MagSafe editions.',
          authorHandle: '@arjun.carry',
          platform: 'Instagram',
          productSlug: '',
          isActive: true,
          order: 1,
        },
        {
          type: 'image',
          url: '/images/cases/col-leather.svg',
          caption: 'Three months of rich patina on full-grain Italian leather.',
          authorHandle: '@meera.minimal',
          platform: 'Customer',
          productSlug: '',
          isActive: true,
          order: 2,
        },
        {
          type: 'image',
          url: '/images/cases/col-magsafe.svg',
          caption: 'Precision-aligned N52 ring lock for instant Qi2 charging.',
          authorHandle: '@iconstudio',
          platform: 'Studio',
          productSlug: '',
          isActive: true,
          order: 3,
        },
        {
          type: 'image',
          url: '/images/cases/col-armor.svg',
          caption: '600D aramid weave up close — feather thin, armor strong.',
          authorHandle: '@vikram.tech',
          platform: 'Instagram',
          productSlug: '',
          isActive: true,
          order: 4,
        },
      ];
      await SocialMedia.insertMany(mediaSeeds);
      console.log(`Seeded ${mediaSeeds.length} community showcase items.`);
    } else {
      console.log(`Social media already present (${existingMedia}).`);
    }

    await mongoose.connection.close();
    process.exit(0);
  } catch (err) {
    console.error('Community seed failed:', err);
    process.exit(1);
  }
};

seedCommunity();
