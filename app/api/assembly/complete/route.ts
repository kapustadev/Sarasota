import { NextResponse } from 'next/server';
import { serverError, num, readJson, badRequest } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function POST(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const body = await readJson(req); if (!body) return badRequest('Invalid JSON');
    const { name, retailPrice, items, releaseReserved, status } = body;

    if (!Array.isArray(items) || items.length === 0 || !name || num(retailPrice) === null) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }
    const aggregated = new Map<string, number>();
    for (const item of items) {
      const q = num(item?.quantity, 0.0001);
      if (!item?.id || q === null) return badRequest('Invalid item quantity');
      aggregated.set(item.id, (aggregated.get(item.id) || 0) + q);
    }

    const finalStatus = status || 'AVAILABLE';

    // items: [{ id: productId, quantity: number }]

    await prisma.$transaction(async (tx) => {
      // 1. Create ShowcaseItem
      await tx.showcaseItem.create({
        data: {
          name,
          retailPrice,
          components: JSON.stringify(items),
          status: finalStatus
        }
      });

      // 2. Decrement stock atomically; insufficient stock aborts the whole tx.
      for (const [productId, qty] of aggregated) {
        const where: any = { id: productId, quantity: { gte: qty } };
        const data: any = { quantity: { decrement: qty } };
        if (releaseReserved) { where.reserved = { gte: qty }; data.reserved = { decrement: qty }; }
        const updated = await tx.product.updateMany({ where, data });
        if (updated.count !== 1) throw new Error('INSUFFICIENT_STOCK');
      }
    });

    return NextResponse.json({ success: true, message: 'Bouquet moved to Showcase' });
  } catch (error: any) {
    if (error?.message === 'INSUFFICIENT_STOCK') return NextResponse.json({ error: 'Недостаточно товара на складе' }, { status: 400 });
    return serverError('API error:', error);
  }
}
