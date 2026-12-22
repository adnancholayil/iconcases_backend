const mongoose = require('mongoose');

const socialMediaSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['image', 'video'],
      required: true,
      default: 'image',
    },
    url: {
      type: String,
      required: [true, 'Media URL or uploaded image is required'],
      trim: true,
    },
    streamUrl: {
      type: String,
      default: '',
      trim: true,
    },
    thumbnail: {
      type: String,
      default: '',
      trim: true,
    },
    caption: {
      type: String,
      default: '',
      trim: true,
      maxlength: 220,
    },
    authorHandle: {
      type: String,
      default: '@iconstudio',
      trim: true,
      maxlength: 60,
    },
    platform: {
      type: String,
      enum: ['Instagram', 'YouTube', 'Customer', 'Studio'],
      default: 'Instagram',
    },
    productSlug: {
      type: String,
      default: '', // empty string means global (appears on all product pages)
      lowercase: true,
      trim: true,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SocialMedia', socialMediaSchema);
