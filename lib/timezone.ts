// Shop timezone helpers (Sarasota, FL). Analytics day boundaries must not
// depend on the server timezone.
export const SHOP_TZ = 'America/New_York';

function tzOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

// UTC instant of local midnight (00:00 in SHOP_TZ) for a YYYY-MM-DD date,
// or for the shop-local day containing `date` when no string is given.
export function shopDayStart(dateStr?: string, date = new Date()): Date {
  let y: number, m: number, d: number;
  if (dateStr && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  } else {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: SHOP_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
    [y, m, d] = parts.split('-').map(Number);
  }
  const guess = new Date(Date.UTC(y, m - 1, d));
  return new Date(guess.getTime() - tzOffsetMs(guess, SHOP_TZ));
}

export function shopDayEnd(dateStr?: string, date = new Date()): Date {
  const start = shopDayStart(dateStr, date);
  // Next local midnight minus 1ms (DST-safe: recompute from the date string).
  const next = new Date(start.getTime() + 36 * 3600 * 1000);
  return new Date(shopDayStart(undefined, next).getTime() - 1);
}
