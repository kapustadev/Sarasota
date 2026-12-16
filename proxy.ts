import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySessionToken } from './lib/session';
import { canAccess } from './lib/permissions';

// API routes that must stay reachable without a panel session.
// - /api/login, /api/logout: auth itself
// - /api/wp/webhook/order: WooCommerce webhook, protected by its own HMAC signature
const PUBLIC_API = new Set(['/api/login', '/api/logout', '/api/wp/webhook/order']);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (PUBLIC_API.has(normalized)) return NextResponse.next();

  const session = verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  // First gate by token role; routes re-check the authoritative DB role.
  if (!canAccess(session.role, request.method, normalized)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/api/:path*'],
};
