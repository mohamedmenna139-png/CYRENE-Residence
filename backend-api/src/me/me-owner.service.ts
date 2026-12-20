import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../common/audit/audit.service";
import { CreateMyServiceRequestDto } from "./dto/create-my-service-request.dto";
import { CreateMyComplaintDto } from "./dto/create-my-complaint.dto";
import { CreateMyAppointmentDto } from "./dto/create-my-appointment.dto";
import { CreateMyQrInviteDto } from "./dto/create-my-qr-invite.dto";
import { CreateMyVehicleDto } from "./dto/create-my-vehicle.dto";
import { InviteHouseholdMemberDto, UpdateHouseholdPermissionsDto } from "./dto/household.dto";

/**
 * Every method here resolves the caller's Owner row from the SESSION
 * (request.user.sub -> Owner.userId), never from a client-supplied ownerId.
 * That's the one fix that actually matters from the V3.0 audit's "no
 * ownership checks" finding — RolesGuard only proves "this is an OWNER
 * token"; it says nothing about WHICH owner, which is why every read/write
 * below re-derives and re-filters by ownerId itself rather than trusting
 * anything the client sent.
 */
@Injectable()
export class MeOwnerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  private async resolveOwnerId(userId: string): Promise<string> {
    const owner = await this.prisma.owner.findUnique({ where: { userId } });
    if (!owner) throw new ForbiddenException("No owner profile is linked to this account");
    return owner.id;
  }

  // ---- Profile ----

  // Mirrors OwnersService.findOne's include shape, but resolved from the
  // session rather than a path param — the admin-only `GET /owners/:id`
  // can't serve the owner app itself (RolesGuard would 403 an OWNER token
  // against an ADMIN-only controller), and comparing a path id against the
  // session id would just be a worse-written version of this method.
  async getProfile(userId: string) {
    const ownerId = await this.resolveOwnerId(userId);
    return this.prisma.owner.findUniqueOrThrow({
      where: { id: ownerId },
      include: {
        units: { include: { ownership: { orderBy: { validFrom: "desc" } } } },
        payments: { orderBy: { dueDate: "desc" }, take: 50 },
        vehicles: true,
        household: { include: { permissions: true } },
      },
    });
  }

  // ---- Units ----

  async getUnits(userId: string) {
    const ownerId = await this.resolveOwnerId(userId);
    return this.prisma.unit.findMany({
      where: { ownerId },
      include: { ownership: { orderBy: { validFrom: "desc" } } },
    });
  }

  // ---- Service requests ----

  async getServiceRequests(userId: string) {
    const ownerId = await this.resolveOwnerId(userId);
    return this.prisma.serviceRequest.findMany({
      where: { ownerId },
      include: { serviceType: true, task: { include: { worker: { select: { fullName: true, specialty: true } } } } },
      orderBy: { scheduledAt: "desc" },
    });
  }

  async createServiceRequest(userId: string, dto: CreateMyServiceRequestDto, idempotencyKey?: string) {
    const ownerId = await this.resolveOwnerId(userId);
    const scope = `me.service-requests.create:${userId}`;

    if (idempotencyKey) {
      const existing = await this.prisma.idempotencyKey.findUnique({
        where: { scope_key: { scope, key: idempotencyKey } },
      });
      if (existing) {
        const request = await this.prisma.serviceRequest.findUnique({ where: { id: existing.resultId } });
        if (request && request.ownerId === ownerId) return request;
        // The key row survived but its target didn't (shouldn't happen since
        // nothing deletes ServiceRequest rows) — fail loud rather than
        // silently creating a second one under the same key.
        throw new ConflictException("A request was already recorded for this key but could not be found");
      }
    }

    const serviceType = await this.prisma.serviceType.findFirst({ where: { id: dto.serviceTypeId, active:true } });
    if (!serviceType) throw new BadRequestException("Unknown service type");

    return this.prisma.$transaction(async (tx) => {
      const request = await tx.serviceRequest.create({
        data: { ownerId, serviceTypeId: dto.serviceTypeId, scheduledAt: new Date(dto.scheduledAt), status: "PENDING" },
      });

      if (idempotencyKey) {
        await tx.idempotencyKey.create({ data: { scope, key: idempotencyKey, resultId: request.id } });
      }

      const admins = await tx.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" }, select: { id: true } });
      if (admins.length) await tx.managementNotice.createMany({ data: admins.map(a => ({ recipientId: a.id, title: "طلب خدمة جديد", body: serviceType.name })) });
      return request;
    });
  }

  // ---- Task confirmation (owner side of the execution lifecycle) ----

  async confirmTask(userId: string, taskId: string, rating: number) {
    const ownerId = await this.resolveOwnerId(userId);
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: { serviceRequest: true },
    });

    if (!task || task.serviceRequest.ownerId !== ownerId) {
      // Same response for "doesn't exist" and "exists but isn't yours" — a
      // 404 here instead of a 403 would let an owner enumerate other
      // people's task ids by watching which ones return 403 vs 404.
      throw new NotFoundException("Task not found");
    }

    if (!task.endedAt || task.approvalStatus !== "APPROVED" || task.serviceRequest.status !== "COMPLETED") {
      throw new BadRequestException("Wait for supervisor approval before rating this task");
    }

    if (task.ownerConfirmed) {
      // Idempotent: confirming twice isn't an error, it just doesn't change
      // the rating a second time (first confirmation wins).
      return task;
    }

    await this.prisma.task.updateMany({
      where: { id: taskId, ownerConfirmed: false, approvalStatus: "APPROVED" },
      data: { ownerConfirmed: true, ownerRating: rating, confirmedTime: new Date() },
    });
    return this.prisma.task.findUniqueOrThrow({ where: { id: taskId } });
  }

  // ---- Complaints ----

  async getComplaints(userId: string) {
    const ownerId = await this.resolveOwnerId(userId);
    return this.prisma.complaint.findMany({ where: { ownerId }, orderBy: { createdAt: "desc" } });
  }

  async createComplaint(userId: string, dto: CreateMyComplaintDto) {
    const ownerId = await this.resolveOwnerId(userId);
    const complaint = await this.prisma.complaint.create({
      data: { ownerId, subject: dto.subject, description: dto.description },
    });
    await this.audit.log({
      actorId: userId,
      action: "complaints.create",
      entityType: "Complaint",
      entityId: complaint.id,
      outcome: "SUCCESS",
    });
    return complaint;
  }

  // ---- Appointments ----

  async getAppointments(userId: string) {
    const ownerId = await this.resolveOwnerId(userId);
    return this.prisma.appointment.findMany({ where: { ownerId }, orderBy: { requestedAt: "desc" } });
  }

  async createAppointment(userId: string, dto: CreateMyAppointmentDto) {
    const ownerId = await this.resolveOwnerId(userId);
    return this.prisma.appointment.create({
      data: { ownerId, requestedAt: new Date(dto.requestedAt), notes: dto.notes },
    });
  }

  // ---- QR invites ----

  async getQrInvites(userId: string) {
    const ownerId = await this.resolveOwnerId(userId);
    return this.prisma.qrInvite.findMany({ where: { ownerId }, orderBy: { validFrom: "desc" } });
  }

  async createQrInvite(userId: string, dto: CreateMyQrInviteDto) {
    const ownerId = await this.resolveOwnerId(userId);
    const validFrom = new Date(dto.validFrom);
    const validTo = new Date(dto.validTo);

    if (validTo <= validFrom) {
      throw new BadRequestException("validTo must be after validFrom");
    }

    return this.prisma.qrInvite.create({
      data: { ownerId, guestName: dto.guestName, maxGuests: dto.maxGuests ?? 1, validFrom, validTo },
    });
  }

  // ---- Vehicles ----

  async getVehicles(userId: string) {
    const ownerId = await this.resolveOwnerId(userId);
    return this.prisma.vehicle.findMany({ where: { ownerId }, orderBy: { createdAt: "desc" } });
  }

  async createVehicle(userId: string, dto: CreateMyVehicleDto) {
    const ownerId = await this.resolveOwnerId(userId);
    return this.prisma.vehicle.create({
      data: { ownerId, plateNumber: dto.plateNumber, color: dto.color, model: dto.model },
    });
  }

  async deleteVehicle(userId: string, vehicleId: string) {
    const ownerId = await this.resolveOwnerId(userId);
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id: vehicleId } });

    if (!vehicle || vehicle.ownerId !== ownerId) {
      throw new NotFoundException("Vehicle not found");
    }

    await this.prisma.vehicle.delete({ where: { id: vehicleId } });
    return { success: true };
  }

  // ---- Parcels (read-only here: receiving/collecting is security's job) ----

  async getParcels(userId: string) {
    const ownerId = await this.resolveOwnerId(userId);
    return this.prisma.parcel.findMany({
      where: { ownerId },
      orderBy: { receivedAt: "desc" },
      take: 100,
    });
  }

  // ---- Household (FAMILY role) ----

  async getHousehold(userId: string) {
    const ownerId = await this.resolveOwnerId(userId);
    return this.prisma.householdMember.findMany({
      where: { ownerId },
      include: { permissions: true, user: { select: { email: true, status: true } } },
    });
  }

  async inviteHouseholdMember(userId: string, dto: InviteHouseholdMemberDto) {
    const ownerId = await this.resolveOwnerId(userId);

    const existingUser = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existingUser) {
      throw new ConflictException("An account with this email already exists");
    }

    const tempPassword = randomBytes(9).toString("base64url");
    const hashed = await bcrypt.hash(tempPassword, 10);

    const member = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: dto.email, phone: dto.phone, password: hashed, role: "FAMILY", mustChangePassword: true },
      });

      return tx.householdMember.create({
        data: {
          ownerId,
          userId: user.id,
          fullName: dto.fullName,
          relationship: dto.relationship,
          permissions: { create: dto.permissions.map((permission) => ({ permission })) },
        },
        include: { permissions: true },
      });
    });

    await this.audit.log({
      actorId: userId,
      action: "household.invite",
      entityType: "HouseholdMember",
      entityId: member.id,
      outcome: "SUCCESS",
    });

    return { ...member, tempPassword };
  }

  async updateHouseholdPermissions(userId: string, memberId: string, dto: UpdateHouseholdPermissionsDto) {
    const ownerId = await this.resolveOwnerId(userId);
    const member = await this.prisma.householdMember.findUnique({ where: { id: memberId } });

    if (!member || member.ownerId !== ownerId) {
      throw new NotFoundException("Household member not found");
    }

    await this.prisma.$transaction([
      this.prisma.householdPermission.deleteMany({ where: { householdMemberId: memberId } }),
      this.prisma.householdPermission.createMany({
        data: dto.permissions.map((permission) => ({ householdMemberId: memberId, permission })),
      }),
    ]);

    await this.audit.log({
      actorId: userId,
      action: "household.update_permissions",
      entityType: "HouseholdMember",
      entityId: memberId,
      outcome: "SUCCESS",
      safeMetadata: { permissions: dto.permissions },
    });

    return this.prisma.householdMember.findUnique({ where: { id: memberId }, include: { permissions: true } });
  }

  async removeHouseholdMember(userId: string, memberId: string) {
    const ownerId = await this.resolveOwnerId(userId);
    const member = await this.prisma.householdMember.findUnique({ where: { id: memberId } });

    if (!member || member.ownerId !== ownerId) {
      throw new NotFoundException("Household member not found");
    }

    // Suspends the linked account rather than deleting rows — keeps the
    // history (who was ever a household member) and revokes every active
    // session immediately, same mechanism as AuthService.updateUserStatus.
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: member.userId }, data: { status: "SUSPENDED" } }),
      this.prisma.session.updateMany({ where: { userId: member.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);

    await this.audit.log({
      actorId: userId,
      action: "household.remove",
      entityType: "HouseholdMember",
      entityId: memberId,
      outcome: "SUCCESS",
    });

    return { success: true };
  }
}
