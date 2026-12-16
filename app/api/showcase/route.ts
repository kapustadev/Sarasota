export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { serverError } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const items = await prisma.showcaseItem.findMany({
      orderBy: { createdAt: 'desc' }
    });
    return NextResponse.json(items);
  } catch (error: any) {
    return serverError('API error:', error);
  }
}
