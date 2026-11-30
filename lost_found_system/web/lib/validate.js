// Application-level validation. The database enforces the same rules again
// (CHECK constraints, ENUMs, foreign keys, triggers), so bad data is stopped
// even if someone bypasses the website.
import { HttpError } from './api';

export function str(v, name, { min = 0, max = 1000, required = true } = {}) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) {
    if (required) throw new HttpError(400, `${name} is required`);
    return null;
  }
  if (s.length < min) throw new HttpError(400, `${name} must be at least ${min} characters`);
  if (s.length > max) throw new HttpError(400, `${name} must be at most ${max} characters`);
  return s;
}

export function oneOf(v, name, values) {
  if (!values.includes(v)) throw new HttpError(400, `${name} must be one of ${values.join(', ')}`);
  return v;
}

export function int(v, name, { required = true } = {}) {
  if (v === undefined || v === null || v === '') {
    if (required) throw new HttpError(400, `${name} is required`);
    return null;
  }
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `${name} is invalid`);
  return n;
}

export function date(v, name) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) throw new HttpError(400, `${name} must be a date (YYYY-MM-DD)`);
  return v;
}

export function email(v) {
  const s = str(v, 'E-mail', { max: 120 }).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) throw new HttpError(400, 'E-mail address is not valid');
  return s;
}

// at least 8 chars with a letter, a digit and a symbol
export function password(v) {
  const s = typeof v === 'string' ? v : '';
  if (s.length < 8 || !/[A-Za-z]/.test(s) || !/\d/.test(s) || !/[^A-Za-z0-9]/.test(s))
    throw new HttpError(400, 'Password needs at least 8 characters with a letter, a number and a symbol');
  if (s.length > 72) throw new HttpError(400, 'Password is too long (bcrypt uses at most 72 bytes)');
  return s;
}
