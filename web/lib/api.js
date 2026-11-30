// Small helpers shared by every API route handler.
import { NextResponse } from 'next/server';
import { getSession } from './auth';
import { sqlMessage, one } from './db';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const ok = (data, status = 200) => NextResponse.json(data, { status });

// route(handler, { roles }) -> checks the session and role, catches errors.
// handler receives (req, { user, params }).
export function route(handler, { roles = null, auth = true } = {}) {
  return async (req, ctx) => {
    try {
      let user = await getSession();
      if (user) {
        // re-read role and status, so a blocked user or a role change takes effect immediately
        const row = await one('SELECT role, account_status FROM users WHERE user_id = ?', [user.id]);
        if (!row || row.account_status !== 'ACTIVE') user = null;
        else user = { ...user, role: row.role };
      }
      if (auth && !user) throw new HttpError(401, 'Please log in');
      if (roles && !roles.includes(user.role)) throw new HttpError(403, 'You do not have permission for this action');
      const params = ctx?.params ? await ctx.params : {};
      return await handler(req, { user, params });
    } catch (e) {
      if (e instanceof HttpError) return ok({ error: e.message }, e.status);
      const msg = sqlMessage(e);
      if (msg) return ok({ error: msg }, 400);
      console.error(e);
      return ok({ error: 'Server error: ' + e.message }, 500);
    }
  };
}

export async function body(req) {
  try { return await req.json(); } catch { throw new HttpError(400, 'Request body must be JSON'); }
}

export function intParam(v, name = 'id') {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `Invalid ${name}`);
  return n;
}
