ALTER TABLE "User" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "Transaction_createdAt_idx" ON "Transaction"("createdAt");
CREATE INDEX "Log_createdAt_idx" ON "Log"("createdAt");
CREATE INDEX "Expense_createdAt_idx" ON "Expense"("createdAt");
DELETE FROM "WpConfig" WHERE "key" LIKE 'wordpress\_%';
