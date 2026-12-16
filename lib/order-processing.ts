import { prisma } from './prisma';
import { num, parseJsonSafe } from './validate';

// Only paid/in-progress orders deduct stock and count as revenue.
// pending/on-hold may still be paid later (a later status webhook/sync will
// process them); cancelled/refunded/failed never deduct.
export const DEDUCT_STATUSES = new Set(['processing', 'completed']);

export interface OrderResult {
  orderId: number;
  status: string;
  outcome: 'processed' | 'duplicate' | 'ignored-status';
  deductions: Array<{ productId: string; productName: string; deducted: number; unit: string }>;
  total: number;
}

// Idempotent: the WpProcessedOrder row is claimed first inside the same
// transaction as the deductions, so a repeated webhook delivery or a
// webhook+sync race hits the unique constraint and deducts nothing twice.
export async function processWooOrder(order: any, source: 'WP_ORDER_WEBHOOK' | 'WP_AUTO_SYNC'): Promise<OrderResult> {
  const orderId = Number(order?.id);
  const status = String(order?.status || '');
  const total = num(order?.total) ?? 0;
  if (!Number.isInteger(orderId) || orderId <= 0) throw new Error('Invalid order id');
  if (!DEDUCT_STATUSES.has(status)) {
    return { orderId, status, outcome: 'ignored-status', deductions: [], total };
  }
  const lineItems = Array.isArray(order.line_items) ? order.line_items : [];
  const orderDate = order.date_created ? new Date(order.date_created) : new Date();
  const deductions: OrderResult['deductions'] = [];

  try {
    await prisma.$transaction(async (tx) => {
      // Claim first: unique wpOrderId makes this the idempotency lock.
      await tx.wpProcessedOrder.create({ data: { wpOrderId: orderId, status } });

      // Aggregate required quantities per warehouse product first.
      const required = new Map<string, number>();
      const names = new Map<string, { name: string; unit: string }>();
      const addRequired = (id: string, qty: number, name: string, unit: string) => {
        required.set(id, (required.get(id) || 0) + qty);
        names.set(id, { name, unit });
      };

      for (const item of lineItems) {
        const itemQty = num(item?.quantity, 0.0001);
        if (itemQty === null) continue;
        const variationId = Number(item.variation_id) || 0;
        const productId = Number(item.product_id) || 0;
        // Recipe lookup: variation first, then parent product.
        let recipeRecord = variationId
          ? await tx.wpProductRecipe.findUnique({ where: { wpProductId: variationId } })
          : null;
        if (!recipeRecord && productId) {
          recipeRecord = await tx.wpProductRecipe.findUnique({ where: { wpProductId: productId } });
        }
        if (recipeRecord) {
          const ingredients = parseJsonSafe<any[]>(recipeRecord.recipe, []);
          for (const ing of ingredients) {
            const perUnit = num(ing?.quantity, 0.0001);
            if (!ing?.productId || perUnit === null) continue;
            const wp = await tx.product.findUnique({ where: { id: ing.productId } });
            if (!wp) continue;
            addRequired(wp.id, perUnit * itemQty, wp.name, wp.unit);
          }
        } else if (item.sku) {
          const matched = await tx.product.findFirst({
            where: { sku: { equals: String(item.sku), mode: 'insensitive' } },
          });
          if (matched) addRequired(matched.id, itemQty, matched.name, matched.unit);
        }
      }

      // Deduct atomically, clamped at available stock: never below zero.
      for (const [productId, qty] of required) {
        const current = await tx.product.findUnique({ where: { id: productId } });
        if (!current) continue;
        const actual = Math.min(qty, Math.max(0, current.quantity));
        if (actual <= 0) continue;
        const updated = await tx.product.updateMany({
          where: { id: productId, quantity: { gte: actual } },
          data: { quantity: { decrement: actual } },
        });
        if (updated.count === 1) {
          deductions.push({ productId, productName: names.get(productId)!.name, deducted: actual, unit: names.get(productId)!.unit });
        }
      }

      if (total > 0 || deductions.length > 0) {
        await tx.transaction.create({
          data: {
            type: source,
            items: JSON.stringify(deductions.map((d) => ({ id: d.productId, quantity: d.deducted }))),
            totalAmount: total,
            userId: source === 'WP_ORDER_WEBHOOK' ? 'SYSTEM_WEBHOOK' : 'SYSTEM_AUTOSYNC',
            createdAt: orderDate,
          },
        });
        const bought = lineItems.map((i: any) => `${i.name} (x${i.quantity})`).join('\n- ');
        const deducted = deductions.length
          ? deductions.map((d) => `${d.productName} (-${d.deducted} ${d.unit})`).join('\n- ')
          : 'Нет привязанных складских товаров (Только выручка)';
        await tx.log.create({
          data: {
            action: source,
            details: `Обработан заказ #${orderId} с сайта.\n\nПозиции в заказе:\n- ${bought}\n\nСписано со склада:\n- ${deducted}`,
            userId: source === 'WP_ORDER_WEBHOOK' ? 'SYSTEM_WEBHOOK' : 'SYSTEM_AUTOSYNC',
            createdAt: orderDate,
          },
        });
      }
    });
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return { orderId, status, outcome: 'duplicate', deductions: [], total };
    }
    throw error;
  }
  return { orderId, status, outcome: 'processed', deductions, total };
}
