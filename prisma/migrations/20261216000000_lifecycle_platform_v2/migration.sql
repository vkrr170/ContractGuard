-- Additive, non-destructive schema migration for ContractGuard v2 Decision-Support Platform.
-- Preserves all existing User, Account, Session, VerificationToken, ContractReport, PaymentReceipt, and UsedNonce rows.

-- AlterTable: User
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "businessProfileJson" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "privacyPrefsJson" TEXT;

-- AlterTable: ContractReport
ALTER TABLE "ContractReport" ADD COLUMN IF NOT EXISTS "workspaceId" TEXT;
ALTER TABLE "ContractReport" ADD COLUMN IF NOT EXISTS "versionId" TEXT;
ALTER TABLE "ContractReport" ADD COLUMN IF NOT EXISTS "schemaVersion" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ContractReport" ADD COLUMN IF NOT EXISTS "reportType" TEXT NOT NULL DEFAULT 'CONTRACT';
ALTER TABLE "ContractReport" ADD COLUMN IF NOT EXISTS "overallVerdict" TEXT;
ALTER TABLE "ContractReport" ADD COLUMN IF NOT EXISTS "confidenceLevel" TEXT;
ALTER TABLE "ContractReport" ADD COLUMN IF NOT EXISTS "contextJson" TEXT;
ALTER TABLE "ContractReport" ADD COLUMN IF NOT EXISTS "textRetained" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ContractReport" ADD COLUMN IF NOT EXISTS "isArchived" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable: ContractWorkspace
CREATE TABLE IF NOT EXISTS "ContractWorkspace" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "contractType" TEXT NOT NULL DEFAULT 'GENERAL',
    "lifecycleStage" TEXT NOT NULL DEFAULT 'UNDER_REVIEW',
    "documentForm" TEXT NOT NULL DEFAULT 'DRAFT',
    "partiesJson" TEXT,
    "userPartyName" TEXT,
    "userRole" TEXT,
    "governingLaw" TEXT,
    "jurisdiction" TEXT,
    "purpose" TEXT,
    "userConcerns" TEXT,
    "tenderProfileJson" TEXT,
    "retentionMode" TEXT NOT NULL DEFAULT 'PERMANENT',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContractWorkspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable: ContractVersion
CREATE TABLE IF NOT EXISTS "ContractVersion" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "versionLabel" TEXT NOT NULL,
    "documentKind" TEXT NOT NULL DEFAULT 'MAIN',
    "fileName" TEXT,
    "contractText" TEXT NOT NULL,
    "textRetained" BOOLEAN NOT NULL DEFAULT true,
    "wasRedacted" BOOLEAN NOT NULL DEFAULT false,
    "contentHash" TEXT NOT NULL,
    "completenessJson" TEXT,
    "supportingDocsJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContractVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable: ContractComparison
CREATE TABLE IF NOT EXISTS "ContractComparison" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "baseVersionId" TEXT NOT NULL,
    "revisedVersionId" TEXT NOT NULL,
    "summaryVerdict" TEXT,
    "comparisonJson" TEXT NOT NULL,
    "paymentSessionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContractComparison_pkey" PRIMARY KEY ("id")
);

-- CreateTable: NegotiationPackage
CREATE TABLE IF NOT EXISTS "NegotiationPackage" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "reportId" TEXT,
    "title" TEXT NOT NULL,
    "selectedRiskIdsJson" TEXT NOT NULL,
    "packageJson" TEXT NOT NULL,
    "editedMarkdown" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NegotiationPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable: WorkspaceObligation
CREATE TABLE IF NOT EXISTS "WorkspaceObligation" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "versionId" TEXT,
    "reportId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "responsibleParty" TEXT NOT NULL,
    "isUserObligation" BOOLEAN NOT NULL DEFAULT true,
    "clauseReference" TEXT,
    "dueType" TEXT NOT NULL DEFAULT 'RELATIVE_EVENT',
    "dueDate" TIMESTAMP(3),
    "dueDateText" TEXT,
    "triggerEvent" TEXT,
    "recurrenceRule" TEXT,
    "consequences" TEXT,
    "status" TEXT NOT NULL DEFAULT 'EXTRACTED',
    "reminderDaysBefore" INTEGER NOT NULL DEFAULT 7,
    "reminderEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkspaceObligation_pkey" PRIMARY KEY ("id")
);

-- CreateTable: TenderChecklistItem
CREATE TABLE IF NOT EXISTS "TenderChecklistItem" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "reportId" TEXT,
    "category" TEXT NOT NULL,
    "requirementTitle" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "clauseReference" TEXT,
    "isMandatory" BOOLEAN NOT NULL DEFAULT true,
    "matchStatus" TEXT NOT NULL DEFAULT 'VERIFICATION_REQUIRED',
    "matchReason" TEXT,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenderChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable: WorkspaceChatMessage
