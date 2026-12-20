import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma } from "@prisma/client";
import { StartTaskDto, EndTaskDto } from "./dto/task-lifecycle.dto";
import { GeoPointDto } from "./dto/geo-point.dto";
import { TaskLocationDto, TaskNoteDto, OfflineOperationDto } from "./dto/task-operations.dto";

/** Same pattern as MeOwnerService: every method resolves the caller's
 * Worker row from the session, and every task/attendance lookup re-checks
 * that the record actually belongs to that worker before touching it. */
@Injectable()
export class MeWorkerService {
  constructor(private readonly prisma: PrismaService) {}

  private async resolveWorkerId(userId: string): Promise<string> {
    const worker = await this.prisma.worker.findUnique({ where: { userId } });
    if (!worker) throw new ForbiddenException("No worker profile is linked to this account");
    return worker.id;
  }

  async getTasks(userId: string, status: "active" | "all" = "active") {
    const workerId = await this.resolveWorkerId(userId);
    return this.prisma.task.findMany({
      where: { workerId, ...(status === "active" ? { endedAt: null } : {}) },
      include: { serviceRequest: { include: { serviceType: true, owner: { select: { fullName: true } } } }, unit: true, locationPings: { orderBy: { recordedAt: "desc" }, take: 5 } },
      orderBy: { serviceRequest: { scheduledAt: "asc" } },
    });
  }

  private async findOwnTaskOrThrow(workerId: string, taskId: string) {
    const task = await this.prisma.task.findUnique({ where: { id: taskId } });
    // 404, not 403, whether the task doesn't exist or belongs to someone
    // else — don't let a worker learn which task ids exist for other crews.
    if (!task || task.workerId !== workerId) {
      throw new NotFoundException("Task not found");
    }
    return task;
  }

  private async validatePhotos(userId: string, paths: Array<string | undefined>, db: Prisma.TransactionClient = this.prisma) {
    for (const path of paths) {
      if (!path) continue;
      const id = /^\/media\/([A-Za-z0-9_-]+)$/.exec(path)?.[1];
      if (!id || !await db.mediaAsset.findFirst({where:{id,uploadedById:userId,mimeType:{in:["image/jpeg","image/png","image/webp"]}},select:{id:true}})) {
        throw new BadRequestException("Task evidence must be an image uploaded by this account");
      }
    }
  }

