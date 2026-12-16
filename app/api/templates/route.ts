export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { serverError } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const templates = await prisma.template.findMany({
      orderBy: { createdAt: 'desc' }
    });
    return NextResponse.json(templates);
  } catch (error: any) {
    return serverError('API error:', error);
  }
}

export async function POST(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const { name, items, totalCost, totalRetail } = await req.json();

    if (!name || !items) {
      return NextResponse.json({ error: 'Missing name or items' }, { status: 400 });
    }

    const template = await prisma.template.create({
      data: {
        name,
        items: JSON.stringify(items),
        totalCost: totalCost || 0,
        totalRetail: totalRetail || 0
      }
    });

    return NextResponse.json({ success: true, template });
  } catch (error: any) {
    return serverError('API error:', error);
  }
}
