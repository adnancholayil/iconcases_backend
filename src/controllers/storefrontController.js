const SiteSettings = require('../models/SiteSettings');
const Offer = require('../models/Offer');
const CustomerLead = require('../models/CustomerLead');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getNormalizedPopupSlides } = require('../config/defaultPopupSlides');

// @desc    Public storefront configuration (theme, brand, announcement, active hero slides)
// @route   GET /api/storefront/config
// @access  Public
const getStorefrontConfig = asyncHandler(async (req, res) => {
  const settings = await SiteSettings.findOne({ key: 'default' }).lean();
  const activeSlides = (settings?.heroSlides || [])
    .filter((s) => s.isActive !== false)
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  res.json({
    success: true,
    data: {
      brandName: settings?.brandName || 'icon',
      announcementEnabled: Boolean(settings?.announcementEnabled),
      announcementText: settings?.announcementText || '',
      newsletterHeadline:
        settings?.newsletterHeadline ||
        'Join the Icon dispatch for new releases and studio updates',
      freeShippingThreshold: settings?.freeShippingThreshold ?? 1999,
      business: {
        contactEmail:
          settings?.business?.contactEmail ||
          process.env.CONTACT_EMAIL ||
          'iconcasesindia@gmail.com',
        whatsappNumber:
          settings?.business?.whatsappNumber ||
          process.env.WHATSAPP_NUMBER ||
          '+917448739202',
        instagramUrl:
          settings?.business?.instagramUrl ||
          process.env.INSTAGRAM_URL ||
          'https://www.instagram.com/iconcases.in/',
        businessAddress:
          settings?.business?.businessAddress ||
          process.env.BUSINESS_ADDRESS ||
          'India · Open 24×7 Online',
        returnWindowDays:
          typeof settings?.business?.returnWindowDays === 'number'
            ? settings.business.returnWindowDays
            : 3,
        lowStockThreshold:
          typeof settings?.business?.lowStockThreshold === 'number'
            ? settings.business.lowStockThreshold
            : 10,
      },
      payments: {
        codEnabled: settings?.payments?.codEnabled !== false,
        codFee:
          typeof settings?.payments?.codFee === 'number'
            ? settings.payments.codFee
            : 150,
        upiEnabled: settings?.payments?.upiEnabled !== false,
        upiId: settings?.payments?.upiId || 'icon@upi',
        upiPayeeName: settings?.payments?.upiPayeeName || 'Icon Studio',
        phonepeEnabled: settings?.payments?.phonepeEnabled !== false,
      },
      theme: settings?.theme || {
        forest: '#123123',
        forestLight: '#1b4733',
        sage: '#7c8769',
        newsletterBg: '#7b927a',
        limepill: '#e7f991',
        cardBg: '#f4f4f4',
        saleBadge: '#b94a3e',
        bestBadge: '#789278',
      },
      heroSlides: activeSlides,
      promoPopup: (() => {
        const allSlides = getNormalizedPopupSlides(settings?.promoPopup);
        const activePopupSlides = allSlides.filter((s) => s.isActive !== false);
        const lead = activePopupSlides[0] || allSlides[0];
        return {
          enabled: Boolean(settings?.promoPopup?.enabled),
          eyebrow: lead?.eyebrow || settings?.promoPopup?.eyebrow || 'NEW SEASON',
          title: lead?.title || settings?.promoPopup?.title || 'Atelier Series — Everyday Carry',
          subtitle:
            lead?.subtitle ||
            settings?.promoPopup?.subtitle ||
            'Hand-finished Italian leather and N52 MagSafe protection engineered for flagship devices.',
          image: lead?.image || settings?.promoPopup?.image || '/uploads/f8f97e0a.webp',
          ctaLabel: lead?.ctaLabel || settings?.promoPopup?.ctaLabel || 'Explore Cases',
          ctaHref: lead?.ctaHref || settings?.promoPopup?.ctaHref || '/shop',
          delaySeconds:
            typeof settings?.promoPopup?.delaySeconds === 'number'
              ? settings.promoPopup.delaySeconds
              : 2,
          frequency: settings?.promoPopup?.frequency === 'always' ? 'always' : 'session',
          updatedStamp: settings?.promoPopup?.updatedStamp || '',
          slides: activePopupSlides,
        };
      })(),
    },
  });
});

