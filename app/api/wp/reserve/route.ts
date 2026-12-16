import { NextResponse } from 'next/server';
import { serverError, num, readJson, badRequest } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function POST(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const body = await readJson(req); if (!body) return badRequest('Invalid JSON');
    const { items } = body; // { items: [{ sku: 'FL-001', quantity: 2 }] }

    if (!items || !Array.isArray(items)) {
      return NextResponse.json({ error: 'Invalid items array' }, { status: 400 });
    }

    // Process reservations in a transaction to ensure all or nothing
    for (const item of items) {
      if (!item?.sku || num(item.quantity, 0.0001) === null) return badRequest('Invalid item quantity');
    }
    await prisma.$transaction(async (tx) => {
      for (const item of items) {
        const qty = Number(item.quantity);
        const where: any = { sku: item.sku };
        const prod = await tx.product.findUnique({ where: { sku: item.sku } });
        if (!prod || prod.reserved + qty > prod.quantity) throw new Error('INSUFFICIENT_RESERVE');
        const updated = await tx.product.updateMany({ where, data: { reserved: { increment: qty } } });
        if (updated.count !== 1) throw new Error('INSUFFICIENT_RESERVE');
      }
    });

    return NextResponse.json({ success: true, message: 'Stock reserved successfully' });
  } catch (error: any) {
    if (error?.message === 'INSUFFICIENT_RESERVE') return NextResponse.json({ error: 'Недостаточно резерва или товар не найден' }, { status: 400 });
    return serverError('API error:', error);
  }
}
