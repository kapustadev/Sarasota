import path from 'path';
import os from 'os';

const IS_VERCEL = process.env.VERCEL === '1' || !!process.env.VERCEL_ENV;

// Where JSON backups are stored. Set BACKUP_DIR to a persistent volume in production
// (e.g. /data/backups on Dokploy) so backups survive redeploys.
export const BACKUP_DIR = process.env.BACKUP_DIR
  || (IS_VERCEL ? path.join(os.tmpdir(), 'prisma-backups') : path.join(process.cwd(), 'prisma'));

export function isSafeBackupName(filename: string | null | undefined): filename is string {
  return !!filename
    && filename === path.basename(filename)
    && filename.startsWith('backup-')
    && filename.endsWith('.json');
}
