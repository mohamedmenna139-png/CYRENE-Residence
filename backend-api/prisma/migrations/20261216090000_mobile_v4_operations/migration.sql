BEGIN;

CREATE TYPE "TaskApprovalStatus" AS ENUM ('NOT_SUBMITTED', 'PENDING', 'APPROVED', 'REJECTED');
ALTER TABLE "Task"
  ADD COLUMN "notes" TEXT,
  ADD COLUMN "approvalStatus" "TaskApprovalStatus" NOT NULL DEFAULT 'NOT_SUBMITTED',
  ADD COLUMN "supervisorApprovedById" TEXT,
  ADD COLUMN "supervisorApprovedAt" TIMESTAMP(3),
  ADD COLUMN "supervisorNotes" TEXT;
ALTER TABLE "Task" ADD CONSTRAINT "Task_supervisorApprovedById_fkey"
  FOREIGN KEY ("supervisorApprovedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "TaskLocationPing" (
  "id" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "lat" DOUBLE PRECISION NOT NULL,
  "lng" DOUBLE PRECISION NOT NULL,
  "accuracyM" DOUBLE PRECISION,
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TaskLocationPing_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TaskLocationPing_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "TaskLocationPing_taskId_recordedAt_idx" ON "TaskLocationPing"("taskId", "recordedAt");

CREATE TABLE "WorkerShift" (
  "id" TEXT NOT NULL,
  "workerId" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkerShift_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkerShift_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "WorkerShift_workerId_startsAt_idx" ON "WorkerShift"("workerId", "startsAt");
CREATE INDEX "WorkerShift_status_startsAt_idx" ON "WorkerShift"("status", "startsAt");

ALTER TABLE "SecurityShift"
  ADD COLUMN "handoverToName" TEXT,
  ADD COLUMN "handoverAt" TIMESTAMP(3),
  ADD COLUMN "handoverChecklist" JSONB;

CREATE TABLE "SecurityCheckpoint" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "area" TEXT NOT NULL,
  "description" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SecurityCheckpoint_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SecurityCheckpoint_code_key" ON "SecurityCheckpoint"("code");
CREATE INDEX "SecurityCheckpoint_active_area_idx" ON "SecurityCheckpoint"("active", "area");

CREATE TABLE "SecurityPatrol" (
  "id" TEXT NOT NULL,
  "securityId" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
  "notes" TEXT,
  CONSTRAINT "SecurityPatrol_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SecurityPatrol_securityId_fkey" FOREIGN KEY ("securityId") REFERENCES "SecurityStaff"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "SecurityPatrol_securityId_startedAt_idx" ON "SecurityPatrol"("securityId", "startedAt");
CREATE INDEX "SecurityPatrol_status_idx" ON "SecurityPatrol"("status");

CREATE TABLE "SecurityCheckpointVisit" (
  "id" TEXT NOT NULL,
  "patrolId" TEXT NOT NULL,
  "checkpointId" TEXT NOT NULL,
  "lat" DOUBLE PRECISION,
  "lng" DOUBLE PRECISION,
  "notes" TEXT,
  "photoUrl" TEXT,
  "visitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SecurityCheckpointVisit_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SecurityCheckpointVisit_patrolId_fkey" FOREIGN KEY ("patrolId") REFERENCES "SecurityPatrol"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SecurityCheckpointVisit_checkpointId_fkey" FOREIGN KEY ("checkpointId") REFERENCES "SecurityCheckpoint"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "SecurityCheckpointVisit_patrolId_visitedAt_idx" ON "SecurityCheckpointVisit"("patrolId", "visitedAt");
CREATE INDEX "SecurityCheckpointVisit_checkpointId_visitedAt_idx" ON "SecurityCheckpointVisit"("checkpointId", "visitedAt");

CREATE TABLE "PushDeviceToken" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "platform" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PushDeviceToken_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PushDeviceToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PushDeviceToken_token_key" ON "PushDeviceToken"("token");
CREATE INDEX "PushDeviceToken_userId_idx" ON "PushDeviceToken"("userId");

CREATE TABLE "MediaAsset" (
  "id" TEXT NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "originalName" TEXT NOT NULL,
  "storageName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MediaAsset_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MediaAsset_storageName_key" ON "MediaAsset"("storageName");
CREATE INDEX "MediaAsset_uploadedById_createdAt_idx" ON "MediaAsset"("uploadedById", "createdAt");

CREATE TABLE "ManagementMessageAttachment" (
  "id" TEXT NOT NULL,
  "messageId" TEXT NOT NULL,
  "mediaAssetId" TEXT NOT NULL,
  CONSTRAINT "ManagementMessageAttachment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ManagementMessageAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ManagementMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ManagementMessageAttachment_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ManagementMessageAttachment_messageId_mediaAssetId_key" ON "ManagementMessageAttachment"("messageId", "mediaAssetId");
CREATE INDEX "ManagementMessageAttachment_mediaAssetId_idx" ON "ManagementMessageAttachment"("mediaAssetId");

CREATE TABLE "OfflineOperation" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "operationId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "resultId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'SYNCED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OfflineOperation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OfflineOperation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "OfflineOperation_userId_operationId_key" ON "OfflineOperation"("userId", "operationId");
CREATE INDEX "OfflineOperation_userId_syncedAt_idx" ON "OfflineOperation"("userId", "syncedAt");

COMMIT;
