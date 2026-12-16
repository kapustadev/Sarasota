import { NextResponse } from 'next/server';

// Finite number >= min, or null when invalid (NaN/Infinity/negative junk).
export function num(value: unknown, min = 0): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n >= min ? n : null;
}

export function badRequest(message = 'Invalid request data') {
  return NextResponse.json({ error: message }, { status: 400 });
}

// Parse a JSON body; malformed JSON is a 400, not a 500.
export async function readJson(req: Request): Promise<any | null> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

// Safe JSON.parse for stored strings: fallback instead of throwing/NaN totals.
export function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

// Generic 500 without leaking internal error.message (Prisma/Woo details).
export function serverError(context: string, error: unknown) {
  console.error(context, error);
  return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
}
