import { NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySessionToken } from './session';
import { normalizeRole } from './permissions';

// Returns a 403 response when the caller is not the owner, otherwise null.
export function requireOwner(req: Request): NextResponse | null {
  const cookie = req.headers.get('cookie') || '';
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  const session = verifySessionToken(match ? decodeURIComponent(match[1]) : undefined);
  if (!session || normalizeRole(session.role) !== 'OWNER') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  return null;
}