CREATE TABLE IF NOT EXISTS "WorkspaceChatMessage" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "versionId" TEXT,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "citationsJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkspaceChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable: PaymentSession
CREATE TABLE IF NOT EXISTS "PaymentSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workspaceId" TEXT,
    "versionId" TEXT,
    "purpose" TEXT NOT NULL DEFAULT 'CONTRACT_ANALYSIS',
    "requestHash" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "asset" TEXT NOT NULL DEFAULT 'ALGO',
    "network" TEXT NOT NULL DEFAULT 'algorand-testnet',
    "payTo" TEXT NOT NULL,
    "fromAddr" TEXT,
    "txId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'CHALLENGE_ISSUED',
    "errorMessage" TEXT,
    "pendingPayloadJson" TEXT,
    "reportId" TEXT,
    "comparisonId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ContractWorkspace_userId_updatedAt_idx" ON "ContractWorkspace"("userId", "updatedAt");
CREATE INDEX IF NOT EXISTS "ContractVersion_workspaceId_versionNumber_idx" ON "ContractVersion"("workspaceId", "versionNumber");
CREATE INDEX IF NOT EXISTS "ContractReport_userId_createdAt_idx" ON "ContractReport"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "ContractReport_workspaceId_idx" ON "ContractReport"("workspaceId");
CREATE INDEX IF NOT EXISTS "ContractComparison_workspaceId_createdAt_idx" ON "ContractComparison"("workspaceId", "createdAt");
CREATE INDEX IF NOT EXISTS "NegotiationPackage_workspaceId_createdAt_idx" ON "NegotiationPackage"("workspaceId", "createdAt");
CREATE INDEX IF NOT EXISTS "WorkspaceObligation_workspaceId_dueDate_idx" ON "WorkspaceObligation"("workspaceId", "dueDate");
CREATE INDEX IF NOT EXISTS "TenderChecklistItem_workspaceId_idx" ON "TenderChecklistItem"("workspaceId");
CREATE INDEX IF NOT EXISTS "WorkspaceChatMessage_workspaceId_createdAt_idx" ON "WorkspaceChatMessage"("workspaceId", "createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentSession_nonce_key" ON "PaymentSession"("nonce");
CREATE INDEX IF NOT EXISTS "PaymentSession_userId_requestHash_idx" ON "PaymentSession"("userId", "requestHash");
CREATE INDEX IF NOT EXISTS "PaymentSession_userId_status_idx" ON "PaymentSession"("userId", "status");

-- AddForeignKey (guarded for idempotency)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ContractWorkspace_userId_fkey') THEN
    ALTER TABLE "ContractWorkspace" ADD CONSTRAINT "ContractWorkspace_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ContractVersion_workspaceId_fkey') THEN
    ALTER TABLE "ContractVersion" ADD CONSTRAINT "ContractVersion_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "ContractWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ContractReport_workspaceId_fkey') THEN
    ALTER TABLE "ContractReport" ADD CONSTRAINT "ContractReport_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "ContractWorkspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ContractReport_versionId_fkey') THEN
    ALTER TABLE "ContractReport" ADD CONSTRAINT "ContractReport_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ContractVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ContractComparison_workspaceId_fkey') THEN
    ALTER TABLE "ContractComparison" ADD CONSTRAINT "ContractComparison_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "ContractWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ContractComparison_baseVersionId_fkey') THEN
    ALTER TABLE "ContractComparison" ADD CONSTRAINT "ContractComparison_baseVersionId_fkey" FOREIGN KEY ("baseVersionId") REFERENCES "ContractVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ContractComparison_revisedVersionId_fkey') THEN
    ALTER TABLE "ContractComparison" ADD CONSTRAINT "ContractComparison_revisedVersionId_fkey" FOREIGN KEY ("revisedVersionId") REFERENCES "ContractVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'NegotiationPackage_workspaceId_fkey') THEN
    ALTER TABLE "NegotiationPackage" ADD CONSTRAINT "NegotiationPackage_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "ContractWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WorkspaceObligation_workspaceId_fkey') THEN
    ALTER TABLE "WorkspaceObligation" ADD CONSTRAINT "WorkspaceObligation_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "ContractWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WorkspaceObligation_versionId_fkey') THEN
    ALTER TABLE "WorkspaceObligation" ADD CONSTRAINT "WorkspaceObligation_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ContractVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TenderChecklistItem_workspaceId_fkey') THEN
    ALTER TABLE "TenderChecklistItem" ADD CONSTRAINT "TenderChecklistItem_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "ContractWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WorkspaceChatMessage_workspaceId_fkey') THEN
    ALTER TABLE "WorkspaceChatMessage" ADD CONSTRAINT "WorkspaceChatMessage_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "ContractWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WorkspaceChatMessage_versionId_fkey') THEN
    ALTER TABLE "WorkspaceChatMessage" ADD CONSTRAINT "WorkspaceChatMessage_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ContractVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PaymentSession_userId_fkey') THEN
    ALTER TABLE "PaymentSession" ADD CONSTRAINT "PaymentSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PaymentSession_workspaceId_fkey') THEN
    ALTER TABLE "PaymentSession" ADD CONSTRAINT "PaymentSession_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "ContractWorkspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PaymentSession_versionId_fkey') THEN
    ALTER TABLE "PaymentSession" ADD CONSTRAINT "PaymentSession_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ContractVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;
