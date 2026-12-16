export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { requireAccess } from '@/lib/auth';
import { WooCommerceClient } from '@/lib/woocommerce';

export async function GET(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const orders = await WooCommerceClient.getActiveOrders();
    return NextResponse.json(orders || []);
  } catch (error: any) {
    console.error('Error fetching active WooCommerce orders:', error);
    // Return empty array with a warning to avoid throwing errors on frontend if API is down
    console.error('Active orders error:', error); return NextResponse.json({ error: 'WooCommerce временно недоступен', orders: [] }, { status: 200 });
  }
}
