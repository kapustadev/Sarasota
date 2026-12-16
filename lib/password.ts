import crypto from 'crypto';
import { promisify } from 'util';

const scrypt = promisify(crypto.scrypt) as (
  password: string, salt: Buffer, keylen: number, options: crypto.ScryptOptions,
) => Promise<Buffer>;

// scrypt via node:crypto (no new dependency). Format:
// scrypt$N$r$p$saltB64url$hashB64url
const N = 16384, R = 8, P = 1, KEYLEN = 64;

export function isHashedPassword(stored: string): boolean {
  return stored.startsWith('scrypt$');
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, KEYLEN, { N, r: R, p: P });
  return ['scrypt', N, R, P, salt.toString('base64url'), hash.toString('base64url')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!isHashedPassword(stored)) {
    // Legacy plaintext row: constant-time compare, caller migrates on success.
    const a = Buffer.from(password);
    const b = Buffer.from(stored);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const [, n, r, p, saltB64, hashB64] = stored.split('$');
  const expected = Buffer.from(hashB64 || '', 'base64url');
  if (!expected.length) return false;
  const actual = await scrypt(password, Buffer.from(saltB64 || '', 'base64url'), expected.length, {
    N: Number(n) || N, r: Number(r) || R, p: Number(p) || P,
  });
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
