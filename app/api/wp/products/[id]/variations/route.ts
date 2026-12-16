import { NextResponse } from 'next/server';
import { serverError } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { WooCommerceClient } from '@/lib/woocommerce';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireAccess(request); if (denied) return denied;
  let resolvedParams;
  try {
    resolvedParams = await params;
    const parentId = parseInt(resolvedParams.id, 10);
    if (isNaN(parentId)) {
      return NextResponse.json({ error: 'Invalid product ID' }, { status: 400 });
    }

    const body = await request.json();
    
    // Call WooCommerce to create variation
    const newVariation = await WooCommerceClient.createVariation(parentId, body);
    
    return NextResponse.json(newVariation);
  } catch (error: any) {
    console.error(`Failed to create variation for product ${resolvedParams?.id || 'unknown'}:`, error);
    return serverError('API error:', error);
  }
}
