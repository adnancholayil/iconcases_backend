const fs = require('fs');
const path = require('path');
const express = require('express');
const zlib = require('zlib');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const productRoutes = require('./routes/productRoutes');
const collectionRoutes = require('./routes/collectionRoutes');
const cartRoutes = require('./routes/cartRoutes');
const authRoutes = require('./routes/authRoutes');
const orderRoutes = require('./routes/orderRoutes');
const newsletterRoutes = require('./routes/newsletterRoutes');
const storefrontRoutes = require('./routes/storefrontRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const UPLOAD_ROOT = require('./config/uploadDir');

const app = express();

// Trust first proxy (Render / Railway / Vercel) so rate-limit reads real client IPs
app.set('trust proxy', 1);

// Build allowed CORS origins from comma-separated CLIENT_URL + Vercel previews + local dev
const configuredOrigins = String(process.env.CLIENT_URL || '')
  .split(',')
  .map((s) => s.trim().replace(/\/$/, ''))
  .filter(Boolean);
const localDevOrigins = ['http://localhost:3000', 'http://127.0.0.1:3000'];

// Security & middleware
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true); // server-to-server / curl / health checks
      const clean = origin.replace(/\/$/, '');
      if (
        configuredOrigins.length === 0 ||
        configuredOrigins.includes(clean) ||
        localDevOrigins.includes(clean) ||
        /\.vercel\.app$/i.test(new URL(clean).hostname)
      ) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'x-session-id'],
  })
);
app.use(express.json({ limit: '16mb' }));
app.use(express.urlencoded({ extended: true }));

// Unified single uploads folder for all images (WebP) and videos (MP4)
// Served directly with HTTP 206 byte-range support & 1-year immutable cache
app.use(
  '/uploads',
  express.static(UPLOAD_ROOT, {
    acceptRanges: true,
    maxAge: '365d',
    immutable: true,
  })
);

// Lightweight zero-dependency gzip compression for JSON API responses (>1KB)
app.use((req, res, next) => {
  const accept = req.headers['accept-encoding'] || '';
  if (!accept.includes('gzip')) return next();
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    const raw = JSON.stringify(body);
    if (raw.length < 1024) {
      return originalJson(body);
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    zlib.gzip(raw, (err, compressed) => {
      if (err) {
        res.removeHeader('Content-Encoding');
        return res.send(raw);
      }
      return res.send(compressed);
    });
  };
  next();
});

// Fast HTTP caching for public read-only catalog endpoints
app.use('/api', (req, res, next) => {
  if (
    req.method === 'GET' &&
    (req.path.startsWith('/products') ||
      req.path.startsWith('/collections') ||
      req.path.startsWith('/storefront'))
  ) {
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
  }
  next();
});

if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    service: 'icon-api',
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

// Mount API routes
app.use('/api/products', productRoutes);
app.use('/api/collections', collectionRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/newsletter', newsletterRoutes);
app.use('/api/storefront', storefrontRoutes);
app.use('/api/admin', adminRoutes);

// Error handling
app.use(notFound);
app.use(errorHandler);

module.exports = app;
