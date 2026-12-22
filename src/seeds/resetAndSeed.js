const dotenv = require('dotenv');
dotenv.config();

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Collection = require('../models/Collection');
const Product = require('../models/Product');
const Cart = require('../models/Cart');
const Order = require('../models/Order');
const Offer = require('../models/Offer');
const Newsletter = require('../models/Newsletter');
const SiteSettings = require('../models/SiteSettings');
const User = require('../models/User');

const collectionsData = [
  {
    name: 'Leather',
    slug: 'leather',
    eyebrow: 'FULL-GRAIN SERIES',
    description:
      'Italian pebbled leather shells lined with brushed Japanese microfiber and machined metal buttons that build rich patina.',
    image: '/images/cases/col-leather.svg',
    featured: true,
    order: 1,
  },
  {
    name: 'MagSafe',
    slug: 'magsafe',
    eyebrow: 'MAGNETIC LOCK',
    description:
      'Precision-aligned N52 neodymium magnet arrays tuned for effortless wireless charging, wallets, and desk stands.',
    image: '/images/cases/col-magsafe.svg',
    featured: true,
    order: 2,
  },
  {
    name: 'Armor',
    slug: 'armor',
    eyebrow: 'IMPACT ENGINEERED',
    description:
      'Aerospace-grade 600D aramid fiber weaves and shock-dispersing corner bumpers engineered for slim 12 ft resilience.',
    image: '/images/cases/col-armor.svg',
    featured: true,
    order: 3,
  },
  {
    name: 'Clear & Bio',
    slug: 'clear-bio',
    eyebrow: 'MINIMAL & SUSTAINABLE',
    description:
      'Anti-yellowing frosted polycarbonate and wheat-straw bio-polymer shells built for understated everyday protection.',
    image: '/images/cases/hero-duo.svg',
    featured: false,
    order: 4,
  },
];

