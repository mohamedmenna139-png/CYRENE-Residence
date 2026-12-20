import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../common/audit/audit.service";
import { PushService } from "../common/push/push.service";
import { CreateQrInviteDto } from "./dto/create-qr-invite.dto";
import { VerifyQrDto } from "./dto/verify-qr.dto";
import { CreateVisitorDto } from "./dto/create-visitor.dto";
import { CreateIncidentDto } from "./dto/create-incident.dto";
import { ResolveIncidentDto } from "./dto/resolve-incident.dto";
import { CreateParcelDto } from "./dto/create-parcel.dto";
import { CollectParcelDto } from "./dto/collect-parcel.dto";

@Injectable()
export class SecurityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly push: PushService
  ) {}

  async visitorLogs(today: boolean) {
    const where = today
      ? { enteredAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } }
      : {};

    return this.prisma.visitorLog.findMany({
      where,
      orderBy: { enteredAt: "desc" },
      take: 200,
      include: { qrInvite: { include: { owner: true } }, unit: true },
    });
  }

  qrInvites() {
    return this.prisma.qrInvite.findMany({
      include: { owner: true },
      orderBy: { validFrom: "desc" },
      take: 200,
    });
  }

  async createQrInvite(dto: CreateQrInviteDto, actorId?: string) {
    const guestName = dto.guestName?.trim();
    const validFrom = new Date(dto.validFrom), validTo = new Date(dto.validTo);
    if (!guestName) throw new BadRequestException("Guest name is required");
    if (!(validTo > validFrom)) throw new BadRequestException("The invitation must end after it starts");
    if (validTo <= new Date()) throw new BadRequestException("The invitation window has already ended");
    if ((dto.maxGuests ?? 1) > 50) throw new BadRequestException("An invitation can cover at most 50 guests");
    if (!(await this.prisma.owner.count({ where: { id: dto.ownerId, user: { status: "ACTIVE" } } }))) throw new BadRequestException("Select an active owner");
    const invite = await this.prisma.qrInvite.create({
      data: { ownerId: dto.ownerId, guestName, maxGuests: dto.maxGuests ?? 1, validFrom, validTo },
    });
    await this.audit.log({ actorId, action: "security.qr.create", entityType: "QrInvite", entityId: invite.id, outcome: "SUCCESS", safeMetadata: { ownerId: dto.ownerId } });
    return invite;
  }

  staffOnDuty() {
    return this.prisma.securityStaff.findMany({
      include: { shifts: { where: { endedAt: null }, take: 1 } },
    });
  }

  incidentsThisWeek() {
    const since = new Date();
    since.setDate(since.getDate() - 7);
    return this.prisma.incident.count({ where: { createdAt: { gte: since } } });
  }

  // ---- QR gate verification (the real scan flow, not a mock) ------------

  /**
   * Single-use, time-windowed check-in. Deliberately NOT idempotent on
   * retry (unlike Task start/end or Attendance check-in): the side effect
   * here is "a specific person is let into the compound", and silently
   * succeeding on a second call would mean a second physical admission on
   * one invite. A repeat scan (double-tap, or a different guard scanning
   * the same code later) must fail loudly, not no-op.
   */
  async verifyQrInvite(qrInviteId: string, scannedByUserId: string, dto: VerifyQrDto) {
    const invite = await this.prisma.qrInvite.findUnique({
      where: { id: qrInviteId },
      include: { owner: true },
    });
    if (!invite) throw new NotFoundException("Invite not found");

    const now = new Date();

    if (invite.status !== "PENDING") {
      throw new ConflictException(`This invite is already ${invite.status.toLowerCase()}`);
    }
    if (now < invite.validFrom) {
      throw new BadRequestException("This invite isn't valid yet");
    }
    if (now > invite.validTo) {
      // Lazy expiry: flip it the moment anyone actually checks, rather than
      // running a background sweep job for a predicate that's cheap to
      // compute on read. Guarded so a concurrent verify can't un-expire it.
      await this.prisma.qrInvite.updateMany({
        where: { id: qrInviteId, status: "PENDING" },
        data: { status: "EXPIRED" },
      });
      throw new BadRequestException("This invite has expired");
    }

    // Consume the invite and create the entry log atomically. The owner's
    // chosen unit is authoritative for mobile invitations.
    const visitorLog = await this.prisma.$transaction(async tx => {
      const rows = await tx.$queryRaw<{data: {unitId?:string;plateNumber?:string}}[]>`SELECT "data" FROM "AdminRecord" WHERE "kind"='invitations' AND "entityId"=${qrInviteId}`;
      const meta = rows[0]?.data ?? {};
      const unitId = meta.unitId ?? dto.unitId;
      if (meta.unitId && dto.unitId && dto.unitId !== meta.unitId) throw new BadRequestException("The invite belongs to a different unit");
      if (unitId && !await tx.unit.findFirst({where:{id:unitId,ownerId:invite.ownerId},select:{id:true}})) throw new BadRequestException("The unit is no longer linked to this owner");
      const transitioned = await tx.qrInvite.updateMany({
        where: { id: qrInviteId, status: "PENDING", validFrom:{lte:now}, validTo:{gte:now} },
        data: { status: "USED", usedAt: now, scannedById: scannedByUserId },
      });
      if (transitioned.count !== 1) throw new ConflictException("This invite is no longer valid");
      return tx.visitorLog.create({data:{
        name:dto.visitorName??invite.guestName,reason:"QR invite",plateNumber:dto.plateNumber??meta.plateNumber,unitId,qrInviteId,
      }});
    });

    await this.audit.log({
      actorId: scannedByUserId,
      action: "security.qr.verify",
      entityType: "QrInvite",
      entityId: qrInviteId,
      outcome: "SUCCESS",
      safeMetadata: { ownerId: invite.ownerId },
    });

    return {
      invite: { ...invite, status: "USED" as const, usedAt: now, scannedById: scannedByUserId },
      visitorLog,
    };
  }

  // ---- Manual (non-QR) gate log ------------------------------------------

  async createVisitorLog(dto: CreateVisitorDto, actorId?: string) {
    if (!dto.name?.trim()) throw new BadRequestException("Visitor name is required");
    if (dto.unitId && !(await this.prisma.unit.count({ where: { id: dto.unitId } }))) throw new BadRequestException("Unknown unit");
    const entry = await this.prisma.visitorLog.create({
      data: {
        name: dto.name.trim(),
        reason: dto.reason?.trim() || null,
        plateNumber: dto.plateNumber,
        unitId: dto.unitId,
      },
    });
    await this.audit.log({ actorId, action: "security.visitor.enter", entityType: "VisitorLog", entityId: entry.id, outcome: "SUCCESS" });
    return entry;
  }

  async exitVisitor(id: string, actorId?: string) {
    const log = await this.prisma.visitorLog.findUnique({ where: { id } });
    if (!log) throw new NotFoundException("Visitor log entry not found");
    if (log.exitedAt) return log; // idempotent: already marked exited

    const updated = await this.prisma.visitorLog.update({
      where: { id },
      data: { exitedAt: new Date() },
    });
    await this.audit.log({ actorId, action: "security.visitor.exit", entityType: "VisitorLog", entityId: id, outcome: "SUCCESS" });
    return updated;
  }

  // ---- Vehicle lookup at the gate ----------------------------------------

  lookupVehicleByPlate(plate: string) {
    const trimmed = plate?.trim();
    if (!trimmed) return Promise.resolve([]); // no "contains everything" query on an empty param

    return this.prisma.vehicle.findMany({
      where: { plateNumber: { contains: trimmed, mode: "insensitive" } },
      include: { owner: { include: { units: true } } },
      take: 5,
    });
  }

  // ---- Incidents ----------------------------------------------------------

  async createIncident(reportedByUserId: string, dto: CreateIncidentDto) {
    const incident = await this.prisma.incident.create({
      data: {
        reportedByUserId,
        description: dto.description,
        photoUrl: dto.photoUrl,
        severity: dto.severity ?? "LOW",
      },
    });

    await this.audit.log({
      actorId: reportedByUserId,
      action: "security.incident.create",
      entityType: "Incident",
      entityId: incident.id,
      outcome: "SUCCESS",
      safeMetadata: { severity: incident.severity },
    });
    const recipients = await this.prisma.user.findMany({ where: { role: { in: ["ADMIN", "SECURITY"] }, status: "ACTIVE" }, select: { id: true } });
    if (recipients.length) {
      await this.prisma.managementNotice.createMany({ data: recipients.map(r => ({ recipientId: r.id, title: "بلاغ أمني جديد", body: incident.description.slice(0, 180) })) });
      await Promise.all(recipients.map(r => this.push.sendToUser(r.id, "بلاغ أمني جديد", incident.description.slice(0, 180), { type: "security_incident", incidentId: incident.id })));
    }
    return incident;
  }

  listIncidents(status?: string) {
    // Coerce rather than reject: an unrecognized value just means "no
    // filter" instead of a raw DB enum error surfacing as a 500 (same
    // defensive-default approach as MeWorkerService.getTasks's status param).
    const valid = ["OPEN", "IN_PROGRESS", "RESOLVED"];
    const where = status && valid.includes(status) ? { status: status as any } : {};
    return this.prisma.incident.findMany({
      where,
      include: { reportedByUser: { select: { id: true, email: true, role: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
  }

  async resolveIncident(id: string, actorId: string, dto: ResolveIncidentDto) {
    const incident = await this.prisma.incident.findUnique({ where: { id } });
    if (!incident) throw new NotFoundException("Incident not found");
    if (incident.status === "RESOLVED") return incident; // idempotent no-op

    const updated = await this.prisma.incident.update({
      where: { id },
      data: { status: "RESOLVED", resolvedAt: new Date(), resolutionNotes: dto.resolutionNotes },
    });

    await this.audit.log({
      actorId,
      action: "security.incident.resolve",
      entityType: "Incident",
      entityId: id,
      outcome: "SUCCESS",
    });

    return updated;
  }

  // ---- Parcels --------------------------------------------------------------

  async createParcel(receivedById: string, dto: CreateParcelDto) {
    const owner = await this.prisma.owner.findUnique({ where: { id: dto.ownerId } });
    if (!owner) throw new BadRequestException("Unknown owner");

    const parcel = await this.prisma.parcel.create({
      data: {
        ownerId: dto.ownerId,
        description: dto.description,
        photoUrl: dto.photoUrl,
        receivedById,
      },
    });

    await this.audit.log({
      actorId: receivedById,
      action: "security.parcel.create",
      entityType: "Parcel",
      entityId: parcel.id,
      outcome: "SUCCESS",
      safeMetadata: { ownerId: dto.ownerId },
    });
    const ownerUser = await this.prisma.owner.findUnique({ where: { id: dto.ownerId }, select: { userId: true } });
    if (ownerUser) {
      await this.prisma.managementNotice.create({ data: { recipientId: ownerUser.userId, title: "وصل طرد جديد", body: dto.description.slice(0, 180) } });
      await this.push.sendToUser(ownerUser.userId, "وصل طرد جديد", dto.description.slice(0, 180), { type: "parcel_received", parcelId: parcel.id });
    }
    return parcel;
  }

  listParcels(status?: string) {
    const valid = ["PENDING", "COLLECTED"];
    const where = status && valid.includes(status) ? { status: status as any } : {};
    return this.prisma.parcel.findMany({
      where,
      include: { owner: true, receivedByUser: { select: { id: true, email: true, role: true } } },
      orderBy: { receivedAt: "desc" },
      take: 200,
    });
  }

  async collectParcel(id: string, actorId: string, dto: CollectParcelDto) {
    const parcel = await this.prisma.parcel.findUnique({ where: { id } });
    if (!parcel) throw new NotFoundException("Parcel not found");
    if (parcel.status === "COLLECTED") return parcel; // idempotent no-op

    const transitioned = await this.prisma.parcel.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "COLLECTED", collectedAt: new Date(), collectedByName: dto.collectedByName },
    });

    const current = await this.prisma.parcel.findUniqueOrThrow({ where: { id } });
    if (transitioned.count > 0) {
      await this.audit.log({
        actorId,
        action: "security.parcel.collect",
        entityType: "Parcel",
        entityId: id,
        outcome: "SUCCESS",
      });
      const ownerUser = await this.prisma.owner.findUnique({ where: { id: current.ownerId }, select: { userId: true } });
      if (ownerUser) await this.push.sendToUser(ownerUser.userId, "تم استلام الطرد", dto.collectedByName, { type: "parcel_collected", parcelId: id });
    }
    return current;
  }

  private async resolveSecurityId(userId: string): Promise<string> {
    const staff = await this.prisma.securityStaff.findUnique({ where: { userId } });
    if (!staff) throw new BadRequestException("No security profile is linked to this account");
    return staff.id;
  }

  listCheckpoints() {
    return this.prisma.securityCheckpoint.findMany({ where: { active: true }, orderBy: [{ area: "asc" }, { name: "asc" }] });
  }

  async createCheckpoint(dto: { code: string; name: string; area: string; description?: string }, actorId: string) {
    const checkpoint = await this.prisma.securityCheckpoint.create({ data: { code: dto.code.trim().toUpperCase(), name: dto.name.trim(), area: dto.area.trim(), description: dto.description?.trim() || null } });
    await this.audit.log({ actorId, action: "security.checkpoint.create", entityType: "SecurityCheckpoint", entityId: checkpoint.id, outcome: "SUCCESS" });
    return checkpoint;
  }

  async startPatrol(userId: string, notes?: string) {
    const securityId = await this.resolveSecurityId(userId);
    const active = await this.prisma.securityPatrol.findFirst({ where: { securityId, status: "IN_PROGRESS" } });
    if (active) return active;
    const patrol = await this.prisma.securityPatrol.create({ data: { securityId, notes: notes?.trim() || null } });
    await this.audit.log({ actorId: userId, action: "security.patrol.start", entityType: "SecurityPatrol", entityId: patrol.id, outcome: "SUCCESS" });
    return patrol;
  }

  async myPatrols(userId: string) {
    const securityId = await this.resolveSecurityId(userId);
    return this.prisma.securityPatrol.findMany({ where: { securityId }, include: { visits: { include: { checkpoint: true }, orderBy: { visitedAt: "asc" } } }, orderBy: { startedAt: "desc" }, take: 100 });
  }

  allPatrols() {
    return this.prisma.securityPatrol.findMany({ include: { security: { select: { fullName: true } }, visits: { include: { checkpoint: true }, orderBy: { visitedAt: "asc" } } }, orderBy: { startedAt: "desc" }, take: 300 });
  }

  async visitCheckpoint(userId: string, patrolId: string, checkpointId: string, dto: { lat?: number; lng?: number; notes?: string; photoUrl?: string }) {
    const securityId = await this.resolveSecurityId(userId);
    const patrol = await this.prisma.securityPatrol.findUnique({ where: { id: patrolId } });
    if (!patrol || patrol.securityId !== securityId) throw new NotFoundException("Patrol not found");
    if (patrol.status !== "IN_PROGRESS") throw new ConflictException("Patrol is already closed");
    const checkpoint = await this.prisma.securityCheckpoint.findFirst({ where: { id: checkpointId, active: true } });
    if (!checkpoint) throw new NotFoundException("Active checkpoint not found");
    const visit = await this.prisma.securityCheckpointVisit.create({ data: { patrolId, checkpointId, lat: dto.lat, lng: dto.lng, notes: dto.notes?.trim() || null, photoUrl: dto.photoUrl } });
    await this.audit.log({ actorId: userId, action: "security.patrol.checkpoint", entityType: "SecurityCheckpointVisit", entityId: visit.id, outcome: "SUCCESS", safeMetadata: { patrolId, checkpointId } });
    return visit;
  }

  async endPatrol(userId: string, patrolId: string, notes?: string) {
    const securityId = await this.resolveSecurityId(userId);
    const patrol = await this.prisma.securityPatrol.findUnique({ where: { id: patrolId } });
    if (!patrol || patrol.securityId !== securityId) throw new NotFoundException("Patrol not found");
    if (patrol.status !== "IN_PROGRESS") return patrol;
    const updated = await this.prisma.securityPatrol.update({ where: { id: patrolId }, data: { status: "COMPLETED", endedAt: new Date(), notes: notes?.trim() || patrol.notes } });
    await this.audit.log({ actorId: userId, action: "security.patrol.end", entityType: "SecurityPatrol", entityId: patrolId, outcome: "SUCCESS" });
    return updated;
  }

  async getMyShifts(userId: string) {
    const securityId = await this.resolveSecurityId(userId);
    return this.prisma.securityShift.findMany({ where: { securityId }, orderBy: { startedAt: "desc" }, take: 100 });
  }

  allShifts() {
    return this.prisma.securityShift.findMany({ include: { security: { select: { fullName: true } } }, orderBy: { startedAt: "desc" }, take: 300 });
  }

  async startShift(userId: string) {
    const securityId = await this.resolveSecurityId(userId);
    const open = await this.prisma.securityShift.findFirst({ where: { securityId, endedAt: null }, orderBy: { startedAt: "desc" } });
    if (open) return open;
    const shift = await this.prisma.securityShift.create({ data: { securityId, startedAt: new Date() } });
    await this.audit.log({ actorId: userId, action: "security.shift.start", entityType: "SecurityShift", entityId: shift.id, outcome: "SUCCESS" });
    return shift;
  }

  async handoverShift(userId: string, shiftId: string, dto: { notes: string; toName: string; checklist?: Record<string, boolean> }) {
    const securityId = await this.resolveSecurityId(userId);
    const shift = await this.prisma.securityShift.findUnique({ where: { id: shiftId } });
    if (!shift || shift.securityId !== securityId) throw new NotFoundException("Shift not found");
    if (shift.endedAt) throw new ConflictException("Shift was already handed over");
    const updated = await this.prisma.securityShift.update({ where: { id: shiftId }, data: { endedAt: new Date(), handoverAt: new Date(), handoverToName: dto.toName.trim(), handoverNotes: dto.notes.trim(), handoverChecklist: dto.checklist as any } });
    await this.audit.log({ actorId: userId, action: "security.shift.handover", entityType: "SecurityShift", entityId: shiftId, outcome: "SUCCESS" });
    return updated;
  }

}
