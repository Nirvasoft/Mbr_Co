-- AlterTable: add password reset + backup codes to User
ALTER TABLE "User"
  ADD COLUMN "passwordResetToken"  TEXT UNIQUE,
  ADD COLUMN "passwordResetExpiry" TIMESTAMP(3),
  ADD COLUMN "mfaBackupCodes"      TEXT[] NOT NULL DEFAULT '{}';

-- AlterTable: add attempt counter + locked timestamp to MfaToken
ALTER TABLE "MfaToken"
  ADD COLUMN "failedAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lockedAt"       TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "MfaToken_userId_purpose_isUsed_idx" ON "MfaToken"("userId", "purpose", "isUsed");
