const mongoose = require('mongoose');

const customerLeadSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Must be a valid 10-digit Indian mobile number'],
    },
    name: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    email: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
    },
    city: {
      type: String,
      default: '',
      trim: true,
    },
    state: {
      type: String,
      default: '',
      trim: true,
    },
    sessionId: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    source: {
      type: String,
      enum: ['bag', 'buy', 'favorite', 'checkout'],
      default: 'bag',
    },
    lastProductName: {
      type: String,
      default: '',
      trim: true,
    },
    lastProductSlug: {
      type: String,
      default: '',
      trim: true,
    },
    wishlistCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CustomerLead', customerLeadSchema);
