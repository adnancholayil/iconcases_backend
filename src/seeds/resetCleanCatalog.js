const dotenv = require('dotenv');
dotenv.config();

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Collection = require('../models/Collection');
const Product = require('../models/Product');
const Review = require('../models/Review');
const SocialMedia = require('../models/SocialMedia');
const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Newsletter = require('../models/Newsletter');
const OtpChallenge = require('../models/OtpChallenge');

const COLLECTIONS = [
  {
    name: 'Leather',
    slug: 'leather',
    eyebrow: 'ATELIER SERIES',
    description: 'Full-grain vegetable-tanned Italian leather engineered to patina with every carry.',
    image: '/images/cases/col-leather.svg',
    featured: true,
    order: 1,
  },
  {
    name: 'MagSafe',
    slug: 'magsafe',
    eyebrow: 'MAGNETIC LOCK',
    description: 'Precision N52 neodymium magnetic alignment wrapped in silky anti-smudge armor.',
    image: '/images/cases/col-magsafe.svg',
    featured: true,
    order: 2,
  },
  {
    name: 'Armor',
    slug: 'armor',
    eyebrow: 'ARAMID FIBER',
    description: 'Aerospace-grade 600D woven aramid shells with raised sapphire lens bezels.',
    image: '/images/cases/col-armor.svg',
    featured: true,
    order: 3,
  },
  {
    name: 'Clear & Bio',
    slug: 'clear-bio',
    eyebrow: 'MINIMALIST',
    description: 'UV-stabilized anti-yellow clear polycarbonate and plant-based bio-polymer shells.',
    image: '/images/cases/case-frosted-mint.svg',
    featured: false,
    order: 4,
  },
  {
    name: 'Accessories',
    slug: 'accessories',
    eyebrow: 'GADGETS & TECH',
    description: 'Smart watches, titanium smart rings, magnetic power banks, ANC audio, and GaN chargers.',
    image: '/images/accessories/smart-watch.svg',
    featured: false,
    order: 5,
  },
];

