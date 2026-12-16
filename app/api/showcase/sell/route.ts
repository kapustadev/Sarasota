import { NextResponse } from 'next/server';
import { serverError } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function POST(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const { id } = await req.json();

    if (!id) return NextResponse.json({ error: 'Missing Showcase ID' }, { status: 400 });

    const updated = await prisma.showcaseItem.updateMany({
      where: { id, status: 'AVAILABLE' },
      data: { status: 'SOLD' }
    });
    if (updated.count !== 1) return NextResponse.json({ error: 'Букет уже продан или недоступен' }, { status: 409 });
    const item = await prisma.showcaseItem.findUnique({ where: { id } });

    return NextResponse.json({ success: true, item });
  } catch (error: any) {
    return serverError('API error:', error);
  }
}
