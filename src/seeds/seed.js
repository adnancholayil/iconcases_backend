const dotenv = require('dotenv');
dotenv.config();

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Collection = require('../models/Collection');
const Product = require('../models/Product');
const User = require('../models/User');

const collectionsData = [
  {
    name: 'Leather',
    slug: 'leather',
    eyebrow: 'FULL-GRAIN SERIES',
    description:
      'Italian pebbled leather shells lined with brushed microfiber and anodized metal buttons that develop a rich patina over time.',
    image: '/images/cases/col-leather.svg',
    featured: true,
    order: 1,
  },
  {
    name: 'MagSafe',
    slug: 'magsafe',
    eyebrow: 'MAGNETIC LOCK',
    description:
      'Precision-aligned N52 neodymium magnet arrays tuned for effortless snap-on charging, wallets, and desk mounts.',
    image: '/images/cases/col-magsafe.svg',
    featured: true,
    order: 2,
  },
  {
    name: 'Armor',
    slug: 'armor',
    eyebrow: 'IMPACT ENGINEERED',
    description:
      'Aerospace-grade 600D aramid fiber weaves and shock-dispersing corner channels built for zero-bulk resilience.',
    image: '/images/cases/col-armor.svg',
    featured: true,
    order: 3,
  },
  {
    name: 'Clear & Bio',
    slug: 'clear-bio',
    eyebrow: 'MINIMAL & SUSTAINABLE',
    description:
      'Anti-yellowing frosted polycarbonate and soft-touch plant-derived bio-polymer shells made for quiet daily protection.',
    image: '/images/cases/hero-duo.svg',
    featured: false,
    order: 4,
  },
];

