export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { serverError } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// Helper to get real available stock
export async function GET(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const products = await prisma.product.findMany({});
    
    const stockInfo = products.map(p => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      availableQuantity: Math.max(0, p.quantity - p.reserved),
      retailPrice: p.retailPrice
    }));

    return NextResponse.json(stockInfo);
  } catch (error: any) {
    return serverError('API error:', error);
  }
}
