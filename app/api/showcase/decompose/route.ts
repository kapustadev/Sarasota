import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/session';
import { serverError } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function POST(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const { id, actions, isDefect, reason } = await req.json();
    // actions: { [productId]: { returnQty: number, defectQty: number } }
    // isDefect: true = "Списать" (write-off, goes to analytics defects)
    //           false = "Разобрать" (disassemble, returns to stock, NOT a defect)

    if (!id || !actions) {
      return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      const item = await tx.showcaseItem.findUnique({ where: { id } });
      if (!item) throw new Error('Showcase item not found');
      if (item.status !== 'AVAILABLE') throw new Error('ALREADY_PROCESSED');

      // "Разобрать" = DECOMPOSED (returns stock, not a defect)
      // "Списать"  = DEFECT (lost goods, counted in write-off analytics)
      const newStatus = isDefect ? 'DEFECT' : 'DECOMPOSED';

      await tx.showcaseItem.update({
        where: { id },
        data: { status: newStatus }
      });

      // Handle the actions per product
      for (const [productId, qtys] of Object.entries(actions)) {
        const returnQty = Number((qtys as any)?.returnQty);
        if (!Number.isFinite(returnQty) || returnQty < 0) throw new Error('INVALID_QTY');
        if (returnQty > 0) {
          await tx.product.update({
            where: { id: productId },
            data: { quantity: { increment: returnQty } }
          });
        }
        // defectQty: when isDefect=true, goods are gone (already deducted during assembly). No DB change needed.
        // When isDefect=false (decompose), returnQty already handles returning goods above.
      }

      if (isDefect) {
        const reasonText = reason ? `. Причина: ${reason}` : '';
        await tx.log.create({
          data: {
            action: 'WRITE_OFF_BOUQUET',
            details: `Списание букета с витрины: ${item.name}${reasonText}`,
            userId: getSessionFromRequest(req)?.uid || 'SYSTEM'
          }
        });
      }
    });

    return NextResponse.json({ success: true, message: isDefect ? 'Bouquet written off as defect' : 'Bouquet disassembled, stock returned' });
  } catch (error: any) {
    if (error?.message === 'ALREADY_PROCESSED') return NextResponse.json({ error: 'Букет уже обработан' }, { status: 409 });
    if (error?.message === 'INVALID_QTY') return NextResponse.json({ error: 'Неверное количество' }, { status: 400 });
    return serverError('API error:', error);
  }
}
