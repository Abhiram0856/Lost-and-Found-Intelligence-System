import bcrypt from 'bcryptjs';
import { route, body, ok, HttpError } from '@/lib/api';
import { query, one } from '@/lib/db';
import { signSession, COOKIE, cookieOptions } from '@/lib/auth';
import { email as vEmail, str } from '@/lib/validate';

const MAX_FAILURES = 5;      // per e-mail
const WINDOW_MIN = 15;       // minutes
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-not-a-password', 10);

// POST /api/auth/login  { email, password }
export const POST = route(async (req) => {
  const b = await body(req);
  const email = vEmail(b.email);
  const password = str(b.password, 'Password', { max: 200 });
  const ip = (req.headers.get('x-forwarded-for') || '127.0.0.1').split(',')[0].trim().slice(0, 45);

  // brute-force protection, counted by a stored function
  const { failures } = await one('SELECT fn_failed_logins(?, ?) AS failures', [email, WINDOW_MIN]);
  if (failures >= MAX_FAILURES)
    throw new HttpError(429, `Too many failed attempts. Try again in ${WINDOW_MIN} minutes.`);

  const user = await one(
    'SELECT user_id, full_name, email, role, account_status, password_hash FROM users WHERE email = ?',
    [email]);
  // bcrypt.compare runs even for unknown e-mails, so response time does not reveal which accounts exist
  const hash = user?.password_hash ?? DUMMY_HASH;
  const valid = await bcrypt.compare(password, hash);

  await query('CALL sp_record_login(?, ?, ?, ?)', [valid ? user.user_id : (user?.user_id ?? null), email, valid, ip]);
  if (!user || !valid) throw new HttpError(401, 'Wrong e-mail or password');
  if (user.account_status === 'BLOCKED') throw new HttpError(403, 'This account has been blocked by an admin');

  const res = ok({ user: { id: user.user_id, name: user.full_name, role: user.role } });
  res.cookies.set(COOKIE, await signSession(user), cookieOptions());
  return res;
}, { auth: false });
