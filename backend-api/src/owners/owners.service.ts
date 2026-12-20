import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../common/audit/audit.service";
import { CreateOwnerDto } from "./dto/create-owner.dto";
import { TransferUnitDto } from "./dto/transfer-unit.dto";

@Injectable()
export class OwnersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  async list() {
    const owners = await this.prisma.owner.findMany({
      include: {
        units: true,
        payments: { orderBy: { dueDate: "desc" }, take: 1 },
      },
      orderBy: { fullName: "asc" },
    });

    return owners.map((owner) => ({
      id: owner.id,
      fullName: owner.fullName,
      units: owner.units,
      paymentStatus: owner.payments[0]?.status ?? "PENDING",
    }));
  }

  async findOne(id: string) {
    const owner = await this.prisma.owner.findUnique({
      where: { id },
      include: {
        units: { include: { ownership: { orderBy: { validFrom: "desc" } } } },
        payments: { orderBy: { dueDate: "desc" } },
        vehicles: true,
        household: { include: { permissions: true } },
      },
    });

    if (!owner) throw new NotFoundException("Owner not found");
    return owner;
  }

  async create(dto: CreateOwnerDto) {
    const tempPassword = randomBytes(9).toString("base64url");
    const hashed = await bcrypt.hash(tempPassword, 10);
    const hasUnit = dto.unitType !== undefined && dto.unitNumber !== undefined;

    const owner = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: dto.email,
          phone: dto.phone,
          password: hashed,
          role: "OWNER",
          // The admin is handed a one-time temp password below (never
          // logged, never stored in plaintext past this call) — forcing a
          // change on first login means that password can't linger as the
          // account's real credential indefinitely.
          mustChangePassword: true,
        },
      });

      const created = await tx.owner.create({
        data: {
          userId: user.id,
          fullName: dto.fullName,
          ...(hasUnit
            ? {
                units: {
                  create: {
                    type: dto.unitType!,
                    number: dto.unitNumber!,
                    block: dto.block,
                    building: dto.building,
                  },
                },
              }
            : {}),
        },
        include: { units: true },
      });

      // The initial unit's ownership stint starts now — this is the
      // Ownership-history equivalent of the Unit row itself, created in the
      // same transaction so the two can never drift apart.
      if (hasUnit) {
        await tx.ownership.create({
          data: { unitId: created.units[0].id, ownerId: created.id, validFrom: new Date() },
        });
      }

      return created;
    });

    await this.audit.log({
      action: "owners.create",
      entityType: "Owner",
      entityId: owner.id,
      outcome: "SUCCESS",
      safeMetadata: { hasInitialUnit: hasUnit },
    });

    return { ...owner, tempPassword };
  }

  /**
   * Moves a unit to a different, already-existing owner — a resale or an
   * internal reassignment. Closes the unit's current ownership stint (if one
   * is open; a unit backfilled before Ownership existed might not have one
   * yet, which is handled rather than assumed) and opens a new one, then
   * updates Unit.ownerId to match, all as one transaction so the
   * denormalized pointer and the history can never disagree.
   */
  async transferUnit(unitId: string, dto: TransferUnitDto, actorId: string) {
    const unit = await this.prisma.unit.findUnique({ where: { id: unitId } });
    if (!unit) throw new NotFoundException("Unit not found");

    const newOwner = await this.prisma.owner.findUnique({ where: { id: dto.newOwnerId } });
    if (!newOwner) throw new NotFoundException("Target owner not found");

    if (unit.ownerId === dto.newOwnerId) {
      throw new BadRequestException("This unit is already owned by that owner");
    }

    const activeWork = await this.prisma.task.count({ where: { unitId, serviceRequest: { status: { in: ["ASSIGNED", "IN_PROGRESS"] } } } });
    if (activeWork) throw new ConflictException("Finish or cancel the active tasks in this unit before transferring ownership");

    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const openStint = await tx.ownership.findFirst({
        where: { unitId, validTo: null },
        orderBy: { validFrom: "desc" },
      });

      if (openStint) {
        await tx.ownership.update({ where: { id: openStint.id }, data: { validTo: now } });
      }

      await tx.ownership.create({
        data: {
          unitId,
          ownerId: dto.newOwnerId,
          validFrom: now,
          purchasedAt: dto.purchasedAt ? new Date(dto.purchasedAt) : undefined,
          deliveredAt: dto.deliveredAt ? new Date(dto.deliveredAt) : undefined,
        },
      });

      await tx.unit.update({ where: { id: unitId }, data: { ownerId: dto.newOwnerId } });
    });

    await this.audit.log({
      actorId,
      action: "owners.transfer_unit",
      entityType: "Unit",
      entityId: unitId,
      outcome: "SUCCESS",
      safeMetadata: { fromOwnerId: unit.ownerId, toOwnerId: dto.newOwnerId },
    });

    return this.prisma.unit.findUnique({
      where: { id: unitId },
      include: { ownership: { orderBy: { validFrom: "desc" } } },
    });
  }
}
