// Input validation helpers used by controllers. Each returns a cleaned value or throws a 400.
import { badRequest } from './httpError.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PH_MOBILE_RE = /^(09|\+639)\d{9}$/;

export function requireString(value, field, { min = 1, max = 200 } = {}) {
  if (typeof value !== 'string') throw badRequest(`${field} is required`);
  const trimmed = value.trim();
  if (trimmed.length < min) throw badRequest(`${field} must be at least ${min} characters`);
  if (trimmed.length > max) throw badRequest(`${field} must be at most ${max} characters`);
  return trimmed;
}

export function optionalString(value, field, opts) {
  if (value === undefined || value === null || value === '') return null;
  return requireString(value, field, opts);
}

export function requireEmail(value) {
  const email = requireString(value, 'Email', { max: 120 }).toLowerCase();
  if (!EMAIL_RE.test(email)) throw badRequest('Email address is not valid');
  return email;
}

export function requirePassword(value) {
  if (typeof value !== 'string' || value.length < 8) {
    throw badRequest('Password must be at least 8 characters');
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    throw badRequest('Password must contain letters and numbers');
  }
  return value;
}

export function optionalPhone(value) {
  if (value === undefined || value === null || value === '') return null;
  const phone = String(value).replace(/[\s-]/g, '');
  if (!PH_MOBILE_RE.test(phone)) throw badRequest('Phone must be a PH mobile number like 09171234567');
  return phone;
}

export function requireNumber(value, field, { min = -Infinity, max = Infinity } = {}) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) throw badRequest(`${field} must be a number`);
  if (n < min || n > max) throw badRequest(`${field} must be between ${min} and ${max}`);
  return n;
}

export function requireId(value, field = 'id') {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw badRequest(`${field} must be a positive whole number`);
  return n;
}

export function requireOneOf(value, field, allowed) {
  if (!allowed.includes(value)) throw badRequest(`${field} must be one of: ${allowed.join(', ')}`);
  return value;
}

// Pick only the listed keys that are present in body (for partial PUT updates).
export const pickDefined = (body, keys) =>
  Object.fromEntries(Object.entries(body ?? {}).filter(([k, v]) => keys.includes(k) && v !== undefined));
