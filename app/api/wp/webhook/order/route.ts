import { NextResponse } from 'next/server';
import { processWooOrder } from '@/lib/order-processing';
import crypto from 'crypto';

// WooCommerce signs every webhook delivery with
// X-WC-Webhook-Signature = base64(HMAC-SHA256(raw body, webhook secret)).
// Set WC_WEBHOOK_SECRET to the same secret as in WooCommerce → Settings → Advanced → Webhooks.
function isValidSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.WC_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('base64');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    if (/^webhook_id=\d+$/.test(rawBody.trim())) {
      return NextResponse.json({ ok: true });
    }
    if (!isValidSignature(rawBody, req.headers.get('x-wc-webhook-signature'))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    let order: any;
    try {
      order = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }
    if (!Array.isArray(order?.line_items)) {
      return NextResponse.json({ error: 'No items in order webhook' }, { status: 400 });
    }
    const result = await processWooOrder(order, 'WP_ORDER_WEBHOOK');
    return NextResponse.json({ success: true, orderId: result.orderId, outcome: result.outcome, processed: result.deductions.length });
  } catch (error) {
    console.error('Error handling WooCommerce webhook order:', error);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
