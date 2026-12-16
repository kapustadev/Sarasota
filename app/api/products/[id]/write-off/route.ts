import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/session';
import { serverError } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const params = await props.params;
    const { id } = params;
    const body = await req.json();
    const { quantity, reason } = body;
    
    const deductionQty = parseFloat(quantity);
    if (isNaN(deductionQty) || deductionQty <= 0) {
      return NextResponse.json({ error: 'Неверное количество для списания' }, { status: 400 });
    }

    // Check if the product exists
    const product = await prisma.product.findUnique({
      where: { id }
    });

    if (!product) {
      return NextResponse.json({ error: 'Товар не найден' }, { status: 404 });
    }

    if (product.quantity < deductionQty) {
      return NextResponse.json({ error: `Недостаточно товара на складе. Доступно: ${product.quantity} ${product.unit}` }, { status: 400 });
    }

    const updatedProduct = await prisma.$transaction(async (tx) => {
      const updated = await tx.product.updateMany({
        where: { id, quantity: { gte: deductionQty } },
        data: { quantity: { decrement: deductionQty } },
      });
      if (updated.count !== 1) throw new Error('INSUFFICIENT_STOCK');
      const reasonText = reason ? `. Причина: ${reason}` : '';
      await tx.log.create({
        data: {
          action: 'WRITE_OFF',
          details: `Списание со склада: ${product.name} (Артикул: ${product.sku}) в количестве ${deductionQty} ${product.unit}${reasonText}`,
          userId: getSessionFromRequest(req)?.uid || 'SYSTEM'
        }
      });
      return tx.product.findUnique({ where: { id } });
    });
    return NextResponse.json({ success: true, product: updatedProduct });
  } catch (error: any) {
    console.error('Error writing off product:', error);
    if (error?.message === 'INSUFFICIENT_STOCK') return NextResponse.json({ error: 'Недостаточно товара на складе' }, { status: 400 });
    return serverError('API error:', error);
  }
}
