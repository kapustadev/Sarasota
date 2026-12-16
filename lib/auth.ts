import { NextResponse } from 'next/server';
import { prisma } from './prisma';
import { getSessionFromRequest } from './session';
import { canAccess, normalizeRole } from './permissions';

export interface AuthUser { id: string; username: string; role: string; name: string }

// Authoritative check: role and tokenVersion come from the DB, not the token,
// so role/password changes revoke old sessions immediately.
export async function getAuthUser(req: Request): Promise<AuthUser | null> {
  const session = getSessionFromRequest(req);
  if (!session) return null;
  const user = await prisma.user.findUnique({ where: { id: session.uid } });
  if (!user) return null;
  if ((session.tv ?? 0) !== user.tokenVersion) return null;
  return { id: user.id, username: user.username, role: normalizeRole(user.role), name: user.name };
}

// Returns an error response when access is denied, otherwise null.
// Usage at the top of a route handler:
//   const denied = await requireAccess(req); if (denied) return denied;
export async function requireAccess(req: Request): Promise<NextResponse | null> {
  const user = await getAuthUser(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const pathname = new URL(req.url).pathname;
  if (!canAccess(user.role, req.method, pathname)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  return null;
}
