const mongoose = require('mongoose');

const otpChallengeSchema = new mongoose.Schema(
  {
    identifier: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    channel: {
      type: String,
      enum: ['email', 'phone'],
      required: true,
    },
    codeHash: {
      type: String,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    maxAttempts: {
      type: Number,
      default: 5,
    },
    resendAvailableAt: {
      type: Date,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // MongoDB TTL auto-cleanup
    },
    consumedAt: {
      type: Date,
      default: null,
    },
    ip: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

otpChallengeSchema.index({ identifier: 1, consumedAt: 1, expiresAt: 1 });

module.exports = mongoose.model('OtpChallenge', otpChallengeSchema);
