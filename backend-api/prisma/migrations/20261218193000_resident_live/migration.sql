BEGIN;
CREATE TABLE "ResidentContent" (
  "id" TEXT PRIMARY KEY, "kind" TEXT NOT NULL, "title" TEXT NOT NULL, "description" TEXT NOT NULL,
  "published" BOOLEAN NOT NULL DEFAULT false, "startsAt" TIMESTAMP(3), "endsAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ResidentContent_kind_published_idx" ON "ResidentContent"("kind","published");
CREATE TABLE "ResidentCase" (
  "id" TEXT PRIMARY KEY, "kind" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'OPEN', "details" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL, "unitId" TEXT NOT NULL, "contentId" TEXT,
  "assignedSecurityUserId" TEXT, "startsAt" TIMESTAMP(3), "endsAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ResidentCase_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ResidentCase_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ResidentCase_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "ResidentContent"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "ResidentCase_assignedSecurityUserId_fkey" FOREIGN KEY ("assignedSecurityUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "ResidentCase_valid_period" CHECK ("startsAt" IS NULL OR "endsAt" IS NULL OR "endsAt" > "startsAt")
);
CREATE INDEX "ResidentCase_ownerId_createdAt_idx" ON "ResidentCase"("ownerId","createdAt");
CREATE INDEX "ResidentCase_status_kind_idx" ON "ResidentCase"("status","kind");
CREATE INDEX "ResidentCase_assignedSecurityUserId_status_idx" ON "ResidentCase"("assignedSecurityUserId","status");
CREATE TABLE "ResidentCaseEvent" (
  "id" TEXT PRIMARY KEY, "caseId" TEXT NOT NULL, "actorId" TEXT NOT NULL,
  "actorRole" TEXT NOT NULL, "action" TEXT NOT NULL, "note" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ResidentCaseEvent_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ResidentCase"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ResidentCaseEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ResidentCaseEvent_caseId_createdAt_idx" ON "ResidentCaseEvent"("caseId","createdAt");
COMMIT;
