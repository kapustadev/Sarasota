// Server-side role map for API routes. Roles: OWNER, ACCOUNTANT, EMPLOYEE, DESIGNER.
// Mirrors the UI: DESIGNER is read-only, EMPLOYEE has no finances/cost,
// purchases/expenses changes and WooCommerce deletions are OWNER/ACCOUNTANT.
export type Role = 'OWNER' | 'ACCOUNTANT' | 'EMPLOYEE' | 'DESIGNER';

// Legacy accounts created before the role map use 'ADMIN' for the owner
// (e.g. the saved 'admin' login). Treat it as OWNER everywhere, otherwise
// that account silently loses finance, backups and cost prices (403s the
// UI renders as empty lists / $0 analytics).
export function normalizeRole(role: string): string {
  return role === 'ADMIN' ? 'OWNER' : role;
}

const FINANCE = ['/api/analytics', '/api/expenses', '/api/export'];
const OWNER_ONLY = ['/api/backups', '/api/dev-reset', '/api/dev-restore'];

export function canAccess(rawRole: string, method: string, pathname: string): boolean {
  const role = normalizeRole(rawRole);
  const path = pathname.replace(/\/+$/, '') || '/';
  const write = method !== 'GET' && method !== 'HEAD';
  if (role === 'OWNER') return true;
  if (OWNER_ONLY.some((p) => path === p || path.startsWith(p + '/'))) return false;
  if (FINANCE.some((p) => path === p || path.startsWith(p + '/'))) {
    return role === 'ACCOUNTANT';
  }
  if (!write) return true; // reads for ACCOUNTANT/EMPLOYEE/DESIGNER (cost stripped in route)
  if (role === 'DESIGNER') return false; // read-only
  if (role === 'ACCOUNTANT') return true;
  // EMPLOYEE writes: daily operations only.
  if (method === 'DELETE') return false; // no deletions at all
  if (path.startsWith('/api/purchases') || path.startsWith('/api/suppliers')) return false;
  if (path.startsWith('/api/wp/categories')) return false;
  if (path === '/api/wp/simulate-sale') return false;
  return true;
}

export function canSeeCost(role: string): boolean {
  const normalized = normalizeRole(role);
  return normalized === 'OWNER' || normalized === 'ACCOUNTANT';
}
