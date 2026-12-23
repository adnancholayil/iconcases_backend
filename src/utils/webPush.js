const webpush = require('web-push');
const SiteSettings = require('../models/SiteSettings');
const PushSubscription = require('../models/PushSubscription');

let cachedKeys = null;
let configured = false;

async function ensureVapidKeys() {
  if (cachedKeys && configured) return cachedKeys;

  const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject =
    (process.env.VAPID_SUBJECT || '').trim() || 'mailto:iconcasesindia@gmail.com';

  if (envPub && envPriv) {
    cachedKeys = { publicKey: envPub, privateKey: envPriv, subject };
  } else {
    let settings = await SiteSettings.findOne({ key: 'default' }).select(
      '+pushKeys.publicKey +pushKeys.privateKey'
    );
    if (!settings) {
      settings = new SiteSettings({ key: 'default' });
    }
    if (!settings.pushKeys?.publicKey || !settings.pushKeys?.privateKey) {
      const generated = webpush.generateVAPIDKeys();
      settings.pushKeys = {
        publicKey: generated.publicKey,
        privateKey: generated.privateKey,
      };
      await settings.save();
    }
    cachedKeys = {
      publicKey: settings.pushKeys.publicKey,
      privateKey: settings.pushKeys.privateKey,
      subject,
    };
  }

  webpush.setVapidDetails(
    cachedKeys.subject,
    cachedKeys.publicKey,
    cachedKeys.privateKey
  );
  configured = true;
  return cachedKeys;
}

async function getVapidPublicKey() {
  const keys = await ensureVapidKeys();
  return keys.publicKey;
}

async function sendPushToAllAdmins(payload = {}, options = {}) {
  const keys = await ensureVapidKeys();
  if (!keys?.publicKey) return { sent: 0, failed: 0, removed: 0 };

  const filter = options.endpoint ? { endpoint: options.endpoint } : {};
  const subs = await PushSubscription.find(filter).lean();
  if (subs.length === 0) return { sent: 0, failed: 0, removed: 0 };

  const message = JSON.stringify({
    title: payload.title || 'Icon Admin Alert',
    body: payload.body || 'Open Admin Console for details.',
    url: payload.url || '/adnangalaxy/orders',
    tag: payload.tag || `icon-admin-${Date.now()}`,
    icon: payload.icon || '/icons/icon-192.png',
    badge: payload.badge || '/icons/icon-192.png',
    timestamp: Date.now(),
  });

  let sent = 0;
  let failed = 0;
  let removed = 0;

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          message,
          { TTL: 3600, urgency: 'high' }
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        // Remove expired / unsubscribed mobile push endpoints cleanly
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await PushSubscription.deleteOne({ _id: sub._id }).catch(() => {});
          removed += 1;
        }
      }
    })
  );

  return { sent, failed, removed };
}

module.exports = {
  ensureVapidKeys,
  getVapidPublicKey,
  sendPushToAllAdmins,
};