const buildProducts = (colMap) => [
  {
    name: 'Atelier Sage Leather Case',
    slug: 'atelier-sage-leather-case',
    sku: 'CVR-LTH-001',
    displayOrder: 1,
    category: 'Leather',
    collectionRef: colMap['leather'],
    collectionSlug: 'leather',
    price: 2499,
    compareAtPrice: 3199,
    badge: 'Sale',
    shortDescription:
      'Full-grain Italian pebbled olive-sage leather with anodized aluminum buttons and N52 MagSafe array.',
    description:
      'Hand-wrapped edge-to-edge in vegetable-tanned Italian pebbled leather in our signature muted olive sage. Lined with soft Japanese microfiber, framed by a precision-milled raised camera plateau, and powered by 38 aligned N52 neodymium magnets for seamless Qi2 wireless charging.',
    image: '/images/cases/case-atelier-sage.svg',
    gallery: ['/images/cases/case-atelier-sage.svg', '/images/cases/hero-duo.svg'],
    benefits: [
      'Full-grain vegetable-tanned Italian pebbled leather',
      'Machined anodized aluminum tactile volume & action buttons',
      'Raised 1.4 mm sapphire lens bezel & front screen lip',
      '38 flush N52 magnets compatible with all MagSafe accessories',
    ],
    materials: [
      { name: 'Exterior Hide', value: 'Italian Leather', purpose: 'Supple grip & organic patina' },
      { name: 'Inner Cradle', value: 'Recycled PC + Microfiber', purpose: 'Scratch-free chassis protection' },
      { name: 'Magnet Array', value: 'N52 Neodymium (38 pcs)', purpose: 'Firm wireless charger lock' },
    ],
    compatibility: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 16', 'iPhone 15 Pro Max', 'iPhone 15 Pro', 'Galaxy S25 Ultra'],
    dropRating: '10 ft / 3.0 m MIL-STD-810G tested',
    thickness: '1.7 mm tailored profile',
    magsafe: true,
    countInStock: 42,
    rating: 4.9,
    reviewCount: 428,
    isBestSeller: true,
    isNewArrival: false,
    isFeatured: true,
  },
  {
    name: 'Forest Ombre MagSafe Case',
    slug: 'forest-ombre-magsafe',
    sku: 'CVR-MAG-002',
    displayOrder: 2,
    category: 'MagSafe',
    collectionRef: colMap['magsafe'],
    collectionSlug: 'magsafe',
    price: 1899,
    compareAtPrice: null,
    badge: null,
    shortDescription:
      'Velvet-matte liquid silicone ombre fading seamlessly from pale sage cream to deep forest green.',
    description:
      'Our most iconic everyday carry silhouette. Triple-coated matte liquid silicone resists pocket lint, oils, and smudges while maintaining a silky, high-traction grip. Internal air-pocket corners absorb sudden concrete drops without adding bulk.',
    image: '/images/cases/case-forest-ombre.svg',
    gallery: ['/images/cases/case-forest-ombre.svg', '/images/cases/col-magsafe.svg'],
    benefits: [
      'Triple-coated anti-lint velvet silicone finish',
      'Ergonomic micro-curved rails for secure one-hand hold',
      'Strong recessed MagSafe alignment bar for car mounts',
      'UV-stable mineral gradient resists fading over time',
    ],
    materials: [
      { name: 'Outer Coat', value: 'Liquid Silicone', purpose: 'Silky anti-dust tactile grip' },
      { name: 'Corner Frame', value: 'Air-Cushion TPU', purpose: 'Redirects corner drop shock' },
      { name: 'Camera Shield', value: 'Anodized Alloy', purpose: 'Guards raised triple optics' },
    ],
    compatibility: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 16 Plus', 'iPhone 15 Pro Max', 'iPhone 15 Pro', 'Galaxy S24 Ultra'],
    dropRating: '12 ft / 3.6 m impact tested',
    thickness: '1.8 mm soft profile',
    magsafe: true,
    countInStock: 86,
    rating: 4.8,
    reviewCount: 318,
    isBestSeller: true,
    isNewArrival: false,
    isFeatured: true,
  },
  {
    name: 'Frosted Mint Clear Case',
    slug: 'frosted-mint-clear-case',
    sku: 'CVR-CLR-003',
    displayOrder: 3,
    category: 'Clear',
    collectionRef: colMap['clear-bio'],
    collectionSlug: 'clear-bio',
    price: 1599,
    compareAtPrice: null,
    badge: 'Best Sellers',
    shortDescription:
      'Anti-yellowing frosted pale mint translucent polycarbonate shell showing your titanium finish cleanly.',
    description:
      'Crystal minimalism with satin touch. Built from optical-grade UV-stabilized Bayer polycarbonate that refuses to yellow in Indian sunlight, finished with an oleophobic micro-frosted backplate that keeps fingerprints completely invisible.',
    image: '/images/cases/case-frosted-mint.svg',
    gallery: ['/images/cases/case-frosted-mint.svg', '/images/cases/hero-duo.svg'],
    benefits: [
      'UV-stabilized Bayer polycarbonate resists yellowing',
      'Micro-frosted satin back eliminates fingerprints & glare',
      'Featherlight 28 g build keeps original phone balance',
      'Crisp click-through metallic side buttons',
    ],
    materials: [
      { name: 'Backplate', value: 'Optical Bayer PC', purpose: 'Anti-yellow translucent clarity' },
      { name: 'Perimeter', value: 'Frosted Elastomer', purpose: 'Shock absorption & clean grip' },
      { name: 'Surface Seal', value: 'Oleophobic Matte', purpose: 'Repels oils and micro-scuffs' },
    ],
    compatibility: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 16', 'iPhone 15 Pro', 'Pixel 9 Pro'],
    dropRating: '8 ft / 2.4 m drop tested',
    thickness: '1.4 mm ultra-slim',
    magsafe: true,
    countInStock: 74,
    rating: 4.9,
    reviewCount: 392,
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
  },
  {
    name: 'Glacier Slate MagSafe Case',
    slug: 'glacier-slate-magsafe',
    sku: 'CVR-GLC-004',
    displayOrder: 4,
    category: 'MagSafe',
    collectionRef: colMap['magsafe'],
    collectionSlug: 'magsafe',
    price: 1799,
    compareAtPrice: null,
    badge: null,
    shortDescription:
      'Cool glacier blue-mint matte soft-touch shell paired with a deep forest anodized camera bezel.',
    description:
      'Calm Nordic color blocking tailored for flagship devices. A rigid recycled polycarbonate spine wrapped in velvety glacier-tinted silicone creates zero-flex confidence, finished with our signature forest green camera armor ring.',
    image: '/images/cases/case-glacier-slate.svg',
    gallery: ['/images/cases/case-glacier-slate.svg', '/images/cases/col-magsafe.svg'],
    benefits: [
      'Glacier blue-mint & deep forest contrast detailing',
      'High-hold N52 magnets ideal for desk stands & wallets',
      'Soft microfiber cradle protects glass back panels',
      'Full 25W MagSafe & Qi2 fast wireless charging',
    ],
    materials: [
      { name: 'Exterior', value: 'Matte Soft Silicone', purpose: 'Velvet touch, zero slickness' },
      { name: 'Core Spine', value: 'Hardened Polycarbonate', purpose: 'Structural anti-flex rigidity' },
      { name: 'Lens Ring', value: 'Forest Anodized Metal', purpose: 'Raised triple-lens armor' },
    ],
    compatibility: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 15 Pro', 'Galaxy S25 Ultra', 'Galaxy S24 Ultra'],
    dropRating: '10 ft / 3.0 m drop tested',
    thickness: '1.6 mm balanced slim',
    magsafe: true,
    countInStock: 62,
    rating: 4.8,
    reviewCount: 241,
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
  },
  {
    name: 'Obsidian 600D Aramid Armor',
    slug: 'obsidian-600d-aramid-armor',
    sku: 'CVR-ARM-005',
    displayOrder: 5,
    category: 'Armor',
    collectionRef: colMap['armor'],
    collectionSlug: 'armor',
    price: 3499,
    compareAtPrice: null,
    badge: 'New',
    shortDescription:
      'Razor-thin woven 600D aerospace aramid fiber armor weighing just 19 grams with zero signal loss.',
    description:
      'Five times stronger than steel by weight, yet thinner than a credit card. Our flagship 600D fine-twill aramid weave delivers unmistakable diagonal texture, extreme scratch resistance, and zero interference with 5G, Wi-Fi, NFC, or GPS.',
    image: '/images/cases/case-obsidian-aramid.svg',
    gallery: ['/images/cases/case-obsidian-aramid.svg', '/images/cases/col-armor.svg'],
    benefits: [
      'Authentic 600D fine-twill aerospace aramid weave',
      'Ultra-thin 0.95 mm shell weighing only 19 grams',
      'Zero interference with 5G, GPS, Wi-Fi, or NFC',
      'Laser-cut anodized metal camera lens shield',
    ],
    materials: [
      { name: 'Weave', value: '600D Aramid Fiber', purpose: 'Extreme strength-to-weight armor' },
      { name: 'Edges', value: '3D Chamfered Grip', purpose: 'Bare-phone ergonomic hand feel' },
      { name: 'Magnets', value: 'Flush Slim N52', purpose: 'Zero-bump MagSafe alignment' },
    ],
    compatibility: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'Galaxy S25 Ultra', 'Galaxy S24 Ultra', 'Pixel 9 Pro'],
    dropRating: '12 ft / 3.6 m corner armor',
    thickness: '0.95 mm feather-thin',
    magsafe: true,
    countInStock: 34,
    rating: 4.9,
    reviewCount: 176,
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
  },
  {
    name: 'Espresso Saddle Leather Case',
    slug: 'espresso-saddle-leather-case',
    sku: 'CVR-ESP-006',
    displayOrder: 6,
    category: 'Leather',
    collectionRef: colMap['leather'],
    collectionSlug: 'leather',
    price: 2799,
    compareAtPrice: null,
    badge: 'New',
    shortDescription:
      'Aniline-dyed roasted espresso saddle leather framed with brushed champagne-brass buttons & camera ring.',
    description:
      'Crafted as an heirloom daily essential. Full-grain roasted espresso hide develops warm cognac highlights over months of carry, complemented by precision brushed brass-tone buttons that deliver a crisp, satisfying click.',
    image: '/images/cases/case-espresso-saddle.svg',
    gallery: ['/images/cases/case-espresso-saddle.svg', '/images/cases/col-leather.svg'],
    benefits: [
      'Aniline-dyed espresso hide builds warm cognac patina',
      'Brushed brass-tone machined aluminum buttons & bezel',
      'Full wrap speaker ports with precise mic cutouts',
      'Soft recycled suede lining guards glass back panels',
    ],
    materials: [
      { name: 'Hide', value: 'Full-Grain Saddle Leather', purpose: 'Warm tactile classic patina' },
      { name: 'Hardware', value: 'Brushed Brass Alloy', purpose: 'Crisp tactile button click' },
      { name: 'Magnets', value: 'Flush N52 Array', purpose: 'Reliable MagSafe wallet lock' },
    ],
    compatibility: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 15 Pro Max', 'iPhone 15 Pro'],
    dropRating: '8 ft / 2.4 m drop tested',
    thickness: '1.8 mm leather wrap',
    magsafe: true,
    countInStock: 28,
    rating: 4.9,
    reviewCount: 149,
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
  },
  {
    name: 'Sandstone Ceramic Matte Case',
    slug: 'sandstone-ceramic-matte-case',
    sku: 'CVR-SND-007',
    displayOrder: 7,
    category: 'Leather',
    collectionRef: colMap['leather'],
    collectionSlug: 'leather',
    price: 2199,
    compareAtPrice: 2699,
    badge: 'Sale',
    shortDescription:
      'Warm alabaster sandstone ceramic-polymer matte shell contrasted with deep forest camera hardware.',
    description:
      'Inspired by unglazed architectural stoneware. Coated in a stone-ground ceramic polymer that feels warm and dry in the hand, wipes spotless in seconds, and protects cleanly against keys, pockets, and pavement slips.',
    image: '/images/cases/case-sandstone-cream.svg',
    gallery: ['/images/cases/case-sandstone-cream.svg', '/images/cases/hero-duo.svg'],
    benefits: [
      'Dry stoneware ceramic micro-texture for assured grip',
      'Stain-resistant hydrophobic seal wipes clean easily',
      'Deep forest camera island frames flagship lenses',
      'Slim pocket-friendly beveled perimeter edges',
    ],
    materials: [
      { name: 'Finish', value: 'Ceramic Mineral Coat', purpose: 'Dry matte stoneware feel' },
      { name: 'Chassis', value: 'Recycled Polymer', purpose: 'High-tensile drop protection' },
      { name: 'Lining', value: 'Brushed Suede', purpose: 'Cushions back glass panel' },
    ],
    compatibility: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 16', 'iPhone 15 Pro'],
    dropRating: '10 ft / 3.0 m drop tested',
    thickness: '1.6 mm slim profile',
    magsafe: true,
    countInStock: 48,
    rating: 4.8,
    reviewCount: 204,
    isBestSeller: false,
    isNewArrival: true,
    isFeatured: true,
  },
  {
    name: 'Botanical Bio-Flex Case',
    slug: 'botanical-bio-flex-case',
    sku: 'CVR-BIO-008',
    displayOrder: 8,
    category: 'Bio-Flex',
    collectionRef: colMap['clear-bio'],
    collectionSlug: 'clear-bio',
    price: 1399,
    compareAtPrice: 1799,
    badge: 'Sale',
    shortDescription:
      '100% plant-derived moss green flexible elastomer shell crafted with zero virgin petroleum plastics.',
    description:
      'Low-impact engineering without compromise. Molded from agricultural wheat-straw biopolymers that absorb shocks effortlessly, feel warm and supple in hand, and arrive inside 100% plastic-free FSC kraft packaging.',
    image: '/images/cases/case-botanical-bio.svg',
    gallery: ['/images/cases/case-botanical-bio.svg', '/images/cases/hero-duo.svg'],
    benefits: [
      '100% plant-based compostable wheat-straw biopolymer',
      'Deep moss matte finish with soft natural grip',
      'Flexible impact ribs absorb everyday waist drops',
      'Zero single-use plastic FSC kraft unboxing',
    ],
    materials: [
      { name: 'Polymer', value: 'Wheat-Straw Bio-TPU', purpose: 'Eco-conscious shock flex' },
      { name: 'Pigment', value: 'Mineral Moss Dye', purpose: 'Rich matte forest tone' },
      { name: 'Packaging', value: 'Recycled FSC Kraft', purpose: 'Zero plastic waste' },
    ],
    compatibility: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 16', 'Pixel 9 Pro'],
    dropRating: '8 ft / 2.4 m drop tested',
    thickness: '1.6 mm flexible profile',
    magsafe: true,
    countInStock: 65,
    rating: 4.8,
    reviewCount: 118,
    isBestSeller: false,
    isNewArrival: true,
    isFeatured: false,
  },
  {
    name: 'Titanium Shield Bumper Case',
    slug: 'titanium-shield-bumper-case',
    sku: 'CVR-ARM-009',
    displayOrder: 9,
    category: 'Armor',
    collectionRef: colMap['armor'],
    collectionSlug: 'armor',
    price: 2999,
    compareAtPrice: null,
    badge: 'New',
    shortDescription:
      'Reinforced matte hybrid armor frame with titanium-grade anodized corner guards and crisp buttons.',
    description:
      'Engineered for demanding travel and outdoor carry. Combines a micro-blasted matte backplate with dual-density perimeter shock bumpers that disperse edge impact forces away from fragile display glass.',
    image: '/images/cases/case-obsidian-aramid.svg',
    gallery: ['/images/cases/case-obsidian-aramid.svg', '/images/cases/col-armor.svg'],
    benefits: [
      'Dual-density corner bumpers engineered for concrete drops',
      'Anodized matte alloy camera ridge clears all lenses',
      'Textured side grip bands prevent wet-hand slips',
      'High-strength MagSafe ring locks cleanly to car mounts',
    ],
    materials: [
      { name: 'Frame', value: 'Dual-Density TPU', purpose: '360° perimeter shock absorb' },
      { name: 'Back', value: 'Matte Composite PC', purpose: 'Anti-scratch matte armor' },
      { name: 'Buttons', value: 'Milled Alloy Caps', purpose: 'Responsive tactile feedback' },
    ],
    compatibility: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'Galaxy S25 Ultra', 'Galaxy S24 Ultra'],
    dropRating: '14 ft / 4.2 m MIL-STD extreme',
    thickness: '2.0 mm armored slim',
    magsafe: true,
    countInStock: 39,
    rating: 4.9,
    reviewCount: 103,
    isBestSeller: false,
    isNewArrival: true,
    isFeatured: false,
  },
  {
    name: 'Sage Core Silicone Case',
    slug: 'sage-core-silicone-case',
    sku: 'CVR-MAG-010',
    displayOrder: 10,
    category: 'MagSafe',
    collectionRef: colMap['magsafe'],
    collectionSlug: 'magsafe',
    price: 1499,
    compareAtPrice: null,
    badge: null,
    shortDescription:
      'Minimal everyday soft-touch matte olive silicone case with hidden MagSafe array and microfiber lining.',
    description:
      'Quiet luxury priced for daily rotation. Soft matte olive silicone wraps smoothly around every edge with zero seam lines, leaving clean room for edge-to-edge tempered screen guards.',
    image: '/images/cases/case-atelier-sage.svg',
    gallery: ['/images/cases/case-atelier-sage.svg', '/images/cases/col-magsafe.svg'],
    benefits: [
      'Seamless zero-flash molded liquid silicone finish',
      'Screen-guard friendly raised 1.2 mm front lip',
      'Hidden precision MagSafe ring for wireless docks',
      'Washable matte finish wipes fresh effortlessly',
    ],
    materials: [
      { name: 'Shell', value: 'Pure Liquid Silicone', purpose: 'Soft grip & effortless feel' },
      { name: 'Inner', value: 'Microfiber Fleece', purpose: 'Cushions back glass safely' },
      { name: 'Magnets', value: 'Aligned N52 Ring', purpose: 'Fast MagSafe charging' },
    ],
    compatibility: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 16', 'iPhone 15 Pro'],
    dropRating: '8 ft / 2.4 m drop tested',
    thickness: '1.6 mm slim profile',
    magsafe: true,
    countInStock: 92,
    rating: 4.7,
    reviewCount: 164,
    isBestSeller: false,
    isNewArrival: false,
    isFeatured: false,
  },
  {
    name: 'Stealth Carbon MagSafe Armor',
    slug: 'stealth-carbon-magsafe-armor',
    sku: 'CVR-ARM-011',
    displayOrder: 11,
    category: 'Armor',
    collectionRef: colMap['armor'],
    collectionSlug: 'armor',
    price: 3299,
    compareAtPrice: 3999,
    badge: 'Sale',
    shortDescription:
      'High-modulus woven carbon-aramid shell with lime-accented precision lens frame and flush magnets.',
    description:
      'Built for drivers, creators, and minimalists who hate thick rugged cases. Delivers rigid torsional strength across the backplate while remaining razor slim for seamless wireless dock snaps.',
    image: '/images/cases/case-obsidian-aramid.svg',
    gallery: ['/images/cases/case-obsidian-aramid.svg', '/images/cases/col-armor.svg'],
    benefits: [
      'Signature matte woven carbon-aramid texture',
      'Flush recessed magnets prevent accessory slip',
      'Ultra-resistant to keys, coins, and pocket wear',
      'Zero heat trapping during rapid charging',
    ],
    materials: [
      { name: 'Armor', value: 'Aramid Composite', purpose: 'Impact-rigid ultra-thin body' },
      { name: 'Ring', value: 'CNC Aluminum', purpose: 'Precision triple-lens guard' },
      { name: 'Grip', value: 'Micro-Bevel Finish', purpose: 'Confident dry-hand traction' },
    ],
    compatibility: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'Galaxy S25 Ultra', 'Pixel 9 Pro'],
    dropRating: '12 ft / 3.6 m corner tested',
    thickness: '1.1 mm sleek armor',
    magsafe: true,
    countInStock: 31,
    rating: 4.9,
    reviewCount: 94,
    isBestSeller: false,
    isNewArrival: false,
    isFeatured: false,
  },
  {
    name: 'Crystal Frost Halo Case',
    slug: 'crystal-frost-halo-case',
    sku: 'CVR-CLR-012',
    displayOrder: 12,
    category: 'Clear',
    collectionRef: colMap['clear-bio'],
    collectionSlug: 'clear-bio',
    price: 1699,
    compareAtPrice: null,
    badge: 'New',
    shortDescription:
      'Translucent glacier-clear polycarbonate with crisp luminous frosted MagSafe halo ring.',
    description:
      'A crisp modern showcase for titanium and natural-finish flagship phones. Built with micro-dot air dispersion to prevent wet-look watermarking and backed by our 2-year anti-yellow clarity promise.',
    image: '/images/cases/case-frosted-mint.svg',
    gallery: ['/images/cases/case-frosted-mint.svg', '/images/cases/hero-duo.svg'],
    benefits: [
      '2-year anti-yellow clarity guarantee',
      'Zero rainbow or wet-spot watermark texture',
      'Tinted luminous frosted MagSafe ring halo',
      'Shock-cushioning corner air pockets',
    ],
    materials: [
      { name: 'Back', value: 'German Bayer PC', purpose: 'Optical anti-yellow clarity' },
      { name: 'Halo', value: 'Matte N52 Ring', purpose: 'Precision wireless snap lock' },
      { name: 'Sides', value: 'Frosted Soft TPU', purpose: 'Easy install & grip comfort' },
    ],
    compatibility: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 16', 'iPhone 15 Pro'],
    dropRating: '8 ft / 2.4 m drop tested',
    thickness: '1.4 mm featherlight',
    magsafe: true,
    countInStock: 58,
    rating: 4.8,
    reviewCount: 87,
    isBestSeller: false,
    isNewArrival: true,
    isFeatured: false,
  },
];