const CASES = [
  {
    name: 'Atelier Sage Leather Case',
    slug: 'atelier-sage-leather-case',
    sku: 'CVR-LTH-101',
    productType: 'case',
    category: 'Leather',
    collectionSlug: 'leather',
    price: 2499,
    compareAtPrice: 3199,
    badge: 'Sale',
    shortDescription: 'Full-grain Italian leather wrapped over an anodized aluminum lens plateau with N52 MagSafe.',
    description:
      'Hand-wrapped in top-grain vegetable-tanned Italian calfskin that develops a rich natural patina over time. Lined internally with soft Japanese suede microfiber, paired with precision-milled anodized aluminum buttons and a 1.4 mm raised display bezel.',
    image: '/images/cases/case-atelier-sage.svg',
    gallery: [
      '/images/cases/case-atelier-sage.svg',
      '/images/cases/case-espresso-saddle.svg',
      '/images/cases/case-sandstone-cream.svg',
    ],
    variants: [
      {
        name: 'Sage Olive',
        colorHex: '#63785a',
        image: '/images/cases/case-atelier-sage.svg',
        gallery: ['/images/cases/case-atelier-sage.svg', '/images/cases/hero-duo.svg'],
        countInStock: 28,
      },
      {
        name: 'Espresso Saddle',
        colorHex: '#5a3a29',
        image: '/images/cases/case-espresso-saddle.svg',
        gallery: ['/images/cases/case-espresso-saddle.svg', '/images/cases/hero-duo.svg'],
        countInStock: 22,
      },
      {
        name: 'Sandstone Cream',
        colorHex: '#d7cebe',
        image: '/images/cases/case-sandstone-cream.svg',
        gallery: ['/images/cases/case-sandstone-cream.svg', '/images/cases/hero-duo.svg'],
        countInStock: 18,
      },
    ],
    benefits: [
      'Full-grain Italian vegetable-tanned leather',
      'Machined aluminum camera ring & tactile buttons',
      'N52 neodymium MagSafe lock (38 magnets)',
      'Plush suede microfiber interior lining',
    ],
    materials: [
      { name: 'Exterior Hide', value: 'Italian Full-Grain', purpose: 'Supple grip & natural patina' },
      { name: 'Frame Core', value: 'Impact Polycarbonate', purpose: '10 ft shock dispersion' },
      { name: 'Magnet Array', value: 'N52 Neodymium (38x)', purpose: 'Snap-solid MagSafe hold' },
    ],
    compatibility: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 16', 'iPhone 15 Pro', 'iPhone 15 Pro Max', 'Galaxy S25 Ultra'],
    dropRating: '10 ft / 3.0 m drop tested',
    thickness: '1.8 mm slim profile',
    magsafe: true,
    countInStock: 68,
    rating: 4.9,
    reviewCount: 2,
    isBestSeller: true,
    isNewArrival: false,
    isFeatured: true,
    displayOrder: 1,
  },
  {
    name: 'Forest Ombre MagSafe Case',
    slug: 'forest-ombre-magsafe',
    sku: 'CVR-MAG-202',
    productType: 'case',
    category: 'MagSafe',
    collectionSlug: 'magsafe',
    price: 1899,
    compareAtPrice: null,
    badge: 'Best Sellers',
    shortDescription: 'Silky matte gradient armor with reinforced air-pocket corners and ultra-strong MagSafe ring.',
    description:
      'Built for daily carry with a soft-touch anti-fingerprint matte finish that glides effortlessly in and out of pockets. Shock-absorbing TPU air-cushions at all four corners meet a rigid matte backplate for slim yet confident drop protection.',
    image: '/images/cases/case-forest-ombre.svg',
    gallery: [
      '/images/cases/case-forest-ombre.svg',
      '/images/cases/case-glacier-slate.svg',
      '/images/cases/case-botanical-bio.svg',
    ],
    variants: [
      {
        name: 'Forest Ombre',
        colorHex: '#254a36',
        image: '/images/cases/case-forest-ombre.svg',
        gallery: ['/images/cases/case-forest-ombre.svg', '/images/cases/col-magsafe.svg'],
        countInStock: 36,
      },
      {
        name: 'Glacier Slate',
        colorHex: '#8faab8',
        image: '/images/cases/case-glacier-slate.svg',
        gallery: ['/images/cases/case-glacier-slate.svg', '/images/cases/col-magsafe.svg'],
        countInStock: 30,
      },
    ],
    benefits: [
      'Anti-fingerprint silky matte gradient coating',
      'Four-corner AirShield drop absorption',
      'Integrated N52 magnetic alignment array',
      '1.4 mm raised display & lens lips',
    ],
    materials: [
      { name: 'Backplate', value: 'Matte Polycarbonate', purpose: 'Zero flex & scratch resistance' },
      { name: 'Bumper Rails', value: 'Soft-Touch TPU', purpose: 'Secure grip & shock rebound' },
      { name: 'Camera Lip', value: '1.5 mm Beveled Ring', purpose: 'Sapphire lens protection' },
    ],
    compatibility: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 16', 'iPhone 15 Pro', 'Galaxy S24 Ultra', 'Pixel 9 Pro'],
    dropRating: '12 ft / 3.6 m drop tested',
    thickness: '1.6 mm slim profile',
    magsafe: true,
    countInStock: 66,
    rating: 4.8,
    reviewCount: 2,
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
    displayOrder: 2,
  },
  {
    name: 'Obsidian 600D Aramid Armor',
    slug: 'obsidian-600d-aramid-armor',
    sku: 'CVR-ARM-303',
    productType: 'case',
    category: 'Armor',
    collectionSlug: 'armor',
    price: 3499,
    compareAtPrice: 4199,
    badge: 'New',
    shortDescription: 'Featherlight 0.95 mm aerospace 600D aramid weave with precision-chamfered camera armor.',
    description:
      'Molded under vacuum pressure from authentic 600D aramid fiber — five times stronger than steel at a fraction of the weight. Zero signal interference, crisp naked-phone feel, and ultra-grippy woven carbon texture.',
    image: '/images/cases/case-obsidian-aramid.svg',
    gallery: [
      '/images/cases/case-obsidian-aramid.svg',
      '/images/cases/col-armor.svg',
    ],
    variants: [
      {
        name: 'Obsidian Carbon',
        colorHex: '#181c1a',
        image: '/images/cases/case-obsidian-aramid.svg',
        gallery: ['/images/cases/case-obsidian-aramid.svg', '/images/cases/col-armor.svg'],
        countInStock: 25,
      },
      {
        name: 'Botanical Green',
        colorHex: '#35533e',
        image: '/images/cases/case-botanical-bio.svg',
        gallery: ['/images/cases/case-botanical-bio.svg', '/images/cases/col-armor.svg'],
        countInStock: 20,
      },
    ],
    benefits: [
      'Genuine 600D aerospace aramid fiber weave',
      'Ultra-thin 0.95 mm, weighs only 19 grams',
      'Zero Wi-Fi, 5G, or wireless charging interference',
      'CNC chamfered anodized camera frame',
    ],
    materials: [
      { name: 'Shell', value: '600D Aramid Fiber', purpose: 'Extreme strength at minimal mass' },
      { name: 'Camera Frame', value: '6061 Aluminum', purpose: 'Impact-proof lens shield' },
      { name: 'Finish', value: '3D Micro-Weave Matte', purpose: 'Tactile no-slip grip' },
    ],
    compatibility: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 15 Pro', 'iPhone 15 Pro Max', 'Galaxy S25 Ultra'],
    dropRating: '8 ft / 2.4 m drop tested',
    thickness: '0.95 mm ultra-thin',
    magsafe: true,
    countInStock: 45,
    rating: 4.9,
    reviewCount: 2,
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
    displayOrder: 3,
  },
  {
    name: 'Frosted Mint Clear Case',
    slug: 'frosted-mint-clear-case',
    sku: 'CVR-CLR-404',
    productType: 'case',
    category: 'Clear',
    collectionSlug: 'clear-bio',
    price: 1599,
    compareAtPrice: null,
    badge: 'Best Sellers',
    shortDescription: 'UV-stabilized anti-yellow frosted shell that lets your titanium finish shine cleanly.',
    description:
      'Engineered with German Bayer anti-yellowing polycarbonate coated in a subtle mint-frosted satin layer that resists oils, smudges, and yellowing for years. Equipped with crisp responsive button caps and full MagSafe power.',
    image: '/images/cases/case-frosted-mint.svg',
    gallery: [
      '/images/cases/case-frosted-mint.svg',
      '/images/cases/case-sandstone-cream.svg',
    ],
    variants: [
      {
        name: 'Frosted Mint',
        colorHex: '#cfe0d4',
        image: '/images/cases/case-frosted-mint.svg',
        gallery: ['/images/cases/case-frosted-mint.svg'],
        countInStock: 40,
      },
      {
        name: 'Sandstone Tint',
        colorHex: '#dfd8cb',
        image: '/images/cases/case-sandstone-cream.svg',
        gallery: ['/images/cases/case-sandstone-cream.svg'],
        countInStock: 25,
      },
    ],
    benefits: [
      'German anti-yellowing Bayer polymer',
      'Smudge-free frosted satin translucent back',
      'Responsive independent clicky buttons',
      'Full 15W MagSafe wireless charging pass-through',
    ],
    materials: [
      { name: 'Back', value: 'UV Frosted Polycarbonate', purpose: 'Zero yellowing clarity' },
      { name: 'Bumper', value: 'Crystal TPE', purpose: 'Cushions everyday drops' },
      { name: 'Magnets', value: 'Flush N52 Ring', purpose: 'Minimal clean silhouette' },
    ],
    compatibility: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 16', 'iPhone 15', 'iPhone 15 Pro', 'Pixel 9 Pro'],
    dropRating: '10 ft / 3.0 m drop tested',
    thickness: '1.4 mm slim profile',
    magsafe: true,
    countInStock: 65,
    rating: 4.8,
    reviewCount: 2,
    isBestSeller: true,
    isNewArrival: false,
    isFeatured: true,
    displayOrder: 4,
  },
  {
    name: 'Botanical Bio-Flex Case',
    slug: 'botanical-bio-flex-case',
    sku: 'CVR-BIO-505',
    productType: 'case',
    category: 'Bio-Flex',
    collectionSlug: 'clear-bio',
    price: 1799,
    compareAtPrice: 2199,
    badge: 'Sale',
    shortDescription: 'Plant-derived shock-absorbing shell with velvety grip and crisp minimalist finish.',
    description:
      'Formulated from wheat-straw bio-elastomers blended for high-rebound shock protection without plastic shine. Soft in hand, pocket-friendly, washable, and backed by full MagSafe magnetic lock.',
    image: '/images/cases/case-botanical-bio.svg',
    gallery: [
      '/images/cases/case-botanical-bio.svg',
      '/images/cases/case-atelier-sage.svg',
    ],
    variants: [
      {
        name: 'Botanical Moss',
        colorHex: '#41634c',
        image: '/images/cases/case-botanical-bio.svg',
        gallery: ['/images/cases/case-botanical-bio.svg'],
        countInStock: 30,
      },
      {
        name: 'Glacier Blue',
        colorHex: '#92aab8',
        image: '/images/cases/case-glacier-slate.svg',
        gallery: ['/images/cases/case-glacier-slate.svg'],
        countInStock: 24,
      },
    ],
    benefits: [
      'Biodegradable wheat-straw bio-polymer blend',
      'Soft-touch matte pebble feel with high grip',
      'Raised screen & triple-lens camera border',
      'Strong integrated MagSafe ring',
    ],
    materials: [
      { name: 'Shell', value: 'Bio-Flex Elastomer', purpose: 'Eco-conscious shock bounce' },
      { name: 'Lining', value: 'Recycled Microfiber', purpose: 'Keeps glass back scratch-free' },
      { name: 'Ring', value: 'N52 Magnet Core', purpose: 'Secure wallet & charger lock' },
    ],
    compatibility: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 16', 'iPhone 15 Pro', 'Galaxy S24 Ultra'],
    dropRating: '10 ft / 3.0 m drop tested',
    thickness: '1.7 mm slim profile',
    magsafe: true,
    countInStock: 54,
    rating: 4.7,
    reviewCount: 2,
    isBestSeller: false,
    isNewArrival: true,
    isFeatured: true,
    displayOrder: 5,
  },
];

