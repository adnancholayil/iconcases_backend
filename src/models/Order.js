const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    name: { type: String, required: true },
    slug: { type: String, required: true },
    image: { type: String, required: true },
    price: { type: Number, required: true },
    deviceModel: { type: String, default: 'iPhone 16 Pro' },
    colorName: { type: String, default: '' },
    purchaseOption: { type: String, default: 'Case Only' },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const trackingUpdateSchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    title: { type: String, required: true },
    location: { type: String, default: '' },
    note: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    sessionId: {
      type: String,
      default: null,
    },
    items: {
      type: [orderItemSchema],
      required: true,
    },
    shippingAddress: {
      fullName: { type: String, required: true },
      phone: { type: String, required: true },
      email: { type: String, default: '' },
      address: { type: String, required: true },
      landmark: { type: String, default: '' },
      city: { type: String, required: true },
      state: { type: String, required: true },
      postalCode: { type: String, required: true },
      addressType: { type: String, enum: ['Home', 'Work'], default: 'Home' },
      country: { type: String, default: 'India' },
    },
    paymentMethod: {
      type: String,
      enum: [
        'PhonePe / Net Banking',
        'UPI / QR (Free)',
        'Cash on Delivery',
        'Card',
        'Express Pay',
      ],
      default: 'PhonePe / Net Banking',
    },
    paymentGateway: {
      type: String,
      enum: ['phonepe', 'upi_direct', 'cod', 'legacy'],
      default: 'phonepe',
    },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Verification Pending', 'Paid', 'Failed', 'Refunded'],
      default: 'Pending',
    },
    paymentReference: {
      type: String,
      default: '',
      trim: true,
    },
    phonepeTxnId: {
      type: String,
      default: '',
      trim: true,
    },
    phonepeStatus: {
      type: String,
      default: '',
      trim: true,
    },
    paymentEventIds: {
      type: [String],
      default: [],
    },
    lastPaymentCheckAt: {
      type: Date,
      default: null,
    },
    stockDeducted: {
      type: Boolean,
      default: false,
    },
    stockRestored: {
      type: Boolean,
      default: false,
    },
    stockReservedUntil: {
      type: Date,
      default: null,
    },
    cartCleared: {
      type: Boolean,
      default: false,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    idempotencyKey: {
      type: String,
      default: null,
      index: true,
      sparse: true,
    },
    cancelRequest: {
      status: {
        type: String,
        enum: ['none', 'requested', 'approved', 'rejected'],
        default: 'none',
      },
      reason: { type: String, default: '', trim: true },
      note: { type: String, default: '', trim: true },
      adminNote: { type: String, default: '', trim: true },
      requestedAt: { type: Date, default: null },
      resolvedAt: { type: Date, default: null },
    },
    returnRequest: {
      status: {
        type: String,
        enum: ['none', 'requested', 'approved', 'rejected'],
        default: 'none',
      },
      type: {
        type: String,
        enum: ['return', 'exchange'],
        default: 'return',
      },
      reason: { type: String, default: '', trim: true },
      note: { type: String, default: '', trim: true },
      adminNote: { type: String, default: '', trim: true },
      requestedAt: { type: Date, default: null },
      resolvedAt: { type: Date, default: null },
    },
    subtotal: { type: Number, required: true },
    discountCode: { type: String, default: null },
    discountAmount: { type: Number, default: 0 },
    shippingPrice: { type: Number, required: true, default: 0 },
    codFee: { type: Number, required: true, default: 0 },
    taxPrice: { type: Number, required: true, default: 0 },
    totalPrice: { type: Number, required: true },
    status: {
      type: String,
      enum: [
        'Confirmed',
        'Processing',
        'Packed',
        'Shipped',
        'Out for Delivery',
        'Delivered',
        'Cancelled',
      ],
      default: 'Confirmed',
    },
    tracking: {
      courier: { type: String, default: '' },
      trackingId: { type: String, default: '' },
      trackingUrl: { type: String, default: '' },
      estimatedDelivery: { type: Date, default: null },
      updates: {
        type: [trackingUpdateSchema],
        default: [],
      },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);
