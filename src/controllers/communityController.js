const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');

const Review = require('../models/Review');
const SocialMedia = require('../models/SocialMedia');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const execFileAsync = promisify(execFile);
const REVIEW_UPLOAD_DIR = path.resolve(__dirname, '../../../frontend/public/uploads');
const MAX_REVIEW_VIDEO_SECONDS = 5;
const ALLOWED_IMAGE_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/heif': 'heif',
};
const ALLOWED_VIDEO_EXT = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/ogg': 'ogv',
  'video/3gpp': '3gp',
  'video/x-m4v': 'm4v',
};

// Helper: recalculate product average rating & review count
const recalcProductRating = async (productId) => {
  const stats = await Review.aggregate([
    { $match: { product: productId, isApproved: true } },
    {
      $group: {
        _id: '$product',
        avgRating: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  if (stats.length > 0) {
    await Product.findByIdAndUpdate(productId, {
      rating: Number(stats[0].avgRating.toFixed(1)),
      reviewCount: stats[0].count,
    });
  }
};

// @desc    Get approved reviews + rating breakdown for a product
// @route   GET /api/products/:slug/reviews
// @access  Public
const getProductReviews = asyncHandler(async (req, res) => {
  const slug = req.params.slug.toLowerCase();
  const reviews = await Review.find({ productSlug: slug, isApproved: true })
    .sort({ createdAt: -1 })
    .lean();

  const total = reviews.length;
  const average =
    total > 0
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / total).toFixed(1))
      : 0;

  const breakdown = [5, 4, 3, 2, 1].map((star) => {
    const count = reviews.filter((r) => Math.round(r.rating) === star).length;
    return {
      star,
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
    };
  });

  res.json({
    success: true,
    data: {
      reviews,
      total,
      average,
      breakdown,
    },
  });
});

// @desc    Submit a customer review for a product
// @route   POST /api/products/:slug/reviews
// @access  Public
const createProductReview = asyncHandler(async (req, res) => {
  const slug = req.params.slug.toLowerCase();
  const product = await Product.findOne({ slug });
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const { authorName, rating, title, comment, deviceModel, photos, videos } = req.body;
  if (!authorName || !comment || !rating) {
    throw new ApiError(400, 'Please enter your name, rating, and review comment.');
  }

  const numRating = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));

  const review = await Review.create({
    product: product._id,
    productSlug: product.slug,
    authorName: String(authorName).trim(),
    rating: numRating,
    title: String(title || '').trim(),
    comment: String(comment).trim(),
    deviceModel: String(deviceModel || product.compatibility?.[0] || 'iPhone 16 Pro').trim(),
    photos: Array.isArray(photos) ? photos.filter(Boolean).slice(0, 4) : [],
    videos: Array.isArray(videos) ? videos.filter(Boolean).slice(0, 1) : [],
    verified: true,
    isApproved: true,
  });

  await recalcProductRating(product._id);

  res.status(201).json({
    success: true,
    data: review,
  });
});

