export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { requireAccess } from '@/lib/auth';
import { requireOwner } from '@/lib/require-owner';
import fs from 'fs';
import path from 'path';
import { BACKUP_DIR, isSafeBackupName } from '@/lib/backups';

const PRISMA_DIR = BACKUP_DIR;

export async function GET(req: Request) {
  const denied = await requireAccess(req); if (denied) return denied;
  const ownerDenied = requireOwner(req);
  if (ownerDenied) return ownerDenied;
  try {
    const { searchParams } = new URL(req.url);
    const filename = searchParams.get('filename');

    if (!isSafeBackupName(filename)) {
      return new Response('Invalid filename', { status: 400 });
    }

    const filePath = path.join(PRISMA_DIR, filename);
    if (!fs.existsSync(filePath)) {
      return new Response('File not found', { status: 404 });
    }

    const fileContent = fs.readFileSync(filePath, 'utf-8');
    return new Response(fileContent, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="${filename}"`
      }
    });
  } catch (error: any) {
    console.error('API error:', error); return new Response('Internal server error', { status: 500 });
  }
}