// @desc    Validate promo code against MongoDB offers
// @route   POST /api/storefront/offers/validate
// @access  Public
const validateOffer = asyncHandler(async (req, res) => {
  const { code, subtotal = 0 } = req.body;
  if (!code || !String(code).trim()) {
    throw new ApiError(400, 'Please enter a promo code.');
  }

  const normalized = String(code).trim().toUpperCase();
  const offer = await Offer.findOne({ code: normalized });

  if (!offer || !offer.isActive) {
    throw new ApiError(404, 'This promo code is invalid or no longer active.');
  }

  if (offer.expiresAt && new Date(offer.expiresAt) < new Date()) {
    throw new ApiError(400, 'This promo code has expired.');
  }

  const numericSubtotal = Number(subtotal) || 0;
  if (offer.minOrderAmount > 0 && numericSubtotal < offer.minOrderAmount) {
    throw new ApiError(
      400,
      `Minimum order of ₹${offer.minOrderAmount.toLocaleString('en-IN')} required for ${offer.code}.`
    );
  }

  const discountAmount =
    offer.discountType === 'percent'
      ? Number(((numericSubtotal * offer.discountValue) / 100).toFixed(2))
      : Number(Math.min(numericSubtotal, offer.discountValue).toFixed(2));

  res.json({
    success: true,
    data: {
      code: offer.code,
      title: offer.title,
      discountType: offer.discountType,
      discountValue: offer.discountValue,
      minOrderAmount: offer.minOrderAmount,
      discountAmount,
    },
  });
});

// @desc    Save/update customer mobile number session (no OTP) for faster checkout & admin reconnect
// @route   POST /api/storefront/customer-session
// @access  Public
const syncCustomerSession = asyncHandler(async (req, res) => {
  const rawDigits = String(req.body?.phone || '').replace(/\D/g, '');
  const phone =
    rawDigits.length === 12 && rawDigits.startsWith('91')
      ? rawDigits.slice(2)
      : rawDigits.length === 11 && rawDigits.startsWith('0')
        ? rawDigits.slice(1)
        : rawDigits.slice(-10);

  if (!/^[6-9]\d{9}$/.test(phone)) {
    throw new ApiError(400, 'Valid 10-digit Indian mobile number is required.');
  }

  const sessionId = String(
    req.headers['x-session-id'] || req.body?.sessionId || ''
  )
    .trim()
    .slice(0, 80);
  const allowedSources = ['bag', 'buy', 'favorite', 'checkout'];
  const source = allowedSources.includes(req.body?.source)
    ? req.body.source
    : 'bag';

  const updateFields = {
    lastActiveAt: new Date(),
    source,
  };
  if (sessionId) updateFields.sessionId = sessionId;
  if (req.body?.lastProductName) {
    updateFields.lastProductName = String(req.body.lastProductName).trim().slice(0, 120);
  }
  if (req.body?.lastProductSlug) {
    updateFields.lastProductSlug = String(req.body.lastProductSlug).trim().slice(0, 120);
  }
  if (typeof req.body?.wishlistCount === 'number') {
    updateFields.wishlistCount = Math.max(0, Math.round(req.body.wishlistCount));
  }

  const doc = await CustomerLead.findOneAndUpdate(
    { phone },
    { $set: updateFields, $setOnInsert: { phone } },
    { upsert: true, new: true }
  );

  res.json({ success: true, data: { phone: doc.phone } });
});

// Simple in-memory cache for India Post pincode lookups
const pincodeCache = new Map();

// @desc    Lookup Indian pincode for checkout auto-fill
// @route   GET /api/storefront/pincode/:pin
// @access  Public
const lookupPincode = asyncHandler(async (req, res) => {
  const pin = String(req.params.pin || '').replace(/\D/g, '');
  if (pin.length !== 6) {
    throw new ApiError(400, 'Please enter a valid 6-digit Indian pincode.');
  }

  const cached = pincodeCache.get(pin);
  if (cached && cached.expiresAt > Date.now()) {
    return res.json({ success: true, data: cached.data });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
      signal: controller.signal,
    });
    const json = await response.json();
    const record = Array.isArray(json) ? json[0] : null;
    if (
      !record ||
      record.Status !== 'Success' ||
      !Array.isArray(record.PostOffice) ||
      record.PostOffice.length === 0
    ) {
      throw new ApiError(404, `No postal area found for pincode ${pin}.`);
    }

    const offices = record.PostOffice;
    const primary = offices[0];
    const areas = [...new Set(offices.map((o) => o.Name).filter(Boolean))].slice(0, 8);
    const data = {
      pincode: pin,
      city: primary.District || primary.Block || primary.Name || '',
      block: primary.Block && primary.Block !== 'NA' ? primary.Block : '',
      district: primary.District || '',
      state: primary.State || '',
      country: primary.Country || 'India',
      areas,
      serviceable: offices.some((o) => o.DeliveryStatus === 'Delivery') || true,
    };

    pincodeCache.set(pin, { data, expiresAt: Date.now() + 24 * 60 * 60 * 1000 });
    return res.json({ success: true, data });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(502, 'Could not verify pincode right now. Please enter city manually.');
  } finally {
    clearTimeout(timeout);
  }
});

module.exports = { getStorefrontConfig, validateOffer, lookupPincode, syncCustomerSession };