// @desc    Upload & compress review photo (to WebP) or short video (<=5s H.264 MP4)
// @route   POST /api/products/:slug/reviews/media
// @access  Public (rate-limited)
const uploadReviewMedia = asyncHandler(async (req, res) => {
  const slug = req.params.slug.toLowerCase();
  const product = await Product.findOne({ slug }).select('_id slug').lean();
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const mime = String(req.headers['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();

  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw new ApiError(400, 'Please choose a photo or video file.');
  }

  fs.mkdirSync(REVIEW_UPLOAD_DIR, { recursive: true });
  const id = crypto.randomBytes(4).toString('hex');

  const safeUnlink = (filePath) => {
    try {
      if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // Ignore cleanup errors
    }
  };

  // ===== PHOTO → COMPRESSED WEBP =====
  if (mime.startsWith('image/')) {
    const ext = ALLOWED_IMAGE_EXT[mime];
    if (!ext) {
      throw new ApiError(400, `Unsupported image format (${mime}).`);
    }
    if (req.body.length > 12 * 1024 * 1024) {
      throw new ApiError(400, 'Photo must be smaller than 12 MB.');
    }

    const tmpIn = path.join(os.tmpdir(), `rev-img-${id}.${ext}`);
    const outName = `r${id}.webp`;
    const outPath = path.join(REVIEW_UPLOAD_DIR, outName);

    fs.writeFileSync(tmpIn, req.body);
    try {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-loglevel',
          'error',
          '-i',
          tmpIn,
          '-vf',
          "scale='min(1440,iw)':'min(1440,ih)':force_original_aspect_ratio=decrease",
          '-frames:v',
          '1',
          '-c:v',
          'libwebp',
          '-q:v',
          '86',
          '-compression_level',
          '6',
          outPath,
        ],
        { timeout: 15000 }
      );
    } catch (err) {
      // Fallback only if source is already valid WebP
      if (mime === 'image/webp') {
        fs.writeFileSync(outPath, req.body);
      } else {
        safeUnlink(tmpIn);
        safeUnlink(outPath);
        throw new ApiError(400, 'Could not convert photo to WebP. Please try a JPG or PNG.');
      }
    } finally {
      safeUnlink(tmpIn);
    }

    const stats = fs.statSync(outPath);
    return res.status(201).json({
      success: true,
      data: {
        type: 'image',
        url: `/uploads/${outName}`,
        format: 'webp',
        sizeBytes: stats.size,
      },
    });
  }

  // ===== VIDEO → STRICT MAX 5s COMPRESSED MP4 =====
  if (mime.startsWith('video/')) {
    const ext = ALLOWED_VIDEO_EXT[mime];
    if (!ext) {
      throw new ApiError(400, `Unsupported video format (${mime}).`);
    }
    if (req.body.length > 25 * 1024 * 1024) {
      throw new ApiError(400, 'Video must be smaller than 25 MB.');
    }

    const tmpIn = path.join(os.tmpdir(), `rev-vid-${id}.${ext}`);
    const outName = `r${id}.mp4`;
    const outPath = path.join(REVIEW_UPLOAD_DIR, outName);

    fs.writeFileSync(tmpIn, req.body);
    let duration = 0;
    try {
      const { stdout } = await execFileAsync(
        'ffprobe',
        [
          '-v',
          'error',
          '-show_entries',
          'format=duration',
          '-of',
          'default=noprint_wrappers=1:nokey=1',
          tmpIn,
        ],
        { timeout: 10000 }
      );
      duration = parseFloat(String(stdout).trim()) || 0;

      if (duration > MAX_REVIEW_VIDEO_SECONDS + 0.8) {
        throw new ApiError(
          400,
          `Review videos must be ${MAX_REVIEW_VIDEO_SECONDS} seconds or shorter (yours is ${duration.toFixed(1)}s).`
        );
      }

      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-loglevel',
          'error',
          '-i',
          tmpIn,
          '-t',
          String(MAX_REVIEW_VIDEO_SECONDS),
          '-vf',
          "scale='min(720,iw)':'min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '28',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          '-c:a',
          'aac',
          '-b:a',
          '96k',
          outPath,
        ],
        { timeout: 30000 }
      );
    } catch (err) {
      safeUnlink(outPath);
      if (err instanceof ApiError) throw err;
      throw new ApiError(400, 'Could not compress video. Please upload a short MP4/MOV/WebM clip.');
    } finally {
      safeUnlink(tmpIn);
    }

    const stats = fs.statSync(outPath);
    return res.status(201).json({
      success: true,
      data: {
        type: 'video',
        url: `/uploads/${outName}`,
        format: 'mp4',
        duration: Number(Math.min(MAX_REVIEW_VIDEO_SECONDS, duration || MAX_REVIEW_VIDEO_SECONDS).toFixed(1)),
        sizeBytes: stats.size,
      },
    });
  }

  throw new ApiError(400, 'Only image or video files are allowed.');
});

// @desc    Get active social & user media specifically assigned to a product
// @route   GET /api/storefront/media
// @access  Public
const getSocialMedia = asyncHandler(async (req, res) => {
  const slug = (req.query.productSlug || '').toLowerCase().trim();
  const filter = { isActive: true };
  if (slug) {
    filter.productSlug = slug;
  }

  const items = await SocialMedia.find(filter)
    .sort({ order: 1, createdAt: -1 })
    .limit(12)
    .lean();

  res.json({
    success: true,
    count: items.length,
    data: items,
  });
});

module.exports = {
  getProductReviews,
  createProductReview,
  uploadReviewMedia,
  getSocialMedia,
  recalcProductRating,
};
