import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../common/audit/audit.service";
import { PushService } from "../common/push/push.service";
import { CreateWorkerDto } from "./dto/create-worker.dto";
import { UpdateWorkerDto } from "./dto/update-worker.dto";

@Injectable()
export class WorkforceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly push: PushService
  ) {}

  async list() {
    const workers = await this.prisma.worker.findMany({
      include: { attendance: { where: { checkOutAt: null }, take: 1 } },
      orderBy: { fullName: "asc" },
    });

    return workers.map((w) => ({
      id: w.id,
      fullName: w.fullName,
      phone: w.phone,
      specialty: w.specialty,
      skills: w.skills,
      status: w.status,
      currentlyCheckedIn: w.attendance.length > 0,
    }));
  }

  async create(dto: CreateWorkerDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) throw new ConflictException("An account with this email already exists");

    const tempPassword = randomBytes(9).toString("base64url");
    const hashed = await bcrypt.hash(tempPassword, 10);

    const worker = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: dto.email, phone: dto.phone, password: hashed, role: "WORKER", mustChangePassword: true },
      });

      return tx.worker.create({
        data: {
          userId: user.id,
          fullName: dto.fullName,
          phone: dto.phone,
          specialty: dto.specialty,
          skills: dto.skills ?? [],
        },
      });
    });

    await this.audit.log({ action: "workforce.create_worker", entityType: "Worker", entityId: worker.id, outcome: "SUCCESS" });

    return { ...worker, tempPassword };
  }

  async update(id: string, dto: UpdateWorkerDto, actorId: string) {
    const worker = await this.prisma.worker.findUnique({ where: { id } });
    if (!worker) throw new NotFoundException("Worker not found");

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.worker.update({
        where: { id },
        data: {
          phone: dto.phone,
          specialty: dto.specialty,
          skills: dto.skills,
          status: dto.status,
        },
      });

      // Employment status and login access are related but not identical —
      // SUSPENDED means both "don't assign this person work" and "this
      // person can't sign in"; ACTIVE/ON_LEAVE only means the former, so
      // login access is restored (not newly granted) whenever a worker
      // leaves SUSPENDED.
      if (dto.status === "SUSPENDED") {
        await tx.user.update({ where: { id: worker.userId }, data: { status: "SUSPENDED" } });
        await tx.session.updateMany({ where: { userId: worker.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      } else if (dto.status) {
        await tx.user.update({ where: { id: worker.userId }, data: { status: "ACTIVE" } });
      }

      return result;
    });

    await this.audit.log({
      actorId,
      action: "workforce.update_worker",
      entityType: "Worker",
      entityId: id,
      outcome: "SUCCESS",
      safeMetadata: { status: dto.status },
    });

    return updated;
  }

  async pendingApproval() {
    return this.prisma.task.findMany({
      where: { approvalStatus: "PENDING" },
      include: { worker: { select: { id: true, fullName: true, specialty: true } }, unit: true, serviceRequest: { include: { serviceType: true, owner: { select: { fullName: true } } } } },
      orderBy: { endedAt: "asc" },
      take: 200,
    });
  }

  async reviewTask(id: string, actorId: string, decision: "APPROVED" | "REJECTED", notes?: string) {
    if (decision === "REJECTED" && !notes?.trim()) throw new ConflictException("Provide a reason for rejection");
    const updated = await this.prisma.$transaction(async tx => {
      const task = await tx.task.findUnique({ where: { id }, include: { worker: { select: { userId: true } }, serviceRequest: { include: { owner: { select: { userId: true } }, serviceType: true } } } });
      if (!task) throw new NotFoundException("Task not found");
      if (task.approvalStatus !== "PENDING" || !task.endedAt) throw new ConflictException("Task is not awaiting supervisor approval");
      const result = await tx.task.updateMany({ where: { id, approvalStatus: "PENDING", endedAt: { not: null } }, data: {
        approvalStatus: decision,
        supervisorApprovedById: actorId,
        supervisorApprovedAt: new Date(),
        supervisorNotes: notes?.trim() || null,
        ...(decision === "REJECTED" ? { endedAt: null } : {}),
      } });
      if (result.count !== 1) throw new ConflictException("Task was already reviewed");
      await tx.serviceRequest.update({ where: { id: task.serviceRequestId }, data: { status: decision === "APPROVED" ? "COMPLETED" : "IN_PROGRESS" } });
      await tx.managementNotice.createMany({ data: [
        { recipientId: task.worker.userId, title: decision === "APPROVED" ? "تم اعتماد المهمة" : "المهمة تحتاج إلى تعديل", body: notes?.trim() || task.serviceRequest.serviceType.name },
        { recipientId: task.serviceRequest.owner.userId, title: decision === "APPROVED" ? "تم إنجاز طلب الخدمة" : "طلب الخدمة قيد التنفيذ", body: task.serviceRequest.serviceType.name },
      ] });
      return tx.task.findUniqueOrThrow({ where: { id } });
    });
    await this.audit.log({ actorId, action: `workforce.task.${decision.toLowerCase()}`, entityType: "Task", entityId: id, outcome: "SUCCESS" });
    const worker = await this.prisma.task.findUnique({ where: { id }, select: { worker: { select: { userId: true } } } });
    if (worker) await this.push.sendToUser(worker.worker.userId, decision === "APPROVED" ? "تم اعتماد المهمة" : "المهمة تحتاج إلى تعديل", notes?.trim() || (decision === "APPROVED" ? "تم اعتماد إنجاز المهمة." : "راجع ملاحظات المشرف وأعد الإرسال."), { type: "task_review", taskId: id, decision });
    return updated;
  }

  listShifts() {
    return this.prisma.workerShift.findMany({ include: { worker: { select: { id: true, fullName: true, specialty: true } } }, orderBy: { startsAt: "desc" }, take: 300 });
  }

  async createShift(dto: { workerId: string; startsAt: string; endsAt: string; notes?: string }, actorId: string) {
    const startsAt = new Date(dto.startsAt), endsAt = new Date(dto.endsAt);
    if (!Number.isFinite(+startsAt) || !Number.isFinite(+endsAt) || endsAt <= startsAt) throw new ConflictException("Shift end must be after shift start");
    const worker = await this.prisma.worker.findUnique({ where: { id: dto.workerId } });
    if (!worker || worker.status !== "ACTIVE") throw new NotFoundException("Active worker not found");
    const shift = await this.prisma.workerShift.create({ data: { workerId: dto.workerId, startsAt, endsAt, notes: dto.notes?.trim() || null } });
    await this.audit.log({ actorId, action: "workforce.shift.create", entityType: "WorkerShift", entityId: shift.id, outcome: "SUCCESS" });
    return shift;
  }

  async getAttendance(workerId?: string) {
    return this.prisma.attendance.findMany({
      where: workerId ? { workerId } : {},
      include: { worker: { select: { fullName: true } } },
      orderBy: { checkInAt: "desc" },
      take: 200,
    });
  }
}
