import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../common/audit/audit.service";
import { CreateServiceRequestDto } from "./dto/create-service-request.dto";
import { AssignServiceRequestDto } from "./dto/assign-service-request.dto";
import { RequestStatusDto } from "./dto/update-status.dto";

const STATUSES = Object.values(RequestStatusDto);

@Injectable()
export class ServicesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async board() {
    const requests = await this.prisma.serviceRequest.findMany({
      include: {
        owner: { select: { id: true, fullName: true, units: { select: { id: true, number: true, building: true, block: true } } } },
        serviceType: true,
        task: { include: { worker: { select: { fullName: true } }, unit: true } },
      },
      orderBy: { scheduledAt: "asc" },
    });
    const board: Record<string, unknown[]> = Object.fromEntries(STATUSES.map((s) => [s, []]));
    for (const r of requests) {
      board[r.status].push({
        id: r.id,
        title: r.serviceType.name,
        ownerName: r.owner.fullName,
        units: r.owner.units,
        unit: r.task?.unit ? `${r.task.unit.building ?? ""} ${r.task.unit.number}`.trim() : null,
        workerName: r.task?.worker?.fullName ?? null,
        scheduledAt: r.scheduledAt,
        task: r.task ? {
          id: r.task.id, startedAt: r.task.startedAt, endedAt: r.task.endedAt,
          approvalStatus: r.task.approvalStatus, notes: r.task.notes,
          supervisorNotes: r.task.supervisorNotes, ownerRating: r.task.ownerRating,
          beforePhotoUrl: r.task.beforePhotoUrl, afterPhotoUrl: r.task.afterPhotoUrl,
        } : null,
      });
    }
    return board;
  }

  serviceTypes() { return this.prisma.serviceType.findMany({where:{active:true}}); }
  workers() { return this.prisma.worker.findMany({ where: { status: "ACTIVE", user: { status: "ACTIVE" } }, select: { id: true, fullName: true, specialty: true } }); }

  private async dispatch(tx: Prisma.TransactionClient, requestId: string, dto: AssignServiceRequestDto) {
    const request = await tx.serviceRequest.findUnique({ where: { id: requestId }, include: { owner: { select: { userId: true } }, serviceType: true, task: true } });
    if (!request) throw new NotFoundException("Service request not found");
    if (request.task && request.task.workerId === dto.workerId && request.task.unitId === dto.unitId && request.status === "ASSIGNED") return request.task;
    if (request.status !== "PENDING" || request.task) throw new ConflictException("Only unassigned pending requests can be assigned");
    const [unit, worker] = await Promise.all([
      tx.unit.findFirst({ where: { id: dto.unitId, ownerId: request.ownerId } }),
      tx.worker.findFirst({ where: { id: dto.workerId, status: "ACTIVE", user: { status: "ACTIVE" } }, select: { id: true, userId: true } }),
    ]);
    if (!unit) throw new BadRequestException("The selected unit does not belong to this owner");
    if (!worker) throw new BadRequestException("Select an active worker");
    const changed = await tx.serviceRequest.updateMany({ where: { id: requestId, status: "PENDING" }, data: { status: "ASSIGNED" } });
    if (changed.count !== 1) throw new ConflictException("Request was already processed");
    const task = await tx.task.create({ data: { serviceRequestId: requestId, unitId: unit.id, workerId: worker.id } });
    await tx.managementNotice.createMany({ data: [
      { recipientId: worker.userId, title: "مهمة جديدة", body: request.serviceType.name },
      { recipientId: request.owner.userId, title: "تم إسناد طلب الخدمة", body: request.serviceType.name },
    ] });
    return task;
  }

  async assign(id: string, dto: AssignServiceRequestDto, actorId: string) {
    const task = await this.prisma.$transaction(tx => this.dispatch(tx, id, dto));
    await this.audit.log({ actorId, action: "services.assign", entityType: "Task", entityId: task.id, outcome: "SUCCESS" });
    return task;
  }

  async create(dto: CreateServiceRequestDto, actorId: string) {
    if (!!dto.workerId !== !!dto.unitId) throw new BadRequestException("A worker and unit must be selected together");
    const result = await this.prisma.$transaction(async tx => {
      const [owner, type] = await Promise.all([
        tx.owner.findUnique({ where: { id: dto.ownerId }, select: { id: true } }),
        tx.serviceType.findFirst({ where: { id: dto.serviceTypeId, active:true }, select: { id: true } }),
      ]);
      if (!owner || !type) throw new BadRequestException("Select a valid owner and service type");
      const request = await tx.serviceRequest.create({ data: { ownerId: dto.ownerId, serviceTypeId: dto.serviceTypeId, scheduledAt: new Date(dto.scheduledAt), status: "PENDING" } });
      if (dto.workerId && dto.unitId) await this.dispatch(tx, request.id, { workerId: dto.workerId, unitId: dto.unitId });
      return tx.serviceRequest.findUniqueOrThrow({ where: { id: request.id } });
    });
    await this.audit.log({ actorId, action: "services.create", entityType: "ServiceRequest", entityId: result.id, outcome: "SUCCESS" });
    return result;
  }

  async updateStatus(id: string, status: RequestStatusDto, actorId: string) {
    const request = await this.prisma.serviceRequest.findUnique({ where: { id }, include: { task: true } });
    if (!request) throw new NotFoundException("Service request not found");
    if (request.status === status) return request;
    // Assignment, start, completion and review must use their own domain endpoints.
    if (status !== "CANCELLED" || request.status !== "PENDING" || request.task) throw new ConflictException("Use assignment, worker execution and supervisor review to change task state");
    const result = await this.prisma.serviceRequest.updateMany({ where: { id, status: "PENDING" }, data: { status } });
    if (result.count !== 1) throw new ConflictException("Request was already processed");
    await this.audit.log({ actorId, action: "services.cancel", entityType: "ServiceRequest", entityId: id, outcome: "SUCCESS" });
    return this.prisma.serviceRequest.findUniqueOrThrow({ where: { id } });
  }
}
