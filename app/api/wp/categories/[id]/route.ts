import { NextResponse } from 'next/server';
import { serverError } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { WooCommerceClient } from '@/lib/woocommerce';

export async function DELETE(req: Request, props: { params: Promise<{ id: string }> }) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const params = await props.params;
    const id = parseInt(params.id, 10);
    if (isNaN(id)) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
    }
    await WooCommerceClient.deleteCategory(id);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting category from WC:', error);
    return serverError('API error:', error);
  }
}
