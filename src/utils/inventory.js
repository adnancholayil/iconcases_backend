const Product = require('../models/Product');
const Order = require('../models/Order');
const Cart = require('../models/Cart');

/**
 * Atomically check & deduct stock for all items in an order.
 * Rolls back any already-decremented items if a later item lacks stock.
 */
async function deductOrderStock(orderItems = []) {
  const deducted = [];

  try {
    for (const item of orderItems) {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const productId = item.product;

      const updated = await Product.findOneAndUpdate(
        { _id: productId, countInStock: { $gte: qty } },
        { $inc: { countInStock: -qty } },
        { new: true }
      );

      if (!updated) {
        const current = await Product.findById(productId).select('name countInStock').lean();
        const available = current?.countInStock ?? 0;
        const name = current?.name || item.name || 'This item';
        const err = new Error(
          available <= 0
            ? `${name} is currently out of stock.`
            : `Only ${available} unit(s) of ${name} left in stock.`
        );
        err.statusCode = 400;
        throw err;
      }

      // Also decrement matching color variant stock if tracked
      let decrementedVariant = '';
      if (item.colorName && Array.isArray(updated.variants) && updated.variants.length > 0) {
        const match = updated.variants.find(
          (v) => v.name && v.name.toLowerCase() === String(item.colorName).toLowerCase()
        );
        if (match && typeof match.countInStock === 'number' && match.countInStock >= qty) {
          await Product.updateOne(
            { _id: productId, 'variants.name': match.name },
            { $inc: { 'variants.$.countInStock': -qty } }
          );
          decrementedVariant = match.name;
        }
      }

      deducted.push({ productId, qty, variantName: decrementedVariant });
    }
    return deducted;
  } catch (err) {
    // Roll back every successful deduction so inventory stays consistent
    for (const entry of deducted) {
      await Product.updateOne(
        { _id: entry.productId },
        { $inc: { countInStock: entry.qty } }
      ).catch(() => {});
      if (entry.variantName) {
        await Product.updateOne(
          { _id: entry.productId, 'variants.name': entry.variantName },
          { $inc: { 'variants.$.countInStock': entry.qty } }
        ).catch(() => {});
      }
    }
    throw err;
  }
}

/**
 * Idempotently restore stock for an order exactly once.
 * Uses an atomic guard on stockDeducted=true & stockRestored=false.
 */
async function restoreOrderStockOnce(orderId) {
  const locked = await Order.findOneAndUpdate(
    { _id: orderId, stockDeducted: true, stockRestored: { $ne: true } },
    { $set: { stockRestored: true, stockReservedUntil: null } },
    { new: true }
  );

  if (!locked) {
    return false;
  }

  for (const item of locked.items || []) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    await Product.updateOne(
      { _id: item.product },
      { $inc: { countInStock: qty } }
    ).catch(() => {});

    if (item.colorName) {
      await Product.updateOne(
        { _id: item.product, 'variants.name': item.colorName },
        { $inc: { 'variants.$.countInStock': qty } }
      ).catch(() => {});
    }
  }

  return true;
}

/**
 * Idempotently clear the cart linked to a verified paid order.
 */
async function clearOrderCartOnce(orderId) {
  const locked = await Order.findOneAndUpdate(
    { _id: orderId, cartCleared: { $ne: true } },
    { $set: { cartCleared: true } },
    { new: true }
  );
  if (!locked) return false;

  const filter = locked.user
    ? { user: locked.user }
    : locked.sessionId
      ? { sessionId: locked.sessionId }
      : null;

  if (filter) {
    await Cart.findOneAndUpdate(filter, { $set: { items: [] } }).catch(() => {});
  }
  return true;
}

/**
 * Release stock reservations for unpaid online orders past stockReservedUntil.
 */
async function releaseExpiredReservations() {
  const now = new Date();
  const expired = await Order.find({
    paymentGateway: 'phonepe',
    paymentStatus: 'Pending',
    stockDeducted: true,
    stockRestored: { $ne: true },
    stockReservedUntil: { $ne: null, $lt: now },
  })
    .select('_id orderNumber')
    .limit(50)
    .lean();

  let released = 0;
  for (const doc of expired) {
    const updated = await Order.findOneAndUpdate(
      {
        _id: doc._id,
        paymentStatus: 'Pending',
      },
      {
        $set: {
          paymentStatus: 'Failed',
          status: 'Cancelled',
          phonepeStatus: 'RESERVATION_EXPIRED',
        },
        $push: {
          'tracking.updates': {
            status: 'Cancelled',
            title: 'Payment Window Expired',
            location: 'Payment System',
            note: 'Online payment was not completed in time. Reserved items have been released.',
            timestamp: now,
          },
        },
      },
      { new: true }
    );
    if (updated) {
      await restoreOrderStockOnce(doc._id);
      released += 1;
    }
  }
  return released;
}

module.exports = {
  deductOrderStock,
  restoreOrderStockOnce,
  clearOrderCartOnce,
  releaseExpiredReservations,
};