const ACCESSORIES = [
  {
    name: 'Icon Chrono S1 Smart Watch',
    slug: 'covera-chrono-s1-smart-watch',
    sku: 'ACC-WTC-101',
    productType: 'accessory',
    category: 'Smart Watches',
    collectionSlug: 'accessories',
    price: 5499,
    compareAtPrice: 6999,
    badge: 'New',
    shortDescription: 'Brushed titanium AMOLED smart watch with Bluetooth calling & 10-day battery.',
    description:
      'Designed with a refined brushed titanium bezel, ultra-bright 1.96" Always-On AMOLED display, IP68 waterproofing, continuous heart-rate / SpO2 / sleep tracking, and crisp Bluetooth calling lasting up to 10 days per charge.',
    image: '/images/accessories/smart-watch.svg',
    gallery: ['/images/accessories/smart-watch.svg'],
    variants: [
      {
        name: 'Titanium Forest',
        colorHex: '#253c2f',
        image: '/images/accessories/smart-watch.svg',
        gallery: ['/images/accessories/smart-watch.svg'],
        countInStock: 25,
      },
      {
        name: 'Obsidian Black',
        colorHex: '#181c1a',
        image: '/images/accessories/smart-watch.svg',
        gallery: ['/images/accessories/smart-watch.svg'],
        countInStock: 20,
      },
    ],
    benefits: [
      '1.96" Always-On AMOLED display (1,000 nits)',
      'Up to 10-day everyday battery life',
      'IP68 water & sweat resistance',
      'Bluetooth calling + 100+ sport modes',
    ],
    materials: [
      { name: 'Case Frame', value: 'Brushed Titanium Alloy', purpose: 'Lightweight durability' },
      { name: 'Lens Glass', value: '2.5D Sapphire Coated', purpose: 'Daily scratch resistance' },
      { name: 'Strap', value: 'Fluoroelastomer', purpose: 'Breathable all-day comfort' },
    ],
    compatibility: ['41mm', '45mm'],
    dropRating: '1-Year Warranty',
    thickness: '10.2 mm slim profile',
    specLabel: 'AMOLED · IP68',
    magsafe: false,
    countInStock: 45,
    rating: 4.9,
    reviewCount: 2,
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
    displayOrder: 1,
  },
  {
    name: 'Aero Titanium Smart Ring',
    slug: 'aero-titanium-smart-ring',
    sku: 'ACC-RNG-202',
    productType: 'accessory',
    category: 'Smart Rings',
    collectionSlug: 'accessories',
    price: 4999,
    compareAtPrice: null,
    badge: 'Best Sellers',
    shortDescription: 'Featherlight Grade-5 titanium smart ring for sleep, HRV & daily recovery tracking.',
    description:
      'Screen-free wellness intelligence machined from aerospace Grade-5 titanium weighing just 2.8 grams. Tracks deep & REM sleep stages, resting heart rate, HRV, stress trends, and steps with 7-day battery and zero subscription fees.',
    image: '/images/accessories/smart-ring.svg',
    gallery: ['/images/accessories/smart-ring.svg'],
    variants: [
      {
        name: 'Graphite Matte',
        colorHex: '#2f3632',
        image: '/images/accessories/smart-ring.svg',
        gallery: ['/images/accessories/smart-ring.svg'],
        countInStock: 25,
      },
      {
        name: 'Stealth Black',
        colorHex: '#131614',
        image: '/images/accessories/smart-ring.svg',
        gallery: ['/images/accessories/smart-ring.svg'],
        countInStock: 18,
      },
    ],
    benefits: [
      'Grade-5 matte titanium weighing just 2.8 g',
      '7-day battery with pocket charging dock',
      '5 ATM swim & shower proof rating',
      'Zero monthly app subscription required',
    ],
    materials: [
      { name: 'Outer Band', value: 'Grade-5 Titanium', purpose: 'Scratch-resistant luxury sheen' },
      { name: 'Inner Lining', value: 'Hypoallergenic Resin', purpose: 'Optical sensor accuracy' },
      { name: 'Battery', value: '22 mAh Solid Li-Po', purpose: 'Up to 7 days continuous wear' },
    ],
    compatibility: ['Size 7', 'Size 8', 'Size 9', 'Size 10', 'Size 11'],
    dropRating: '1-Year Warranty',
    thickness: '2.5 mm ultra-thin',
    specLabel: 'Grade-5 Titanium',
    magsafe: false,
    countInStock: 43,
    rating: 4.8,
    reviewCount: 2,
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
    displayOrder: 2,
  },
  {
    name: 'MagVault 10K Slim Power Bank',
    slug: 'magvault-10k-slim-power-bank',
    sku: 'ACC-PWR-303',
    productType: 'accessory',
    category: 'Power Banks',
    collectionSlug: 'accessories',
    price: 2999,
    compareAtPrice: 3699,
    badge: 'Sale',
    shortDescription: '10,000 mAh magnetic snap-on battery pack with 15W Qi2 wireless & 20W USB-C PD.',
    description:
      'Snap onto any MagSafe case for all-day power without dangling cables. Packs a dense 10,000 mAh cell inside a soft-touch forest matte chassis with pass-through charging, temperature safety chips, and subtle lime LED charge dots.',
    image: '/images/accessories/magsafe-powerbank.svg',
    gallery: ['/images/accessories/magsafe-powerbank.svg'],
    variants: [
      {
        name: 'Deep Forest',
        colorHex: '#1d3627',
        image: '/images/accessories/magsafe-powerbank.svg',
        gallery: ['/images/accessories/magsafe-powerbank.svg'],
        countInStock: 35,
      },
    ],
    benefits: [
      '10,000 mAh high-density lithium polymer cell',
      '15W Qi2 / MagSafe snap-on wireless charge',
      '20W bidirectional USB-C Power Delivery',
      'Smart thermal & overcharge protection',
    ],
    materials: [
      { name: 'Body', value: 'Matte Soft-Touch ABS', purpose: 'Scratch-safe against phone glass' },
      { name: 'Magnets', value: 'N52 Alignment Ring', purpose: 'Zero slip inside pockets' },
      { name: 'Port', value: 'USB-C PD 20W', purpose: 'Fast wired top-ups' },
    ],
    compatibility: ['MagSafe Universal', 'USB-C'],
    dropRating: '1-Year Warranty',
    thickness: '13.5 mm pocket slim',
    specLabel: '10,000 mAh · Qi2',
    magsafe: true,
    countInStock: 35,
    rating: 4.9,
    reviewCount: 2,
    isBestSeller: true,
    isNewArrival: false,
    isFeatured: true,
    displayOrder: 3,
  },
  {
    name: 'Studio ANC Wireless Earbuds',
    slug: 'studio-anc-wireless-earbuds',
    sku: 'ACC-AUD-404',
    productType: 'accessory',
    category: 'Audio',
    collectionSlug: 'accessories',
    price: 3499,
    compareAtPrice: null,
    badge: 'New',
    shortDescription: '42 dB adaptive noise cancelling earbuds with multipoint Bluetooth 5.4 & 36h battery.',
    description:
      'Tuned for warm, balanced acoustic clarity with 11 mm titanium-coated drivers, adaptive 42 dB Active Noise Cancellation, seamless two-device multipoint switching, quad ENC call microphones, and a matte pebble wireless charging case.',
    image: '/images/accessories/wireless-earbuds.svg',
    gallery: ['/images/accessories/wireless-earbuds.svg'],
    variants: [
      {
        name: 'Stone White',
        colorHex: '#e3e8df',
        image: '/images/accessories/wireless-earbuds.svg',
        gallery: ['/images/accessories/wireless-earbuds.svg'],
        countInStock: 40,
      },
    ],
    benefits: [
      '42 dB adaptive Active Noise Cancellation',
      '36-hour combined battery life with case',
      'Bluetooth 5.4 dual-device multipoint',
      'IPX5 sweat resistance & wireless charging',
    ],
    materials: [
      { name: 'Drivers', value: '11 mm Titanium Composite', purpose: 'Rich bass & crisp vocals' },
      { name: 'Case', value: 'Matte Satin Polycarbonate', purpose: 'Fingerprint-free pebble feel' },
      { name: 'Mics', value: '4× Beamforming ENC', purpose: 'Clear calls in traffic' },
    ],
    compatibility: ['Standard'],
    dropRating: '1-Year Warranty',
    thickness: 'Matte Pebble Case',
    specLabel: '42 dB ANC · BT 5.4',
    magsafe: false,
    countInStock: 40,
    rating: 4.8,
    reviewCount: 2,
    isBestSeller: false,
    isNewArrival: true,
    isFeatured: true,
    displayOrder: 4,
  },
  {
    name: 'Volt 65W Dual GaN Charger',
    slug: 'volt-65w-dual-gan-charger',
    sku: 'ACC-CHG-505',
    productType: 'accessory',
    category: 'Chargers',
    collectionSlug: 'accessories',
    price: 2199,
    compareAtPrice: 2799,
    badge: 'Best Sellers',
    shortDescription: 'Pocket-size 65W Gallium Nitride dual USB-C wall adapter for laptop & phone.',
    description:
      'Replace bulky laptop bricks with one cool-running 65W GaN charger featuring dual USB-C Power Delivery 3.0 ports, BIS-certified Indian prongs, and dynamic power distribution for MacBooks, iPhones, Galaxies, and Pixels.',
    image: '/images/accessories/gan-charger.svg',
    gallery: ['/images/accessories/gan-charger.svg'],
    variants: [
      {
        name: 'Graphite Matte',
        colorHex: '#1b241f',
        image: '/images/accessories/gan-charger.svg',
        gallery: ['/images/accessories/gan-charger.svg'],
        countInStock: 55,
      },
    ],
    benefits: [
      '65W GaN III fast charging (laptop + phone)',
      'Dual USB-C PD 3.0 / PPS smart ports',
      'BIS-certified Indian plug with surge shield',
      '45% smaller than standard silicon adapters',
    ],
    materials: [
      { name: 'Chipset', value: 'GaN III Power IC', purpose: 'High efficiency & cool thermals' },
      { name: 'Casing', value: 'Flame-Retardant Matte', purpose: 'Durable travel reliability' },
      { name: 'Outputs', value: '2× USB-C (65W Max)', purpose: 'Charges 2 devices at once' },
    ],
    compatibility: ['Universal USB-C'],
    dropRating: '1-Year Warranty',
    thickness: 'Pocket Compact',
    specLabel: '65W Dual USB-C',
    magsafe: false,
    countInStock: 55,
    rating: 4.9,
    reviewCount: 2,
    isBestSeller: true,
    isNewArrival: false,
    isFeatured: true,
    displayOrder: 5,
  },
];

