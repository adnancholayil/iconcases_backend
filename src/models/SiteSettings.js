const mongoose = require('mongoose');

const heroSlideSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    mode: { type: String, enum: ['split', 'full'], default: 'split' },
    eyebrow: { type: String, default: 'SIGNATURE SERIES' },
    headlineTop: { type: String, required: true },
    headlineBottomPrefix: { type: String, default: '' },
    headlineBottomItalic: { type: String, default: '' },
    ctaLabel: { type: String, default: 'Shop Now' },
    ctaHref: { type: String, default: '/shop' },
    leftImage: { type: String, default: '/uploads/hero-sage-leather.webp' },
    rightImage: { type: String, default: '/uploads/hero-tech-flatlay.webp' },
    image: { type: String, default: '/uploads/brand-showcase.webp' },
    isActive: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const promoPopupSlideSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    eyebrow: { type: String, default: 'NEW SEASON', trim: true },
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, default: '', trim: true },
    image: { type: String, default: '/uploads/f8f97e0a.webp', trim: true },
    ctaLabel: { type: String, default: 'Explore', trim: true },
    ctaHref: { type: String, default: '/shop', trim: true },
    isActive: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const siteSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      unique: true,
      default: 'default',
    },
    brandName: {
      type: String,
      default: 'icon',
      trim: true,
    },
    announcementEnabled: {
      type: Boolean,
      default: false,
    },
    announcementText: {
      type: String,
      default: 'Complimentary express shipping across India on orders above ₹1,999.',
    },
    newsletterHeadline: {
      type: String,
      default: 'Join the Icon dispatch for new releases and studio updates',
    },
    freeShippingThreshold: {
      type: Number,
      default: 1999,
    },
    business: {
      contactEmail: { type: String, default: 'iconcasesindia@gmail.com', trim: true },
      whatsappNumber: { type: String, default: '+917448739202', trim: true },
      instagramUrl: { type: String, default: 'https://www.instagram.com/iconcases.in/', trim: true },
      businessAddress: { type: String, default: 'India · Open 24×7 Online', trim: true },
      returnWindowDays: { type: Number, default: 3, min: 0, max: 60 },
      lowStockThreshold: { type: Number, default: 10, min: 1, max: 500 },
    },
    payments: {
      codEnabled: { type: Boolean, default: true },
      codFee: { type: Number, default: 150 },
      upiEnabled: { type: Boolean, default: true },
      upiId: { type: String, default: 'icon@upi', trim: true },
      upiPayeeName: { type: String, default: 'Icon Studio', trim: true },
      phonepeEnabled: { type: Boolean, default: true },
    },
    theme: {
      forest: { type: String, default: '#123123' },
      forestLight: { type: String, default: '#1b4733' },
      sage: { type: String, default: '#7c8769' },
      newsletterBg: { type: String, default: '#7b927a' },
      limepill: { type: String, default: '#e7f991' },
      cardBg: { type: String, default: '#f4f4f4' },
      saleBadge: { type: String, default: '#b94a3e' },
      bestBadge: { type: String, default: '#789278' },
    },
    heroSlides: {
      type: [heroSlideSchema],
      default: [],
    },
    promoPopup: {
      enabled: { type: Boolean, default: false },
      eyebrow: { type: String, default: 'NEW SEASON', trim: true },
      title: { type: String, default: 'Atelier Series — Everyday Carry', trim: true },
      subtitle: {
        type: String,
        default:
          'Hand-finished Italian leather and 600D aramid protection engineered for flagship devices.',
        trim: true,
      },
      image: { type: String, default: '/uploads/brand-showcase.webp', trim: true },
      ctaLabel: { type: String, default: 'Explore Cases', trim: true },
      ctaHref: { type: String, default: '/shop', trim: true },
      delaySeconds: { type: Number, default: 2 },
      frequency: { type: String, enum: ['session', 'always'], default: 'session' },
      updatedStamp: { type: String, default: '' },
      slides: { type: [promoPopupSlideSchema], default: [] },
    },
    pushKeys: {
      publicKey: { type: String, default: '', select: false },
      privateKey: { type: String, default: '', select: false },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SiteSettings', siteSettingsSchema);
