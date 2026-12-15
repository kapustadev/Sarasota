// One money format everywhere: $1,234.56. Quantities drop a trailing .0.
export function fmtMoney(value: number | null | undefined): string {
  const n = Number(value) || 0;
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function fmtQty(value: number | null | undefined): string {
  const n = Number(value) || 0;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