const REVIEW_TEMPLATES = [
  {
    authorName: 'Rohan Menon',
    rating: 5,
    title: 'Refined finish & solid feel',
    comment: 'Way cleaner in person than most brands at this price. Tight precision fit, zero flex, and arrived quickly in premium packaging.',
  },
  {
    authorName: 'Ananya Nair',
    rating: 5,
    title: 'Worth every rupee',
    comment: 'Using it every single day for a week now — tactile buttons, classy matte tone, and super comfortable to hold.',
  },
];

const SOCIAL_MEDIA = [
  {
    type: 'image',
    url: '/images/cases/hero-duo.svg',
    caption: 'Quiet forest leather & frosted MagSafe lineup.',
    authorHandle: '@iconstudio',
    platform: 'Instagram',
    productSlug: '',
    isActive: true,
    order: 1,
  },
  {
    type: 'image',
    url: '/images/cases/col-leather.svg',
    caption: 'Full-grain Italian hide after 3 months of daily carry.',
    authorHandle: '@arjun.carry',
    platform: 'Customer',
    productSlug: '',
    isActive: true,
    order: 2,
  },
  {
    type: 'image',
    url: '/images/accessories/smart-watch.svg',
    caption: 'Icon Chrono S1 paired with Obsidian Aramid.',
    authorHandle: '@techdesk.in',
    platform: 'Studio',
    productSlug: '',
    isActive: true,
    order: 3,
  },
  {
    type: 'image',
    url: '/images/cases/col-armor.svg',
    caption: '600D aramid weave up close — 0.95 mm ultra-thin.',
    authorHandle: '@minimal.edc',
    platform: 'Instagram',
    productSlug: '',
    isActive: true,
    order: 4,
  },
];

