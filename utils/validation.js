const { PASSWORD_RULES, EMAIL_REGEX, PHONE_REGEX } = require('./constants');

function validateName(name) {
  if (!name || typeof name !== 'string') return 'Name is required.';
  const trimmed = name.trim();
  if (trimmed.length < 2) return 'Name must be at least 2 characters.';
  if (trimmed.length > 40) return 'Name must be 40 characters or less.';
  if (!/^[a-zA-Z0-9 _.-]+$/.test(trimmed)) {
    return 'Name can only contain letters, numbers, spaces, dot, dash, underscore.';
  }
  return null;
}

function validatePhone(phone) {
  if (!phone || typeof phone !== 'string') return 'Phone number is required.';
  const cleaned = phone.trim();
  if (!PHONE_REGEX.test(cleaned)) return 'Phone number must be exactly 10 digits after +91.';
  return null;
}

function validateEmail(email) {
  if (!email || typeof email !== 'string') return 'Email is required.';
  if (!EMAIL_REGEX.test(email.trim())) return 'Please enter a valid email address.';
  return null;
}

function validatePassword(password) {
  if (typeof password !== 'string') {
    return { valid: false, errors: ['Password is required.'], checks: {} };
  }
  const checks = {};
  const errors = [];
  for (const rule of PASSWORD_RULES) {
    const ok = rule.test(password);
    checks[rule.key] = ok;
    if (!ok) errors.push(rule.label);
  }
  return { valid: errors.length === 0, errors, checks };
}

function validateRecoveryPhrase(phrase) {
  if (!phrase || typeof phrase !== 'string') return 'Recovery phrase is required.';
  const trimmed = phrase.trim();
  if (trimmed.length < 8) return 'Recovery phrase must be at least 8 characters.';
  const words = trimmed.split(/\s+/);
  if (words.length < 2) return 'Recovery phrase must contain at least 2 words.';
  return null;
}

function validateSignupPayload(payload) {
  const data = payload || {};
  const fieldErrors = {};

  const nameErr = validateName(data.name);
  if (nameErr) fieldErrors.name = nameErr;

  const phoneErr = validatePhone(data.phone);
  if (phoneErr) fieldErrors.phone = phoneErr;

  const emailErr = validateEmail(data.email);
  if (emailErr) fieldErrors.email = emailErr;

  const passResult = validatePassword(data.password);
  if (!passResult.valid) fieldErrors.password = passResult.errors.join(' ');

  const recErr = validateRecoveryPhrase(data.recoveryPhrase);
  if (recErr) fieldErrors.recoveryPhrase = recErr;

  return {
    valid: Object.keys(fieldErrors).length === 0,
    fieldErrors
  };
}

module.exports = {
  validateName,
  validatePhone,
  validateEmail,
  validatePassword,
  validateRecoveryPhrase,
  validateSignupPayload
};