const buildProducts = (collectionMap) => [
  {
    name: 'Atelier Leather Case',
    slug: 'atelier-leather-case',
    sku: 'CVR-LTH-001',
    displayOrder: 1,
    category: 'Leather',
    collectionRef: collectionMap['leather'],
    collectionSlug: 'leather',
    price: 68.0,
    compareAtPrice: 85.0,
    badge: 'Sale',
    shortDescription:
      'Full-grain sage olive pebbled leather with machined charcoal aluminum buttons and N52 MagSafe array.',
    description:
      'Wrapped edge-to-edge in vegetable-tanned Italian leather in our signature muted olive sage. Lined internally with ultra-soft Japanese microfiber, ringed by a raised anodized camera plateau to shield sapphire lenses, and built with strong N52 magnets for seamless wireless charging.',
    image: '/images/cases/case-atelier-sage.svg',
    gallery: ['/images/cases/case-atelier-sage.svg', '/images/cases/hero-duo.svg'],
    benefits: [
      'Full-grain Italian pebbled leather ages with subtle patina',
      'Machined anodized aluminum tactile volume & action buttons',
      'Raised 1.4 mm lens bezel and screen lip protection',
      'N52 magnetic array compatible with all MagSafe accessories',
    ],
    materials: [
      { name: 'Shell Surface', value: 'Italian Leather', purpose: 'Supple grip & organic patina' },
      { name: 'Inner Core', value: 'Recycled PC + Microfiber', purpose: 'Scratch-free chassis cradle' },
      { name: 'Magnet Ring', value: 'N52 Neodymium (38 pcs)', purpose: 'Strong effortless snap-lock' },
    ],
    compatibility: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 16', 'iPhone 15 Pro'],
    dropRating: '10 ft / 3.0 m MIL-STD drop tested',
    thickness: '1.7 mm tailored profile',
    magsafe: true,
    countInStock: 46,
    rating: 4.9,
    reviewCount: 412,
    isBestSeller: true,
    isNewArrival: false,
    isFeatured: true,
  },
  {
    name: 'Forest Ombre MagSafe',
    slug: 'forest-ombre-magsafe',
    sku: 'CVR-MAG-002',
    displayOrder: 2,
    category: 'MagSafe',
    collectionRef: collectionMap['magsafe'],
    collectionSlug: 'magsafe',
    price: 54.0,
    compareAtPrice: null,
    badge: null,
    shortDescription:
      'Velvet-matte liquid silicone ombre fading seamlessly from pale sage cream to deep forest green.',
    description:
      'Our most recognizable silhouette. Triple-coated matte liquid silicone resists pocket lint and smudges while delivering a feather-soft grip. A shock-absorbing elastomer frame guards all four corners without interrupting your phone’s slim geometry.',
    image: '/images/cases/case-forest-ombre.svg',
    gallery: ['/images/cases/case-forest-ombre.svg', '/images/cases/col-magsafe.svg'],
    benefits: [
      'Triple-coated anti-lint velvet silicone finish',
      'Zero-slip ergonomic curved edge rails',
      'Integrated recessed MagSafe magnetic alignment bar',
      'Fade-resistant mineral gradient pigment',
    ],
    materials: [
      { name: 'Outer Coat', value: 'Liquid Silicone', purpose: 'Silky anti-dust tactile grip' },
      { name: 'Corner Frame', value: 'Air-Cushion TPU', purpose: 'Absorbs corner drop impacts' },
      { name: 'Camera Guard', value: 'Anodized Alloy', purpose: 'Protects raised triple optics' },
    ],
    compatibility: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 15 Pro', 'iPhone 15 Pro Max'],
    dropRating: '12 ft / 3.6 m impact tested',
    thickness: '1.8 mm soft profile',
    magsafe: true,
    countInStock: 88,
    rating: 4.8,
    reviewCount: 309,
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
    collectionRef: collectionMap['clear-bio'],
    collectionSlug: 'clear-bio',
    price: 48.0,
    compareAtPrice: null,
    badge: 'Best Sellers',
    shortDescription:
      'Anti-yellowing frosted pale mint translucent shell showcasing your phone titanium frame cleanly.',
    description:
      'Crystal clarity meets soft Nordic frosting. Crafted from optical-grade UV-stabilized Bayer polycarbonate that refuses to yellow, paired with crisp matte-frosted edges that eliminate greasy fingerprints and glare.',
    image: '/images/cases/case-frosted-mint.svg',
    gallery: ['/images/cases/case-frosted-mint.svg', '/images/cases/hero-duo.svg'],
    benefits: [
      'UV-stabilized Bayer polycarbonate stays clear for years',
      'Micro-frosted satin back eliminates fingerprints',
      'Featherlight 28 g build keeps original balance',
      'Precision click-through metallic side buttons',
    ],
    materials: [
      { name: 'Backplate', value: 'Optical Bayer PC', purpose: 'Anti-yellow translucent clarity' },
      { name: 'Perimeter', value: 'Frosted Elastomer', purpose: 'Shock absorption & clean grip' },
      { name: 'Coating', value: 'Oleophobic Matte', purpose: 'Resists oils and micro-scuffs' },
    ],
    compatibility: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 16', 'iPhone 15 Pro'],
    dropRating: '8 ft / 2.4 m drop tested',
    thickness: '1.4 mm ultra-slim',
    magsafe: true,
    countInStock: 72,
    rating: 4.9,
    reviewCount: 384,
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
  },
  {
    name: 'Glacier Slate Matte',
    slug: 'glacier-slate-matte',
    sku: 'CVR-GLC-004',
    displayOrder: 4,
    category: 'MagSafe',
    collectionRef: collectionMap['magsafe'],
    collectionSlug: 'magsafe',
    price: 52.0,
    compareAtPrice: null,
    badge: null,
    shortDescription:
      'Cool pale glacier blue-mint matte case contrasted with a deep forest anodized camera bezel.',
    description:
      'Calm minimalist color blocking inspired by Nordic ceramics. Engineered with a dual-layer rigid spine wrapped in soft glacier-tinted silicone, framed by our signature forest green camera armor ring for unmistakable depth.',
    image: '/images/cases/case-glacier-slate.svg',
    gallery: ['/images/cases/case-glacier-slate.svg', '/images/cases/col-magsafe.svg'],
    benefits: [
      'Signature glacier blue-mint & deep forest contrast',
      'Enhanced MagSafe grip for car mounts and stands',
      'Microfiber cradle prevents back-glass micro-abrasions',
      'Supports full 25W Qi2 fast wireless charging',
    ],
    materials: [
      { name: 'Exterior', value: 'Matte Soft Silicone', purpose: 'Velvet touch, zero slickness' },
      { name: 'Spine', value: 'Hardened Polycarbonate', purpose: 'Structural anti-flex rigidity' },
      { name: 'Camera Ring', value: 'Forest Anodized Metal', purpose: 'Raised triple-lens armor' },
    ],
    compatibility: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 15 Pro', 'Galaxy S24 Ultra'],
    dropRating: '10 ft / 3.0 m drop tested',
    thickness: '1.6 mm balanced slim',
    magsafe: true,
    countInStock: 64,
    rating: 4.8,
    reviewCount: 229,
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
  },
  {
    name: 'Sandstone Ceramic Case',
    slug: 'sandstone-ceramic-case',
    sku: 'CVR-SND-005',
    displayOrder: 5,
    category: 'Leather',
    collectionRef: collectionMap['leather'],
    collectionSlug: 'leather',
    price: 64.0,
    compareAtPrice: 76.0,
    badge: 'Sale',
    shortDescription:
      'Warm alabaster sandstone micro-textured matte shell paired with deep forest camera hardware.',
    description:
      'Tactile and architectural. Coated with a stone-ground ceramic polymer blend that mimics fine unglazed stoneware—warm in the hand, effortlessly refined on any desk, and built to withstand daily keys and concrete drops.',
    image: '/images/cases/case-sandstone-cream.svg',
    gallery: ['/images/cases/case-sandstone-cream.svg', '/images/cases/hero-duo.svg'],
    benefits: [
      'Subtle mineral ceramic grit for secure one-hand hold',
      'Stain-resistant matte seal wipes clean instantly',
      'Deep forest camera island frames lenses crisply',
      'Slim pocket-friendly beveled perimeter',
    ],
    materials: [
      { name: 'Finish', value: 'Ceramic Mineral Coat', purpose: 'Dry matte stoneware feel' },
      { name: 'Chassis', value: 'Recycled Polymer', purpose: 'High-tensile drop protection' },
      { name: 'Lining', value: 'Brushed Suede', purpose: 'Cushions glass back panel' },
    ],
    compatibility: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 16', 'iPhone 15 Pro'],
    dropRating: '10 ft / 3.0 m drop tested',
    thickness: '1.6 mm slim profile',
    magsafe: true,
    countInStock: 51,
    rating: 4.9,
    reviewCount: 194,
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
  },
  {
    name: 'Obsidian Aramid Armor',
    slug: 'obsidian-aramid-armor',
    sku: 'CVR-ARM-006',
    displayOrder: 6,
    category: 'Armor',
    collectionRef: collectionMap['armor'],
    collectionSlug: 'armor',
    price: 78.0,
    compareAtPrice: null,
    badge: 'New',
    shortDescription:
      'Razor-thin woven 600D aramid carbon fiber armor shell with zero signal interference.',
    description:
      'Five times stronger than steel by weight, yet thinner than a credit card. Our flagship 600D aramid twill weave delivers aerospace impact rigidity and tactile diagonal grain while preserving wireless charging, GPS, and 5G clarity.',
    image: '/images/cases/case-obsidian-aramid.svg',
    gallery: ['/images/cases/case-obsidian-aramid.svg', '/images/cases/col-armor.svg'],
    benefits: [
      'Authentic 600D fine-twill aerospace aramid fiber',
      'Ultra-thin 0.95 mm shell weighing just 19 grams',
      'Zero interference with 5G, Wi-Fi, NFC, or GPS',
      'Laser-cut anodized metal camera shield',
    ],
    materials: [
      { name: 'Weave', value: '600D Aramid Fiber', purpose: 'Extreme strength-to-weight armor' },
      { name: 'Edges', value: '3D Chamfered Grip', purpose: 'Seamless bare-phone hand feel' },
      { name: 'Magnets', value: 'Embedded Slim N52', purpose: 'Zero bump flush MagSafe lock' },
    ],
    compatibility: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'Galaxy S24 Ultra', 'Pixel 9 Pro'],
    dropRating: '12 ft / 3.6 m corner armor',
    thickness: '0.95 mm feather-thin',
    magsafe: true,
    countInStock: 40,
    rating: 4.9,
    reviewCount: 162,
    isBestSeller: false,
    isNewArrival: true,
    isFeatured: true,
  },
  {
    name: 'Espresso Saddle Leather',
    slug: 'espresso-saddle-leather',
    sku: 'CVR-ESP-007',
    displayOrder: 7,
    category: 'Leather',
    collectionRef: collectionMap['leather'],
    collectionSlug: 'leather',
    price: 72.0,
    compareAtPrice: null,
    badge: 'New',
    shortDescription:
      'Deep roasted espresso saddle leather paired with brushed champagne-brass camera ring & buttons.',
    description:
      'An heirloom essential for warm minimalist carry. Hand-wrapped in rich aniline-dyed espresso hide and finished with precision brushed brass-tone buttons and camera bezel for understated contrast.',
    image: '/images/cases/case-espresso-saddle.svg',
    gallery: ['/images/cases/case-espresso-saddle.svg', '/images/cases/col-leather.svg'],
    benefits: [
      'Aniline-dyed espresso hide develops warm amber highlights',
      'Brushed brass-tone machined aluminum buttons & bezel',
      'Open-bottom chamfer or full wrap speaker ports',
      'Recycled microfiber interior prevents micro-scratches',
    ],
    materials: [
      { name: 'Hide', value: 'Full-Grain Saddle Leather', purpose: 'Supple classic patina finish' },
      { name: 'Hardware', value: 'Brushed Brass Alloy', purpose: 'Crisp tactile button click' },
      { name: 'Magnets', value: 'Flush N52 Array', purpose: 'Reliable MagSafe wallet pairing' },
    ],
    compatibility: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 15 Pro'],
    dropRating: '8 ft / 2.4 m drop tested',
    thickness: '1.8 mm leather wrap',
    magsafe: true,
    countInStock: 34,
    rating: 4.8,
    reviewCount: 138,
    isBestSeller: false,
    isNewArrival: true,
    isFeatured: false,
  },
  {
    name: 'Botanical Bio-Flex Case',
    slug: 'botanical-bio-flex-case',
    sku: 'CVR-BIO-008',
    displayOrder: 8,
    category: 'Bio-Flex',
    collectionRef: collectionMap['clear-bio'],
    collectionSlug: 'clear-bio',
    price: 44.0,
    compareAtPrice: 54.0,
    badge: 'Sale',
    shortDescription:
      '100% plant-derived moss green flexible elastomer shell crafted for low-impact everyday carry.',
    description:
      'Engineered from agricultural wheat-straw biopolymers without virgin petroleum plastics. Naturally cushioned, delightfully grippy, and compostable at end of life while maintaining reliable shock dispersion and clean matte minimalism.',
    image: '/images/cases/case-botanical-bio.svg',
    gallery: ['/images/cases/case-botanical-bio.svg', '/images/cases/hero-duo.svg'],
    benefits: [
      'Crafted from 100% plant-based compostable biopolymers',
      'Deep moss matte finish with natural tactile warmth',
      'Flexible impact ribs cushion everyday drops',
      'Plastic-free recycled FSC kraft packaging',
    ],
    materials: [
      { name: 'Polymer', value: 'Wheat-Straw Bio-TPU', purpose: 'Eco-conscious shock flex' },
      { name: 'Pigment', value: 'Mineral Moss Dye', purpose: 'Rich matte forest tone' },
      { name: 'Packaging', value: '100% Recycled Kraft', purpose: 'Zero single-use plastics' },
    ],
    compatibility: ['iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 16', 'Pixel 9 Pro'],
    dropRating: '8 ft / 2.4 m drop tested',
    thickness: '1.6 mm flexible profile',
    magsafe: true,
    countInStock: 60,
    rating: 4.8,
    reviewCount: 112,
    isBestSeller: false,
    isNewArrival: true,
    isFeatured: false,
  },
];

const seedDatabase = async () => {
  try {
    await connectDB();

    console.log('Clearing existing catalog data...');
    await Promise.all([Collection.deleteMany({}), Product.deleteMany({})]);

    console.log('Seeding mobile case collections...');
    const createdCollections = await Collection.insertMany(collectionsData);
    const collectionMap = createdCollections.reduce((acc, col) => {
      acc[col.slug] = col._id;
      return acc;
    }, {});

    console.log('Seeding mobile cases...');
    const productsData = buildProducts(collectionMap);
    await Product.insertMany(productsData);

    // Optional demo customer account only when configured in backend/.env
    const demoEmail = (process.env.DEMO_EMAIL || '').toLowerCase().trim();
    const demoPassword = process.env.DEMO_PASSWORD || '';
    if (demoEmail && demoPassword) {
      const existingDemo = await User.findOne({ email: demoEmail });
      if (!existingDemo) {
        await User.create({
          name: 'Demo Customer',
          email: demoEmail,
          password: demoPassword,
          role: 'user',
        });
      }
    }

    console.log(`Seed complete: ${createdCollections.length} collections, ${productsData.length} mobile cases.`);
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error('Seed failed:', error);
    process.exit(1);
  }
};

seedDatabase();