  async startTask(userId: string, taskId: string, dto: StartTaskDto) {
    const workerId = await this.resolveWorkerId(userId);
    const task = await this.findOwnTaskOrThrow(workerId, taskId);

    if (task.startedAt) {
      // Idempotent: a retried "start" (flaky network, double-tap) is a
      // no-op, not an error — it doesn't overwrite the original start time.
      return task;
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.task.update({
        where: { id: taskId },
        data: { startedAt: new Date(), startLat: dto.lat, startLng: dto.lng },
      });
      await tx.serviceRequest.update({
        where: { id: task.serviceRequestId },
        data: { status: "IN_PROGRESS" },
      });
      return updated;
    });
  }

  async endTask(userId: string, taskId: string, dto: EndTaskDto) {
    const workerId = await this.resolveWorkerId(userId);
    const task = await this.findOwnTaskOrThrow(workerId, taskId);

    if (!task.startedAt) {
      throw new BadRequestException("Start the task before ending it");
    }

    if (task.endedAt) {
      // Idempotent for the same reason as startTask.
      return task;
    }

    await this.validatePhotos(userId, [dto.beforePhotoUrl, dto.afterPhotoUrl]);
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.task.updateMany({
        where: { id: taskId, endedAt: null, startedAt: { not: null } },
        data: {
          endedAt: new Date(),
          checklist: dto.checklist,
          beforePhotoUrl: dto.beforePhotoUrl,
          afterPhotoUrl: dto.afterPhotoUrl,
          notes: dto.notes,
          approvalStatus: "PENDING",
          supervisorApprovedById: null,
          supervisorApprovedAt: null,
          supervisorNotes: null,
        },
      });
      if (changed.count === 1) {
        await tx.serviceRequest.update({ where: { id: task.serviceRequestId }, data: { status: "IN_PROGRESS" } });
        const admins = await tx.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" }, select: { id: true } });
        if (admins.length) await tx.managementNotice.createMany({ data: admins.map(a => ({ recipientId: a.id, title: "مهمة بانتظار الاعتماد", body: taskId })) });
      }
      return tx.task.findUniqueOrThrow({ where: { id: taskId } });
    });
  }

  async addTaskNote(userId: string, taskId: string, dto: TaskNoteDto) {
    const workerId = await this.resolveWorkerId(userId);
    const task = await this.findOwnTaskOrThrow(workerId, taskId);
    if (task.endedAt) throw new BadRequestException("Task is already submitted");
    const existing = task.notes?.trim();
    const note = dto.note.trim();
    if (!note) throw new BadRequestException("Note is required");
    return this.prisma.task.update({ where: { id: taskId }, data: { notes: existing ? `${existing}\n${note}` : note } });
  }

  async recordTaskLocation(userId: string, taskId: string, dto: TaskLocationDto) {
    const workerId = await this.resolveWorkerId(userId);
    const task = await this.findOwnTaskOrThrow(workerId, taskId);
    if (!task.startedAt || task.endedAt) throw new BadRequestException("Location can only be recorded for an active task");
    return this.prisma.taskLocationPing.create({ data: { taskId, lat: dto.lat, lng: dto.lng, accuracyM: dto.accuracyM } });
  }

  async getShifts(userId: string) {
    const workerId = await this.resolveWorkerId(userId);
    return this.prisma.workerShift.findMany({ where: { workerId }, orderBy: { startsAt: "desc" }, take: 100 });
  }

  async getPerformance(userId: string) {
    const workerId = await this.resolveWorkerId(userId);
    const [total, approved, pending, rejected, ratings, attendance] = await Promise.all([
      this.prisma.task.count({ where: { workerId } }),
      this.prisma.task.count({ where: { workerId, approvalStatus: "APPROVED" } }),
      this.prisma.task.count({ where: { workerId, approvalStatus: "PENDING" } }),
      this.prisma.task.count({ where: { workerId, approvalStatus: "REJECTED" } }),
      this.prisma.task.findMany({ where: { workerId, ownerRating: { not: null } }, select: { ownerRating: true } }),
      this.prisma.attendance.findMany({ where: { workerId }, select: { checkInAt: true, checkOutAt: true } }),
    ]);
    const averageRating = ratings.length ? ratings.reduce((sum, row) => sum + (row.ownerRating ?? 0), 0) / ratings.length : null;
    const minutes = attendance.reduce((sum, row) => sum + (row.checkOutAt ? Math.max(0, row.checkOutAt.getTime() - row.checkInAt.getTime()) : 0), 0) / 60000;
    return { totalTasks: total, approvedTasks: approved, pendingApproval: pending, rejectedTasks: rejected, averageRating, attendanceHours: Math.round(minutes / 60 * 10) / 10 };
  }

  async syncOffline(userId: string, operations: OfflineOperationDto[]) {
    const workerId = await this.resolveWorkerId(userId);
    if (operations.length > 100) throw new BadRequestException("Sync batch cannot exceed 100 operations");
    const results: Array<{ operationId: string; status: string; result?: unknown }> = [];
    for (const operation of operations) {
      try {
        const result = await this.prisma.$transaction(async tx => {
          const prior = await tx.offlineOperation.findUnique({ where: { userId_operationId: { userId, operationId: operation.operationId } } });
          if (prior?.status === "SYNCED") {
            return { status: "already_synced", result: prior.resultId ? await tx.task.findUnique({ where: { id: prior.resultId } }) : null };
          }
          const task = await tx.task.findUnique({ where: { id: operation.taskId } });
          if (!task || task.workerId !== workerId) throw new NotFoundException("Task not found");
          let updated: unknown = task;
          const now = new Date();
          switch (operation.action) {
            case "TASK_START":
              if (!task.startedAt) {
                updated = await tx.task.update({ where: { id: task.id }, data: { startedAt: now, startLat: operation.lat, startLng: operation.lng } });
                await tx.serviceRequest.update({ where: { id: task.serviceRequestId }, data: { status: "IN_PROGRESS" } });
              }
              break;
            case "TASK_END":
              if (!task.startedAt) throw new BadRequestException("Start the task before ending it");
              if (!task.endedAt) {
                await this.validatePhotos(userId, [operation.beforePhotoUrl, operation.afterPhotoUrl], tx);
                updated = await tx.task.update({ where: { id: task.id }, data: {
                  endedAt: now, checklist: operation.checklist as any, beforePhotoUrl: operation.beforePhotoUrl,
                  afterPhotoUrl: operation.afterPhotoUrl, notes: operation.note, approvalStatus: "PENDING",
                  supervisorApprovedById: null, supervisorApprovedAt: null, supervisorNotes: null,
                } });
                await tx.serviceRequest.update({ where: { id: task.serviceRequestId }, data: { status: "IN_PROGRESS" } });
                const admins = await tx.user.findMany({where:{role:"ADMIN",status:"ACTIVE"},select:{id:true}});
                if(admins.length) await tx.managementNotice.createMany({data:admins.map(a=>({recipientId:a.id,title:"مهمة بانتظار الاعتماد",body:task.id}))});
              }
              break;
            case "TASK_NOTE": {
              if (task.endedAt) throw new BadRequestException("Task is already submitted");
              const note = operation.note?.trim();
              if (!note) throw new BadRequestException("Note is required");
              updated = await tx.task.update({ where: { id: task.id }, data: { notes: task.notes?.trim() ? `${task.notes.trim()}\n${note}` : note } });
              break;
            }
            case "TASK_LOCATION":
              if (!task.startedAt || task.endedAt) throw new BadRequestException("Location can only be recorded for an active task");
              if (operation.lat == null || operation.lng == null) throw new BadRequestException("Offline location requires coordinates");
              updated = await tx.taskLocationPing.create({ data: { taskId: task.id, lat: operation.lat, lng: operation.lng, accuracyM: operation.accuracyM } });
              break;
            default: throw new BadRequestException("Unsupported offline operation");
          }
          if (prior) {
            await tx.offlineOperation.update({ where: { id: prior.id }, data: { status: "SYNCED", payload: operation as any, resultId: task.id, syncedAt: now } });
          } else {
            await tx.offlineOperation.create({ data: { userId, operationId: operation.operationId, action: operation.action, payload: operation as any, resultId: task.id, status: "SYNCED", syncedAt: now } });
          }
          return { status: "synced", result: updated };
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
        results.push({ operationId: operation.operationId, ...result });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          const prior = await this.prisma.offlineOperation.findUnique({ where: { userId_operationId: { userId, operationId: operation.operationId } } });
          if (prior?.status === "SYNCED") {
            results.push({ operationId: operation.operationId, status: "already_synced", result: prior.resultId ? await this.prisma.task.findUnique({ where: { id: prior.resultId } }) : null });
            continue;
          }
        }
        throw error;
      }
    }
    return { synced: results.filter(x => x.status === "synced").length, results };
  }

  // ---- Attendance ----

  async checkIn(userId: string, dto: GeoPointDto) {
    const workerId = await this.resolveWorkerId(userId);

    const open = await this.prisma.attendance.findFirst({ where: { workerId, checkOutAt: null } });
    if (open) {
      // Idempotent: clicking "check in" again while already checked in just
      // returns the existing open session instead of creating a second one.
      return open;
    }

    return this.prisma.attendance.create({
      data: { workerId, checkInLat: dto.lat, checkInLng: dto.lng },
    });
  }

  async checkOut(userId: string, dto: GeoPointDto) {
    const workerId = await this.resolveWorkerId(userId);

    const open = await this.prisma.attendance.findFirst({
      where: { workerId, checkOutAt: null },
      orderBy: { checkInAt: "desc" },
    });

    if (!open) {
      throw new BadRequestException("Not currently checked in");
    }

    return this.prisma.attendance.update({
      where: { id: open.id },
      data: { checkOutAt: new Date(), checkOutLat: dto.lat, checkOutLng: dto.lng },
    });
  }

  async getAttendance(userId: string) {
    const workerId = await this.resolveWorkerId(userId);
    return this.prisma.attendance.findMany({ where: { workerId }, orderBy: { checkInAt: "desc" } });
  }
}
