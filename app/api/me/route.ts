export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionFromRequest } from '@/lib/session';
import { normalizeRole } from '@/lib/permissions';

export async function GET(req: Request) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const user = await prisma.user.findUnique({ where: { id: session.uid } });
  if (!user || (session.tv ?? 0) !== user.tokenVersion) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { password: _, tokenVersion, ...userSafe } = user;
  return NextResponse.json({ user: { ...userSafe, role: normalizeRole(userSafe.role) } });
}
