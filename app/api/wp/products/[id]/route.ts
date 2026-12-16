import { NextResponse } from 'next/server';
import { serverError, parseJsonSafe } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { WooCommerceClient } from '@/lib/woocommerce';
import { prisma } from '@/lib/prisma';

export async function GET(req: Request, props: { params: Promise<{ id: string }> }) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const { id: idStr } = await props.params;
    const id = parseInt(idStr);
    if (isNaN(id)) return NextResponse.json({ error: 'Invalid product ID' }, { status: 400 });
    const cached = await WooCommerceClient.getProducts();
    const found = cached.find(p => p.id === id);
    if (found) return NextResponse.json(found);
    const fresh = await WooCommerceClient.getProduct(id);
    return NextResponse.json(fresh);
  } catch (error: any) {
    return serverError('API error:', error);
  }
}

export async function PUT(req: Request, props: { params: Promise<{ id: string }> }) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const params = await props.params;
    const id = parseInt(params.id);
    if (isNaN(id)) {
      return NextResponse.json({ error: 'Invalid product ID' }, { status: 400 });
    }

    const body = await req.json();
    const { 
      name, 
      sku, 
      price, 
      regular_price, 
      sale_price, 
      stock_quantity, 
      manage_stock, 
      barcode, 
      description, 
      short_description, 
      status, 
      categories, 
      recipe,
      supplier,
      updateLocalOnly
    } = body;

    const parentId = parseInt(body.parent_id || body.parentId);

    // 1. Update WooCommerce Product or Variation Fields
    let updatedWcProd: any = { id, name, sku, barcode };

    if (!updateLocalOnly) {
      if (parentId && !isNaN(parentId)) {
      updatedWcProd = await WooCommerceClient.updateVariation(parentId, id, {
        sku,
        regular_price: regular_price || price || undefined,
        sale_price,
        stock_quantity: (stock_quantity !== undefined && stock_quantity !== '') ? parseInt(stock_quantity) : undefined,
        manage_stock: manage_stock !== undefined ? !!manage_stock : undefined,
        barcode,
        description
      });
    } else {
      updatedWcProd = await WooCommerceClient.updateProduct(id, {
        name,
        sku,
        price,
        regular_price: regular_price || price,
        sale_price,
        stock_quantity: (stock_quantity !== undefined && stock_quantity !== '') ? parseInt(stock_quantity) : undefined,
        manage_stock: manage_stock !== undefined ? !!manage_stock : undefined,
        barcode,
        description,
        short_description,
        status,
        categories
      });
    }
    }

    // 2. Upsert Recipe Locally in WpProductRecipe
    let recipeRecord = null;
    if (recipe && Array.isArray(recipe)) {
      // Check if a recipe already exists
      const existing = await prisma.wpProductRecipe.findUnique({
        where: { wpProductId: id }
      });

      if (existing) {
        recipeRecord = await prisma.wpProductRecipe.update({
          where: { wpProductId: id },
          data: {
            wpProductName: name || updatedWcProd?.name || 'Без названия',
            sku: sku !== undefined ? sku : (updatedWcProd?.sku || existing.sku),
            barcode: barcode !== undefined ? barcode : (updatedWcProd?.barcode || existing.barcode),
            recipe: JSON.stringify(recipe),
            supplier: supplier !== undefined ? (supplier || null) : existing.supplier
          }
        });
      } else if (recipe.length > 0 || supplier) {
        recipeRecord = await prisma.wpProductRecipe.create({
          data: {
            wpProductId: id,
            wpProductName: name || updatedWcProd?.name || 'Без названия',
            sku: sku || updatedWcProd?.sku || null,
            barcode: barcode || updatedWcProd?.barcode || null,
            recipe: JSON.stringify(recipe),
            supplier: supplier || null
          }
        });
      }
    }

    return NextResponse.json({
      ...updatedWcProd,
      recipe: recipeRecord ? parseJsonSafe(recipeRecord.recipe, []) : [],
      supplier: recipeRecord?.supplier || null,
      isLinked: !!recipeRecord || recipe?.length > 0
    });
  } catch (error: any) {
    console.error('Error updating WP product:', error);
    return serverError('API error:', error);
  }
}

export async function DELETE(req: Request, props: { params: Promise<{ id: string }> }) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const params = await props.params;
    const id = parseInt(params.id);
    if (isNaN(id)) {
      return NextResponse.json({ error: 'Invalid product ID' }, { status: 400 });
    }

    // Delete WooCommerce Product (force=true)
    await WooCommerceClient.deleteProduct(id, true);

    // Also delete any local recipe associated with it
    try {
      await prisma.wpProductRecipe.delete({
        where: { wpProductId: id }
      });
    } catch (e) {
      // Ignore error if recipe doesn't exist
    }

    return NextResponse.json({ success: true, message: 'Товар успешно удален' });
  } catch (error: any) {
    console.error('Error deleting WP product:', error);
    return serverError('API error:', error);
  }
}
