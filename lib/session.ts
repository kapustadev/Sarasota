import crypto from 'crypto';

export const SESSION_COOKIE = 'sf_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

export interface SessionPayload {
  uid: string;
  role: string;
  tv?: number; // tokenVersion, checked against DB for revocation
  exp: number; // unix seconds
}

function getSecret(): string {
  // Mandatory separate secret. No fallback from DATABASE_URL: a DB URL leak
  // must not be enough to forge an OWNER session.
  const explicit = process.env.SESSION_SECRET;
  if (!explicit || explicit.length < 32) {
    throw new Error('SESSION_SECRET must be set (at least 32 characters)');
  }
  return explicit;
}

function sign(data: string): string {
  return crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
}

export function createSessionToken(uid: string, role: string, tv = 0): string {
  const payload: SessionPayload = { uid, role, tv, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${data}.${sign(data)}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expected = sign(data);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.uid || typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function readCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function getSessionFromRequest(req: Request): SessionPayload | null {
  return verifySessionToken(readCookie(req.headers.get('cookie'), SESSION_COOKIE));
}

export function sessionCookieOptions(maxAge = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}
