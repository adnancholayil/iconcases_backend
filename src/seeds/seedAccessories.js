const dotenv = require('dotenv');
dotenv.config();

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Collection = require('../models/Collection');
const Product = require('../models/Product');

const starterAccessories = [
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
    shortDescription: 'AMOLED titanium smart watch with 10-day battery and Bluetooth calling.',
    description:
      'Engineered with a brushed titanium frame, vibrant 1.96" AMOLED display, IP68 water resistance, continuous heart rate & SpO2 tracking, and up to 10 days of everyday battery.',
    image: '/images/accessories/smart-watch.svg',
    gallery: ['/images/accessories/smart-watch.svg'],
    benefits: [
      '1.96" Always-On AMOLED Display',
      'Up to 10 days battery life',
      'IP68 water & dust resistance',
      'Heart rate, sleep & SpO2 sensors',
    ],
    compatibility: ['41mm', '45mm'],
    dropRating: '1-Year Warranty',
    thickness: '10.2 mm slim titanium',
    specLabel: 'AMOLED · IP68',
    magsafe: false,
    countInStock: 40,
    rating: 4.9,
    reviewCount: 18,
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
    shortDescription: 'Featherlight sleep, recovery & heart-rate smart ring in matte titanium.',
    description:
      'Discreet 24/7 health intelligence crafted in Grade-5 titanium. Tracks deep sleep stages, HRV, daily readiness, and steps with 7-day battery and wireless charging dock.',
    image: '/images/accessories/smart-ring.svg',
    gallery: ['/images/accessories/smart-ring.svg'],
    benefits: [
      'Grade-5 matte titanium shell',
      '7-day battery with charging dock',
      '5 ATM swim-ready waterproofing',
      'No monthly subscription required',
    ],
    compatibility: ['Size 7', 'Size 8', 'Size 9', 'Size 10', 'Size 11'],
    dropRating: '1-Year Warranty',
    thickness: '2.5 mm ultra-thin',
    specLabel: 'Grade-5 Titanium',
    magsafe: false,
    countInStock: 35,
    rating: 4.8,
    reviewCount: 14,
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
    shortDescription: '10,000 mAh magnetic snap-on battery with 20W USB-C PD fast charge.',
    description:
      'Ultra-thin matte forest magnetic power bank with N52 alignment ring, pass-through charging, LED battery dots, and 20W wired USB-C Power Delivery.',
    image: '/images/accessories/magsafe-powerbank.svg',
    gallery: ['/images/accessories/magsafe-powerbank.svg'],
    benefits: [
      '10,000 mAh high-density cell',
      '15W Qi2 / MagSafe snap lock',
      '20W USB-C PD fast charging',
      'Soft-touch anti-scratch shell',
    ],
    compatibility: ['MagSafe Universal', 'USB-C'],
    dropRating: '1-Year Warranty',
    thickness: '13.5 mm pocket slim',
    specLabel: '10,000 mAh · Qi2',
    magsafe: true,
    countInStock: 50,
    rating: 4.8,
    reviewCount: 22,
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
    shortDescription: 'Active Noise Cancellation earbuds with spatial audio & 36-hour case.',
    description:
      'Balanced studio tuning with 42 dB adaptive ANC, dual-device multipoint Bluetooth 5.4, crystal-clear quad mics, and wireless charging matte case.',
    image: '/images/accessories/wireless-earbuds.svg',
    gallery: ['/images/accessories/wireless-earbuds.svg'],
    benefits: [
      '42 dB Active Noise Cancellation',
      '36-hour total playtime',
      'Bluetooth 5.4 multipoint',
      'Wireless charging pebble case',
    ],
    compatibility: ['Standard'],
    dropRating: '1-Year Warranty',
    thickness: 'Matte Pebble Case',
    specLabel: '42 dB ANC · BT 5.4',
    magsafe: false,
    countInStock: 45,
    rating: 4.7,
    reviewCount: 11,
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
    compareAtPrice: null,
    badge: null,
    shortDescription: 'Compact 65W Gallium Nitride fast wall charger with dual USB-C ports.',
    description:
      'Charge a laptop and flagship smartphone simultaneously in a pocketable matte graphite body engineered with smart thermal control and surge protection.',
    image: '/images/accessories/gan-charger.svg',
    gallery: ['/images/accessories/gan-charger.svg'],
    benefits: [
      '65W GaN high-efficiency power',
      'Dual USB-C PD fast ports',
      'Smart thermal protection',
      'Indian wall socket ready',
    ],
    compatibility: ['Universal USB-C'],
    dropRating: '1-Year Warranty',
    thickness: 'Pocket Compact',
    specLabel: '65W Dual USB-C',
    magsafe: false,
    countInStock: 60,
    rating: 4.9,
    reviewCount: 19,
    isBestSeller: true,
    isNewArrival: false,
    isFeatured: true,
    displayOrder: 5,
  },
  {
    name: 'Atelier MagSafe Card Wallet',
    slug: 'atelier-magsafe-card-wallet',
    sku: 'ACC-WLT-606',
    productType: 'accessory',
    category: 'Wallets',
    collectionSlug: 'accessories',
    price: 1499,
    compareAtPrice: 1899,
    badge: 'Sale',
    shortDescription: 'Full-grain sage leather magnetic wallet holding up to 3 cards.',
    description:
      'Hand-stitched RFID-shielded leather card wallet engineered with an ultra-strong N52 magnet array and quick-eject thumb slot.',
    image: '/images/accessories/magsafe-wallet.svg',
    gallery: ['/images/accessories/magsafe-wallet.svg'],
    benefits: [
      'Full-grain Italian leather',
      'Holds up to 3 cards + RFID shield',
      'Strong N52 magnetic snap',
      'Quick-access thumb cutout',
    ],
    compatibility: ['MagSafe Universal'],
    dropRating: '1-Year Warranty',
    thickness: '4.8 mm slim',
    specLabel: 'Italian Leather · RFID',
    magsafe: true,
    countInStock: 75,
    rating: 4.8,
    reviewCount: 16,
    isBestSeller: false,
    isNewArrival: true,
    isFeatured: true,
    displayOrder: 6,
  },
];

const run = async () => {
  try {
    await connectDB();

    let col = await Collection.findOne({ slug: 'accessories' });
    if (!col) {
      col = await Collection.create({
        name: 'Accessories',
        slug: 'accessories',
        eyebrow: 'GADGETS & TECH',
        description:
          'Smart watches, titanium smart rings, magnetic chargers, and everyday carry tech.',
        image: '/images/accessories/smart-watch.svg',
        featured: false,
        order: 9,
      });
      console.log('Created accessories collection.');
    }

    let added = 0;
    for (const item of starterAccessories) {
      const exists = await Product.findOne({ slug: item.slug });
      if (!exists) {
        await Product.create({ ...item, collectionRef: col._id });
        added += 1;
      }
    }
    console.log(`Accessories seed done. Added ${added} new items.`);
    await mongoose.connection.close();
    process.exit(0);
  } catch (err) {
    console.error('Seed accessories error:', err);
    process.exit(1);
  }
};

run();
