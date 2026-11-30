// Runs before every page and API request: only logged-in users get through.
// Role checks for individual actions happen again inside each API route.
import { NextResponse } from 'next/server';
import { verifySession, COOKIE } from '@/lib/auth';

const PUBLIC = ['/login', '/register', '/api/auth/login', '/api/auth/register'];
const ADMIN_PAGES = ['/admin'];
const STAFF_PAGES = ['/database'];

export async function proxy(req) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p)) return NextResponse.next();

  const user = await verifySession(req.cookies.get(COOKIE)?.value);
  if (!user) {
    if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    const url = new URL('/login', req.url);
    if (pathname !== '/') url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }
  const deny = (ADMIN_PAGES.some((p) => pathname.startsWith(p)) && user.role !== 'ADMIN')
    || (STAFF_PAGES.some((p) => pathname.startsWith(p)) && user.role === 'STUDENT');
  if (deny) return NextResponse.redirect(new URL('/?denied=1', req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
