import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionFromRequest, SESSION_COOKIE, createSessionToken, sessionCookieOptions } from '@/lib/session';
import { hashPassword } from '@/lib/password';
import { readJson, serverError } from '@/lib/validate';
import { normalizeRole } from '@/lib/permissions';

export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    if (!body) return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    const { userId, newUsername, newPassword } = body;

    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (userId !== session.uid && normalizeRole(session.role) !== 'OWNER') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!userId || !newUsername || !newPassword) {
      return NextResponse.json({ error: 'Не все поля заполнены' }, { status: 400 });
    }

    // Clean inputs
    const usernameClean = newUsername.trim();
    const passwordClean = newPassword.trim();

    if (usernameClean.length < 3) {
      return NextResponse.json({ error: 'Логин должен быть не менее 3 символов' }, { status: 400 });
    }
    if (passwordClean.length < 3) {
      return NextResponse.json({ error: 'Пароль должен быть не менее 3 символов' }, { status: 400 });
    }

    // Check if username is already taken by another user
    const existing = await prisma.user.findUnique({
      where: { username: usernameClean }
    });

    if (existing && existing.id !== userId) {
      return NextResponse.json({ 
        error: 'Этот логин уже занят. Пожалуйста, выберите другой.' 
      }, { status: 400 });
    }

    // Update user credentials
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        username: usernameClean,
        password: await hashPassword(passwordClean),
        tokenVersion: { increment: 1 }
      }
    });

    // Exclude password from response
    const { password: _, tokenVersion, ...userSafe } = updated;
    const res = NextResponse.json({ success: true, user: userSafe });
    // Own session survives with the new tokenVersion; all other sessions are revoked.
    if (userId === session.uid) {
      res.cookies.set(SESSION_COOKIE, createSessionToken(updated.id, updated.role, updated.tokenVersion), sessionCookieOptions());
    }
    return res;
  } catch (error: any) {
    console.error('Error updating user:', error);
    return serverError('Error updating user:', error);
  }
}
