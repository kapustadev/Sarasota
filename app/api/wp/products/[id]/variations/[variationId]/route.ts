import { NextResponse } from 'next/server';
import { serverError } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { WooCommerceClient } from '@/lib/woocommerce';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; variationId: string }> }
) {
  const denied = await requireAccess(request); if (denied) return denied;
  let resolvedParams;
  try {
    resolvedParams = await params;
    const parentId = parseInt(resolvedParams.id, 10);
    const variationId = parseInt(resolvedParams.variationId, 10);
    
    if (isNaN(parentId) || isNaN(variationId)) {
      return NextResponse.json({ error: 'Invalid product or variation ID' }, { status: 400 });
    }

    // Call WooCommerce to delete variation
    const result = await WooCommerceClient.deleteVariation(parentId, variationId, true);
    
    return NextResponse.json({ success: true, result });
  } catch (error: any) {
    console.error(`Failed to delete variation ${resolvedParams?.variationId || 'unknown'} for product ${resolvedParams?.id || 'unknown'}:`, error);
    return serverError('API error:', error);
  }
}
