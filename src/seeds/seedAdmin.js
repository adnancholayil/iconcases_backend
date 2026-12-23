const dotenv = require('dotenv');
dotenv.config();

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Offer = require('../models/Offer');
const SiteSettings = require('../models/SiteSettings');

const defaultHeroSlides = [
  {
    id: 'slide-1',
    mode: 'split',
    eyebrow: 'SIGNATURE SERIES',
    headlineTop: 'Precision crafted',
    headlineBottomPrefix: 'for ',
    headlineBottomItalic: 'everyday carry.',
    ctaLabel: 'Shop Now',
    ctaHref: '/shop',
    leftImage: '/uploads/hero-sage-leather.webp',
    rightImage: '/uploads/hero-tech-flatlay.webp',
    image: '/uploads/brand-showcase.webp',
    isActive: true,
    order: 1,
  },
  {
    id: 'slide-2',
    mode: 'full',
    eyebrow: 'MAGSAFE ENGINEERING',
    headlineTop: 'Ultra-slim armor',
    headlineBottomPrefix: 'with ',
    headlineBottomItalic: 'zero bulk.',
    ctaLabel: 'Explore MagSafe',
    ctaHref: '/collections/magsafe',
    leftImage: '/uploads/hero-magsafe-wide.webp',
    rightImage: '/uploads/hero-tech-flatlay.webp',
    image: '/uploads/hero-magsafe-wide.webp',
    isActive: true,
    order: 2,
  },
  {
    id: 'slide-3',
    mode: 'split',
    eyebrow: 'ATELIER LEATHER',
    headlineTop: 'Tactile comfort',
    headlineBottomPrefix: 'built ',
    headlineBottomItalic: 'to endure.',
    ctaLabel: 'View Leather',
    ctaHref: '/collections/leather',
    leftImage: '/uploads/hero-leather-duo.webp',
    rightImage: '/uploads/hero-aramid-macro.webp',
    image: '/uploads/brand-showcase.webp',
    isActive: true,
    order: 3,
  },
];

const defaultOffers = [
  {
    code: 'ICON15',
    title: 'First Order 15% Off',
    description: 'Enjoy 15% off your entire cart on your first Icon order.',
    discountType: 'percent',
    discountValue: 15,
    minOrderAmount: 0,
    isActive: true,
    showBanner: true,
  },
  {
    code: 'WELCOME10',
    title: 'Welcome 10% Savings',
    description: '10% off any MagSafe, Leather, or Armor case order.',
    discountType: 'percent',
    discountValue: 10,
    minOrderAmount: 0,
    isActive: true,
    showBanner: false,
  },
  {
    code: 'BUNDLE20',
    title: '$20 Off Orders Over $120',
    description: 'Take $20 off when you pick two or more premium cases.',
    discountType: 'fixed',
    discountValue: 20,
    minOrderAmount: 120,
    isActive: true,
    showBanner: false,
  },
];

const seedAdminAndSettings = async () => {
  try {
    await connectDB();

    const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
    const adminPassword = process.env.ADMIN_PASSWORD || '';
    if (!adminEmail || !adminPassword) {
      throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env before running seedAdmin.');
    }

    let admin = await User.findOne({ email: adminEmail }).select('+password');
    if (!admin) {
      admin = await User.create({
        name: 'Adnan Admin',
        email: adminEmail,
        password: adminPassword,
        role: 'admin',
      });
      console.log(`Created admin account: ${adminEmail}`);
    } else if (admin.role !== 'admin') {
      admin.role = 'admin';
      await admin.save();
      console.log(`Elevated existing account to admin: ${adminEmail}`);
    } else {
      console.log(`Admin account already exists: ${adminEmail}`);
    }

    // Seed SiteSettings if missing
    const existingSettings = await SiteSettings.findOne({ key: 'default' });
    if (!existingSettings) {
      await SiteSettings.create({
        key: 'default',
        heroSlides: defaultHeroSlides,
      });
      console.log('Seeded default SiteSettings & hero slides.');
    }

    // Seed Offers if missing
    for (const offer of defaultOffers) {
      const exists = await Offer.findOne({ code: offer.code });
      if (!exists) {
        await Offer.create(offer);
      }
    }
    console.log('Offers verified/seeded.');

    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error('Admin seed failed:', error);
    process.exit(1);
  }
};

seedAdminAndSettings();
