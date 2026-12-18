const COUNTRY_CODE = '+91';

const SPECIAL_CHAR_REGEX = /[!@#$%^&*()_\-+=\[\]{};':"\\|,.<>\/?~`]/;

const PASSWORD_RULES = [
  { key: 'length',  label: 'Minimum 8 characters',                test: (v) => v.length >= 8 },
  { key: 'upper',   label: 'At least 1 uppercase letter (A-Z)',   test: (v) => /[A-Z]/.test(v) },
  { key: 'lower',   label: 'At least 1 lowercase letter (a-z)',   test: (v) => /[a-z]/.test(v) },
  { key: 'number',  label: 'At least 1 number (0-9)',             test: (v) => /[0-9]/.test(v) },
  { key: 'special', label: 'At least 1 special character (!@#$...)', test: (v) => SPECIAL_CHAR_REGEX.test(v) }
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\d{10}$/;

module.exports = { COUNTRY_CODE, SPECIAL_CHAR_REGEX, PASSWORD_RULES, EMAIL_REGEX, PHONE_REGEX };
