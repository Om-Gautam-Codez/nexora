const db = require('../database/db');
const { formatDateTimeParts } = require('../utils/fileUtils');

const PERKS = [
  {
    key: 'premium_search',
    name: 'Premium Search Access',
    price: 199,
    currency: '₹',
    period: '/month',
    description: 'Exclusive premium files, folders, apps, videos, music and games.',
    grantsPremium: true
  },
  {
    key: 'priority_downloads',
    name: 'Priority Downloads',
    price: 99,
    currency: '₹',
    period: '/month',
    description: 'Faster download handling and priority queue.',
    grantsPremium: false
  },
  {
    key: 'nexora_pro_bundle',
    name: 'NEXORA Pro Bundle',
    price: 499,
    currency: '₹',
    period: '/month',
    description: 'Everything in Premium + Priority + extra perks.',
    grantsPremium: true
  }
];

function getPerks() {
  return PERKS.map(function (p) { return { ...p }; });
}

function getActiveSubscription(userId) {
  const row = db.get(
    "SELECT * FROM subscriptions WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1",
    [userId]
  );
  if (!row) return null;
  if (row.expires_at) {
    const exp = new Date(row.expires_at).getTime();
    if (!isNaN(exp) && exp < Date.now()) return null;
  }
  return row;
}

function getSubscriptionStatus(userId) {
  const active = getActiveSubscription(userId);
  return { isPremium: !!active, active };
}

function isPremium(userId) {
  return getSubscriptionStatus(userId).isPremium;
}

function purchasePlan(userId, planKey) {
  const perk = PERKS.find(function (p) { return p.key === planKey; });
  if (!perk) return { success: false, error: 'Unknown plan.' };

  const { dateStr, timeStr, iso } = formatDateTimeParts(new Date());

  const purchaseRes = db.run(
    'INSERT INTO purchases (user_id, item_name, price, currency, purchase_date, purchase_time, purchased_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [userId, perk.name, perk.price, perk.currency, dateStr, timeStr, iso]
  );
  const purchase = db.get('SELECT * FROM purchases WHERE id = ?', [purchaseRes.lastInsertRowid]);

  if (perk.grantsPremium) {
    db.run("UPDATE subscriptions SET status = 'replaced' WHERE user_id = ? AND status = 'active'", [userId]);
    const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    db.run(
      'INSERT INTO subscriptions (user_id, plan_name, status, started_at, expires_at, price, currency) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userId, perk.name, 'active', iso, expires, perk.price, perk.currency]
    );
  }

  return { success: true, purchase, subscriptionStatus: getSubscriptionStatus(userId) };
}

function cancelSubscription(userId) {
  db.run("UPDATE subscriptions SET status = 'cancelled' WHERE user_id = ? AND status = 'active'", [userId]);
  return { success: true, subscriptionStatus: getSubscriptionStatus(userId) };
}

function listPurchases(userId) {
  return db.all(
    'SELECT * FROM purchases WHERE user_id = ? ORDER BY purchased_at DESC',
    [userId]
  );
}

module.exports = {
  getPerks,
  getSubscriptionStatus,
  isPremium,
  purchasePlan,
  cancelSubscription,
  listPurchases
};
