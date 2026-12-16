export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { requireAccess, getAuthUser } from '@/lib/auth';
import { canSeeCost } from '@/lib/permissions';
import { num, readJson, badRequest, serverError } from '@/lib/validate';
import { prisma } from '@/lib/prisma';

export async function GET(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const products = await prisma.product.findMany({
      orderBy: { name: 'asc' }
    });
    const user = await getAuthUser(req);
    const visible = user && canSeeCost(user.role) ? products : products.map(({ costPrice, ...rest }) => rest);
    return NextResponse.json(visible);
  } catch (error: any) {
    return serverError('API error:', error);
  }
}

export async function POST(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const body = await readJson(req); if (!body) return badRequest('Invalid JSON');
    
    // Auto-generate SKU as simple sequential numbering (1, 2, 3...) if missing
    let skuToSave = body.sku;
    if (!skuToSave || skuToSave.trim() === '') {
      const allProducts = await prisma.product.findMany({
        select: { sku: true }
      });
      let maxSkuNum = 0;
      allProducts.forEach(p => {
        const parsed = parseInt(p.sku, 10);
        if (!isNaN(parsed) && parsed > maxSkuNum) {
          maxSkuNum = parsed;
        }
      });
      skuToSave = String(maxSkuNum + 1);
    }

    if (!body.name || !body.category || !body.unit) return badRequest('Missing required fields');
    for (const f of ['quantity','minStock','costPrice','retailPrice']) {
      if (body[f] !== undefined && body[f] !== '' && num(body[f]) === null) return badRequest(`Invalid ${f}`);
    }
    const product = await prisma.product.create({
      data: {
        sku: skuToSave,
        name: body.name,
        nameEn: body.nameEn || '',
        category: body.category,
        unit: body.unit,
        unitEn: body.unitEn || '',
        quantity: num(body.quantity) ?? 0,
        minStock: num(body.minStock) ?? 0,
        costPrice: num(body.costPrice) ?? 0,
        retailPrice: num(body.retailPrice) ?? 0,
        supplier: body.supplier || null,
        reserved: 0
      }
    });
    return NextResponse.json(product);
  } catch (error: any) {
    return serverError('API error:', error);
  }
}