const defaultHeroSlides = [
  {
    id: 'slide-1',
    mode: 'split',
    eyebrow: 'SIGNATURE SERIES · 2026',
    headlineTop: 'Precision crafted',
    headlineBottomPrefix: 'for ',
    headlineBottomItalic: 'everyday carry.',
    ctaLabel: 'Shop Cases',
    ctaHref: '/shop',
    leftImage: '/images/cases/hero-case-left.svg',
    rightImage: '/images/hero-right.jpg',
    image: '/images/cases/hero-duo.svg',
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
    leftImage: '/images/cases/hero-case-left.svg',
    rightImage: '/images/hero-right.jpg',
    image: '/images/cases/hero-duo.svg',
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
    leftImage: '/images/cases/col-leather.svg',
    rightImage: '/images/cases/col-armor.svg',
    image: '/images/cases/hero-duo.svg',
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
    code: 'WELCOME200',
    title: '₹200 Off Orders Over ₹1,499',
    description: 'Flat ₹200 instant savings on any flagship case above ₹1,499.',
    discountType: 'fixed',
    discountValue: 200,
    minOrderAmount: 1499,
    isActive: true,
    showBanner: false,
  },
  {
    code: 'BUNDLE500',
    title: '₹500 Off Orders Over ₹3,499',
    description: 'Save ₹500 when you pair two or more Icon flagship cases.',
    discountType: 'fixed',
    discountValue: 500,
    minOrderAmount: 3499,
    isActive: true,
    showBanner: false,
  },
];

