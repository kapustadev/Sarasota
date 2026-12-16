import { NextResponse } from 'next/server';
import { requireAccess } from '@/lib/auth';
import { WooCommerceClient } from '@/lib/woocommerce';
import { processWooOrder } from '@/lib/order-processing';
import { serverError } from '@/lib/validate';

export async function POST(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const orders = await WooCommerceClient.getOrders();
    const processed = [];
    for (const order of orders || []) {
      // processWooOrder is idempotent and status-filtered; duplicates are skipped.
      const result = await processWooOrder(order, 'WP_AUTO_SYNC');
      if (result.outcome === 'processed') processed.push(result);
    }
    return NextResponse.json({
      success: true,
      message: processed.length ? `Успешно обработано ${processed.length} новых заказов!` : 'Все заказы уже обработаны.',
      processed,
    });
  } catch (error) {
    return serverError('Error in WooCommerce order auto-sync:', error);
  }
}
