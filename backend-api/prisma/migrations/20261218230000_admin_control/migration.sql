BEGIN;
-- Additive upgrade. Existing account IDs, passwords, records and ownership history remain intact.
ALTER TABLE "Unit" ALTER COLUMN "ownerId" DROP NOT NULL;
ALTER TABLE "ServiceType" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ServiceType" ADD COLUMN "description" TEXT;
ALTER TABLE "CommunityPost" ADD COLUMN "hidden" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "QrInvite" ADD COLUMN "createdAt" TIMESTAMP(3);
ALTER TABLE "QrInvite" ALTER COLUMN "createdAt" SET DEFAULT CURRENT_TIMESTAMP;
-- Historical invite issue dates were not stored. Leave them NULL.
CREATE TABLE "AdminRecord" (
  "kind" TEXT NOT NULL, "entityId" TEXT NOT NULL, "code" TEXT,
  "data" JSONB NOT NULL DEFAULT '{}', "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminRecord_pkey" PRIMARY KEY ("kind","entityId")
);
CREATE UNIQUE INDEX "AdminRecord_kind_code_key" ON "AdminRecord"("kind","code");
COMMIT;
