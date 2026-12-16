import { NextResponse } from 'next/server';
import { serverError, num, readJson, badRequest } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function PUT(req: Request, props: { params: Promise<{ id: string }> }) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const params = await props.params;
    const { id } = params;
    const body = await readJson(req); if (!body) return badRequest('Invalid JSON');

    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }
    const skuToSave = body.sku || existing.sku;
    
    const product = await prisma.product.update({
      where: { id },
      data: {
        sku: skuToSave,
        name: body.name ?? existing.name,
        nameEn: body.nameEn !== undefined ? body.nameEn : existing.nameEn,
        category: body.category ?? existing.category,
        unit: body.unit ?? existing.unit,
        unitEn: body.unitEn !== undefined ? body.unitEn : existing.unitEn,
        quantity: body.quantity === undefined ? existing.quantity : (num(body.quantity) ?? existing.quantity),
        minStock: body.minStock === undefined ? existing.minStock : (num(body.minStock) ?? existing.minStock),
        costPrice: body.costPrice === undefined ? existing.costPrice : (num(body.costPrice) ?? existing.costPrice),
        retailPrice: body.retailPrice === undefined ? existing.retailPrice : (num(body.retailPrice) ?? existing.retailPrice),
        supplier: body.supplier !== undefined ? (body.supplier || null) : existing.supplier,
      }
    });
    return NextResponse.json(product);
  } catch (error: any) {
    return serverError('API error:', error);
  }
}

export async function DELETE(req: Request, props: { params: Promise<{ id: string }> }) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const params = await props.params;
    const { id } = params;
    await prisma.product.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return serverError('API error:', error);
  }
}
