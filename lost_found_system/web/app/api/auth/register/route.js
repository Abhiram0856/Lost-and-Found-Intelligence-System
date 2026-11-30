import bcrypt from 'bcryptjs';
import { route, body, ok } from '@/lib/api';
import { query } from '@/lib/db';
import { str, email as vEmail, password as vPassword, int } from '@/lib/validate';
import { HttpError } from '@/lib/api';

// GET /api/auth/register -> departments for the sign-up form
export const GET = route(async () => {
  return ok({ departments: await query('SELECT department_id, name FROM departments ORDER BY name') });
}, { auth: false });

// POST /api/auth/register  -> new STUDENT account (admins can change the role later)
export const POST = route(async (req) => {
  const b = await body(req);
  const fullName = str(b.full_name, 'Full name', { min: 3, max: 100 });
  const email = vEmail(b.email);
  const phone = str(b.phone, 'Phone', { max: 15, required: false });
  if (phone && !/^[0-9+]{10,15}$/.test(phone)) throw new HttpError(400, 'Phone must be 10-15 digits');
  const pw = vPassword(b.password);
  const dept = int(b.department_id, 'Department', { required: false });

  const hash = await bcrypt.hash(pw, 10);   // only the hash is stored
  const r = await query(
    `INSERT INTO users (full_name, email, phone, password_hash, role, department_id)
     VALUES (?, ?, ?, ?, 'STUDENT', ?)`, [fullName, email, phone, hash, dept]);
  return ok({ user_id: r.insertId }, 201);
}, { auth: false });
