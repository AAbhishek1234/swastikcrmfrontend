import { NextRequest, NextResponse } from 'next/server';

const PUBLIC_PATHS = ['/login'];
const PROTECTED_PATHS = ['/dashboard', '/leads', '/pipeline', '/tasks', '/calls', '/reports', '/team', '/settings', '/profile'];

export function proxy(req: NextRequest) {
  // Only a JWT-shaped value counts as signed in (the API writes placeholder values when logging out).
  const raw = req.cookies.get('token')?.value;
  const token = raw && raw.split('.').length === 3 ? raw : undefined;
  const { pathname } = req.nextUrl;

  const isProtected = PROTECTED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  // The app sends people here when the API rejected their session. Drop the old cookie (it is httpOnly, so
  // browser code cannot), otherwise /login and /dashboard would keep redirecting to each other.
  if (isPublic && req.nextUrl.searchParams.has('expired')) {
    const res = NextResponse.next();
    res.cookies.delete('token');
    return res;
  }
  if (isPublic && token) return NextResponse.redirect(new URL('/dashboard', req.url));
  if (isProtected && !token) return NextResponse.redirect(new URL('/login', req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard', '/leads/:path*', '/pipeline', '/tasks', '/calls', '/reports', '/team', '/settings', '/profile', '/login'],
};
