// Authentication: bcrypt password hashes in MySQL + a signed JWT in an httpOnly cookie.
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { env } from './env';

export const COOKIE = 'lf_session';
const MAX_AGE = 60 * 60 * 8; // 8 hours

function key() {
  const secret = env('JWT_SECRET');
  if (secret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  return new TextEncoder().encode(secret);
}

export async function signSession(user) {
  return new SignJWT({ name: user.full_name, role: user.role, email: user.email })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.user_id))
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());
}

export async function verifySession(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ['HS256'] });
    return { id: Number(payload.sub), name: payload.name, role: payload.role, email: payload.email };
  } catch {
    return null;
  }
}

export function cookieOptions() {
  return {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: MAX_AGE,
    // set COOKIE_SECURE=true in .env when the site is served over HTTPS
    secure: env('COOKIE_SECURE', 'false') === 'true',
  };
}

export async function getSession() {
  const store = await cookies();
  return verifySession(store.get(COOKIE)?.value);
}
