export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { requireAccess } from '@/lib/auth';
import { wooConfigured } from '@/lib/woocommerce';

// Status only. Credentials live in environment variables and are never
// returned to the browser or stored in the database.
export async function GET(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  return NextResponse.json({ configured: wooConfigured() });
}
