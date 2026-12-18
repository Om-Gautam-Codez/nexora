const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../database/db');
const { getStoragePaths } = require('../config/config');
const { validateSignupPayload, validatePassword } = require('../utils/validation');

function generateSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function hashSecret(secret, salt) {
  return crypto.scryptSync(secret, salt, 64).toString('hex');
}

function safeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    createdAt: row.created_at
  };
}

async function createUser(payload) {
  const { name, phone, email, password, recoveryPhrase } = payload || {};

  const validation = validateSignupPayload({ name, phone, email, password, recoveryPhrase });
  if (!validation.valid) {
    return {
      success: false,
      error: 'Please fix the highlighted fields.',
      fieldErrors: validation.fieldErrors
    };
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = phone.trim();

  const existingName = db.get('SELECT id FROM users WHERE name = ? COLLATE NOCASE', [cleanName]);
  if (existingName) {
    return {
      success: false,
      error: 'This name is already taken.',
      fieldErrors: { name: 'This name is already taken.' }
    };
  }

  const existingEmail = db.get('SELECT id FROM users WHERE email = ? COLLATE NOCASE', [cleanEmail]);
  if (existingEmail) {
    return {
      success: false,
      error: 'This email is already registered.',
      fieldErrors: { email: 'This email is already registered.' }
    };
  }

  const passwordSalt = generateSalt();
  const passwordHash = hashSecret(password, passwordSalt);

  const recoverySalt = generateSalt();
  const recoveryHash = hashSecret(recoveryPhrase.trim(), recoverySalt);

  const createdAt = new Date().toISOString();

  const result = db.run(
    'INSERT INTO users (name, phone, email, password_hash, password_salt, recovery_hash, recovery_salt, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [cleanName, cleanPhone, cleanEmail, passwordHash, passwordSalt, recoveryHash, recoverySalt, createdAt]
  );

  const row = db.get('SELECT * FROM users WHERE id = ?', [result.lastInsertRowid]);
  return { success: true, user: safeUser(row) };
}

async function loginUser(payload) {
  const { name, password } = payload || {};

  if (!name || !password) {
    return { success: false, error: 'Name and password are required.' };
  }

  const row = db.get('SELECT * FROM users WHERE name = ? COLLATE NOCASE', [name.trim()]);
  if (!row) {
    return { success: false, error: 'Invalid name or password.' };
  }

  const candidateHash = hashSecret(password, row.password_salt);
  const storedBuf = Buffer.from(row.password_hash, 'hex');
  const candidateBuf = Buffer.from(candidateHash, 'hex');

  if (storedBuf.length !== candidateBuf.length || !crypto.timingSafeEqual(storedBuf, candidateBuf)) {
    return { success: false, error: 'Invalid name or password.' };
  }

  return { success: true, user: safeUser(row) };
}

function getUserById(userId) {
  const row = db.get('SELECT * FROM users WHERE id = ?', [userId]);
  return safeUser(row);
}

function changePassword(userId, payload) {
  const data = payload || {};
  const mode = data.mode;
  const newPassword = data.newPassword;
  const newPasswordConfirm = data.newPasswordConfirm;

  if (!newPassword) return { success: false, error: 'New password is required.' };
  if (newPassword !== newPasswordConfirm) return { success: false, error: 'New passwords do not match.' };

  const passResult = validatePassword(newPassword);
  if (!passResult.valid) return { success: false, error: passResult.errors.join(' ') };

  const row = db.get('SELECT * FROM users WHERE id = ?', [userId]);
  if (!row) return { success: false, error: 'User not found.' };

  if (mode === 'old') {
    const oldPassword = data.oldPassword;
    const oldPasswordConfirm = data.oldPasswordConfirm;
    if (!oldPassword || !oldPasswordConfirm) {
      return { success: false, error: 'Please enter your current password twice.' };
    }
    if (oldPassword !== oldPasswordConfirm) {
      return { success: false, error: 'Current passwords do not match.' };
    }
    const candidateHash = hashSecret(oldPassword, row.password_salt);
    const storedBuf = Buffer.from(row.password_hash, 'hex');
    const candidateBuf = Buffer.from(candidateHash, 'hex');
    if (storedBuf.length !== candidateBuf.length || !crypto.timingSafeEqual(storedBuf, candidateBuf)) {
      return { success: false, error: 'Current password is incorrect.' };
    }
  } else if (mode === 'phrase') {
    const recoveryPhrase = data.recoveryPhrase;
    if (!recoveryPhrase) return { success: false, error: 'Recovery phrase is required.' };
    const candidateHash = hashSecret(String(recoveryPhrase).trim(), row.recovery_salt);
    const storedBuf = Buffer.from(row.recovery_hash, 'hex');
    const candidateBuf = Buffer.from(candidateHash, 'hex');
    if (storedBuf.length !== candidateBuf.length || !crypto.timingSafeEqual(storedBuf, candidateBuf)) {
      return { success: false, error: 'Recovery phrase is incorrect.' };
    }
  } else {
    return { success: false, error: 'Unknown verification mode.' };
  }

  const newSalt = generateSalt();
  const newHash = hashSecret(newPassword, newSalt);
  db.run('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?', [newHash, newSalt, userId]);
  return { success: true };
}

function deleteUserAccount(userId) {
  const row = db.get('SELECT * FROM users WHERE id = ?', [userId]);
  if (!row) return { success: false, error: 'User not found.' };

  db.run('DELETE FROM items WHERE user_id = ?', [userId]);
  db.run('DELETE FROM folders WHERE user_id = ?', [userId]);
  db.run('DELETE FROM downloads WHERE user_id = ?', [userId]);
  db.run('DELETE FROM purchases WHERE user_id = ?', [userId]);
  db.run('DELETE FROM subscriptions WHERE user_id = ?', [userId]);
  db.run('DELETE FROM archive_settings WHERE user_id = ?', [userId]);
  db.run('DELETE FROM users WHERE id = ?', [userId]);

  try {
    const paths = getStoragePaths();
    const userRoot = path.join(paths.uploads, String(userId));
    fs.rmSync(userRoot, { recursive: true, force: true });
  } catch (err) {
    console.warn('[deleteUserAccount] physical cleanup failed:', err.message);
  }

  return { success: true };
}

module.exports = {
  createUser,
  loginUser,
  safeUser,
  getUserById,
  changePassword,
  deleteUserAccount
};
