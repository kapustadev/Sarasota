export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/session';
import { serverError, num, readJson, badRequest } from '@/lib/validate';
import { requireAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const expenses = await prisma.expense.findMany({
      orderBy: { createdAt: 'desc' }
    });

    let totalAmount = 0;
    let physicalTotal = 0;
    let onlineTotal = 0;

    const categoryBreakdown: Record<string, { category: string; amount: number; channel: string }> = {};

    expenses.forEach(e => {
      totalAmount += e.amount;
      if (e.channel === 'PHYSICAL') {
        physicalTotal += e.amount;
      } else {
        onlineTotal += e.amount;
      }

      const key = `${e.channel}-${e.category}`;
      if (!categoryBreakdown[key]) {
        categoryBreakdown[key] = {
          category: e.category,
          amount: 0,
          channel: e.channel
        };
      }
      categoryBreakdown[key].amount += e.amount;
    });

    return NextResponse.json({
      expenses,
      metrics: {
        total: totalAmount,
        physical: physicalTotal,
        online: onlineTotal
      },
      categoryBreakdown: Object.values(categoryBreakdown)
    });
  } catch (error: any) {
    console.error('Error fetching expenses:', error);
    return serverError('API error:', error);
  }
}

export async function POST(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  try {
    const body = await readJson(req); if (!body) return badRequest('Invalid JSON');
    const { description, amount, category, channel } = body;

    if (!description || amount === undefined || !category || !channel) {
      return NextResponse.json({ error: 'Все поля обязательны для заполнения' }, { status: 400 });
    }

    const expense = await prisma.expense.create({
      data: {
        description: description.trim(),
        amount: num(amount, 0.01) ?? (() => { throw new Error('INVALID_AMOUNT'); })(),
        category: category.trim(),
        channel
      }
    });

    // Create log entry
    await prisma.log.create({
      data: {
        action: 'ADD_EXPENSE',
        details: `Внесен расход: "${description.trim()}" в категорию "${category.trim()}" на сумму $${(num(amount) ?? 0).toFixed(2)} (${channel === 'PHYSICAL' ? 'Магазин' : 'Интернет-магазин'})`,
        userId: getSessionFromRequest(req)?.uid || 'SYSTEM'
      }
    });

    return NextResponse.json({ success: true, expense });
  } catch (error: any) {
    console.error('Error creating expense:', error);
    if (error?.message === 'INVALID_AMOUNT') return badRequest('Неверная сумма');
    return serverError('API error:', error);
  }
}
