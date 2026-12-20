BEGIN;
CREATE TABLE "ManagementMessage" ("id" TEXT PRIMARY KEY, "senderId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE, "recipientId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE, "subject" TEXT NOT NULL, "body" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "readAt" TIMESTAMP(3));
CREATE INDEX "ManagementMessage_recipientId_createdAt_idx" ON "ManagementMessage"("recipientId", "createdAt");
CREATE INDEX "ManagementMessage_senderId_createdAt_idx" ON "ManagementMessage"("senderId", "createdAt");
CREATE TABLE "ManagementNotice" ("id" TEXT PRIMARY KEY, "recipientId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE, "title" TEXT NOT NULL, "body" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "readAt" TIMESTAMP(3));
CREATE INDEX "ManagementNotice_recipientId_createdAt_idx" ON "ManagementNotice"("recipientId", "createdAt");
CREATE TABLE "EmergencyReport" ("id" TEXT PRIMARY KEY, "reporterId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE, "category" TEXT NOT NULL, "location" TEXT NOT NULL, "description" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'OPEN', "acknowledgedBy" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE, "acknowledgedAt" TIMESTAMP(3), "resolvedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "EmergencyReport_status_createdAt_idx" ON "EmergencyReport"("status", "createdAt");
CREATE INDEX "EmergencyReport_reporterId_idx" ON "EmergencyReport"("reporterId");
CREATE TABLE "ResortFacility" ("id" TEXT PRIMARY KEY, "name" TEXT NOT NULL UNIQUE, "description" TEXT NOT NULL, "active" BOOLEAN NOT NULL DEFAULT true, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE "FacilityBooking" ("id" TEXT PRIMARY KEY, "facilityId" TEXT NOT NULL REFERENCES "ResortFacility"("id") ON DELETE RESTRICT ON UPDATE CASCADE, "ownerId" TEXT NOT NULL REFERENCES "Owner"("id") ON DELETE RESTRICT ON UPDATE CASCADE, "startsAt" TIMESTAMP(3) NOT NULL, "endsAt" TIMESTAMP(3) NOT NULL, "status" TEXT NOT NULL DEFAULT 'PENDING', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "FacilityBooking_facilityId_startsAt_idx" ON "FacilityBooking"("facilityId", "startsAt");
CREATE INDEX "FacilityBooking_ownerId_idx" ON "FacilityBooking"("ownerId");

COMMIT;