const resetAndSeed = async () => {
  try {
    await connectDB();

    console.log('Cleaning ALL database collections...');
    await Promise.all([
      Product.deleteMany({}),
      Collection.deleteMany({}),
      Cart.deleteMany({}),
      Order.deleteMany({}),
      Offer.deleteMany({}),
      Newsletter.deleteMany({}),
      SiteSettings.deleteMany({}),
      User.deleteMany({ role: { $ne: 'admin' } }),
    ]);

    console.log('Seeding fresh 4 collections...');
    const createdCols = await Collection.insertMany(collectionsData);
    const colMap = createdCols.reduce((acc, c) => {
      acc[c.slug] = c._id;
      return acc;
    }, {});

    console.log('Seeding 12 flagship mobile cases in ₹ INR...');
    const products = buildProducts(colMap);
    await Product.insertMany(products);

    console.log('Seeding INR offers & promo codes...');
    await Offer.insertMany(defaultOffers);

    console.log('Seeding clean SiteSettings & hero slides...');
    await SiteSettings.create({
      key: 'default',
      brandName: 'icon',
      announcementEnabled: true,
      announcementText: 'Free Express Shipping across India above ₹1,999 · Use ICON15 for 15% off',
      newsletterHeadline: 'Subscribe to get 15% off your first case',
      freeShippingThreshold: 1999,
      heroSlides: defaultHeroSlides,
    });

    // Ensure admin exists cleanly from backend/.env
    const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
    const adminPassword = process.env.ADMIN_PASSWORD || '';
    if (adminEmail && adminPassword) {
      const existingAdmin = await User.findOne({ email: adminEmail });
      if (!existingAdmin) {
        await User.create({
          name: 'Admin',
          email: adminEmail,
          password: adminPassword,
          role: 'admin',
        });
      }
    }

    // Optional demo customer account only when configured in backend/.env
    const demoEmail = (process.env.DEMO_EMAIL || '').toLowerCase().trim();
    const demoPassword = process.env.DEMO_PASSWORD || '';
    if (demoEmail && demoPassword) {
      await User.create({
        name: 'Demo Customer',
        email: demoEmail,
        password: demoPassword,
        role: 'user',
      });
    }

    console.log(`Clean seed complete: ${createdCols.length} collections, ${products.length} flagship cases, ${defaultOffers.length} INR offers.`);
    await mongoose.connection.close();
    process.exit(0);
  } catch (err) {
    console.error('Reset seed failed:', err);
    process.exit(1);
  }
};

resetAndSeed();