const run = async () => {
  try {
    await connectDB();

    // 1. Clean all transactional & catalog data (preserving User accounts, SiteSettings, Offers)
    await Promise.all([
      Product.deleteMany({}),
      Review.deleteMany({}),
      SocialMedia.deleteMany({}),
      Order.deleteMany({}),
      Cart.deleteMany({}),
      Newsletter.deleteMany({}),
      OtpChallenge.deleteMany({}),
      Collection.deleteMany({}),
    ]);
    console.log('Cleared old products, orders, carts, reviews, media, subscribers, OTPs, and collections.');

    // 2. Seed fresh Collections
    const createdCollections = await Collection.insertMany(COLLECTIONS);
    const colMap = {};
    createdCollections.forEach((c) => {
      colMap[c.slug] = c._id;
    });

    // 3. Seed 5 Cases + 5 Accessories
    const allItems = [...CASES, ...ACCESSORIES].map((item) => ({
      ...item,
      collectionRef: colMap[item.collectionSlug] || undefined,
    }));
    const createdProducts = await Product.insertMany(allItems);

    // 4. Seed 2 detailed verified reviews per product (20 total)
    const reviewsToInsert = [];
    createdProducts.forEach((p, idx) => {
      REVIEW_TEMPLATES.forEach((tpl, rIdx) => {
        reviewsToInsert.push({
          product: p._id,
          productSlug: p.slug,
          authorName: rIdx === 0 ? tpl.authorName : ['Kiran Das', 'Meera Krishnan', 'Vikram Rao', 'Diya Thomas'][idx % 4],
          rating: tpl.rating,
          title: tpl.title,
          comment: tpl.comment,
          deviceModel: p.compatibility?.[0] || (p.productType === 'accessory' ? 'Standard' : 'iPhone 16 Pro'),
          verified: true,
          isApproved: true,
        });
      });
    });
    await Review.insertMany(reviewsToInsert);

    // 5. Seed 4 fresh community showcase cards
    await SocialMedia.insertMany(SOCIAL_MEDIA);

    console.log(
      `SEED COMPLETE -> Collections: ${createdCollections.length}, Cases: ${CASES.length}, Accessories: ${ACCESSORIES.length}, Reviews: ${reviewsToInsert.length}, SocialMedia: ${SOCIAL_MEDIA.length}`
    );

    await mongoose.connection.close();
    process.exit(0);
  } catch (err) {
    console.error('Clean reset seed failed:', err);
    process.exit(1);
  }
};

run();
