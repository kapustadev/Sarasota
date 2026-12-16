import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from '@/lib/session';
import { hashPassword, isHashedPassword, verifyPassword } from '@/lib/password';
import { readJson } from '@/lib/validate';

// In-memory login rate limit: 10 failures per IP+username per 15 minutes.
// Single-instance panel, so process memory is enough; resets on restart.
const failures = new Map<string, { count: number; firstAt: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;

function rateKey(req: Request, username: string): string {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  return `${ip}:${username.toLowerCase()}`;
}

export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    if (!body) return NextResponse.json({ error: 'Логин или пароль неверный' }, { status: 400 });
    const { username, password } = body;
    if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
      return NextResponse.json({ error: 'Логин или пароль неверный' }, { status: 401 });
    }

    const key = rateKey(req, username);
    const entry = failures.get(key);
    if (entry && Date.now() - entry.firstAt < WINDOW_MS && entry.count >= MAX_FAILURES) {
      return NextResponse.json({ error: 'Слишком много попыток входа. Попробуйте позже.' }, { status: 429 });
    }

    const user = await prisma.user.findUnique({ where: { username } });
    const ok = user ? await verifyPassword(password, user.password) : false;
    if (!user || !ok) {
      const now = Date.now();
      if (!entry || now - entry.firstAt >= WINDOW_MS) failures.set(key, { count: 1, firstAt: now });
      else entry.count += 1;
      return NextResponse.json({ error: 'Логин или пароль неверный' }, { status: 401 });
    }
    failures.delete(key);

    // Migrate legacy plaintext password to a scrypt hash on successful login.
    if (!isHashedPassword(user.password)) {
      await prisma.user.update({
        where: { id: user.id },
        data: { password: await hashPassword(password) },
      });
    }

    const { password: _, tokenVersion, ...userSafe } = user;
    const res = NextResponse.json({ success: true, user: userSafe });
    res.cookies.set(SESSION_COOKIE, createSessionToken(user.id, user.role, user.tokenVersion), sessionCookieOptions());
    return res;
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Ошибка входа' }, { status: 500 });
  }
}
