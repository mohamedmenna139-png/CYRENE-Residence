import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, Role } from "@prisma/client";
import { randomUUID } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../common/audit/audit.service";
import { PushService } from "../common/push/push.service";
import { TaskIssueDto } from "./mobile-connect.dto";

type Json = Record<string, any>;
type Tx = Prisma.TransactionClient;

/** AdminRecord kind used for worker task events. Distinct from the admin "tasks" resource so admin edits never collide. */
export const TASK_EVENTS_KIND = "task-events";

export type RequestStage = "PENDING" | "ASSIGNED" | "ACCEPTED" | "IN_PROGRESS" | "AWAITING_REVIEW" | "COMPLETED" | "CANCELLED";
export type TimelineEntry = { key: string; at: string | null; note?: string | null; actor?: string | null };

type TaskLike = {
  id: string;
  startedAt: Date | null;
  endedAt: Date | null;
  approvalStatus: string;
  supervisorApprovedAt: Date | null;
  supervisorNotes: string | null;
};
type TaskEvents = { acceptedAt?: string; acceptNote?: string; issues?: Array<{ id: string; type: string; note: string; photoUrl?: string | null; at: string; resolvedAt?: string | null }> };

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);
const media = (v: unknown) => (typeof v === "string" && /^\/media\/[A-Za-z0-9_-]+$/.test(v) ? v : null);

/** Shows only the last four characters of an identity document number. */
export function maskIdentity(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const v = value.replace(/\s+/g, "");
  if (v.length <= 4) return "•".repeat(v.length);
  return "•".repeat(Math.min(v.length - 4, 10)) + v.slice(-4);
}

/**
 * Pure stage computation for a service request, shared by owner and worker views.
 * PENDING → ASSIGNED → ACCEPTED → IN_PROGRESS → AWAITING_REVIEW → COMPLETED, plus CANCELLED.
 */
export function requestStage(status: string, task: TaskLike | null | undefined, events: TaskEvents | undefined): RequestStage {
  if (status === "CANCELLED") return "CANCELLED";
  if (status === "COMPLETED") return "COMPLETED";
  if (!task) return "PENDING";
  if (task.endedAt && task.approvalStatus === "PENDING") return "AWAITING_REVIEW";
  // The stored request status is authoritative for administration, so the stage never falls behind it.
  if (task.startedAt || status === "IN_PROGRESS") return "IN_PROGRESS";
  if (events?.acceptedAt) return "ACCEPTED";
  return "ASSIGNED";
}

/** Builds a chronological, evidence-backed timeline. Entries without a recorded timestamp keep at=null — never invented. */
export function buildTimeline(input: {
  createdAt: Date | null;
  assignedAt: Date | null;
  cancelledAt: Date | null;
  task: TaskLike | null | undefined;
  events: TaskEvents | undefined;
  status: string;
}): TimelineEntry[] {
  const out: TimelineEntry[] = [{ key: "PENDING", at: iso(input.createdAt) }];
  const t = input.task;
  if (t) {
    out.push({ key: "ASSIGNED", at: iso(input.assignedAt) });
    if (input.events?.acceptedAt) out.push({ key: "ACCEPTED", at: input.events.acceptedAt, note: input.events.acceptNote ?? null });
    if (t.startedAt) out.push({ key: "IN_PROGRESS", at: iso(t.startedAt) });
    for (const issue of input.events?.issues ?? []) out.push({ key: issue.type, at: issue.at, note: issue.note });
    if (t.approvalStatus === "REJECTED" && t.supervisorApprovedAt) out.push({ key: "RETURNED", at: iso(t.supervisorApprovedAt), note: t.supervisorNotes });
    if (t.endedAt) out.push({ key: "AWAITING_REVIEW", at: iso(t.endedAt) });
    if (t.approvalStatus === "APPROVED") out.push({ key: "COMPLETED", at: iso(t.supervisorApprovedAt), note: t.supervisorNotes });
  }
  if (input.status === "CANCELLED") out.push({ key: "CANCELLED", at: iso(input.cancelledAt) });
  return out.sort((a, b) => (a.at && b.at ? a.at.localeCompare(b.at) : 0));
}

@Injectable()
export class MobileConnectService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService, private readonly push: PushService) {}

  // ───────────────────────── helpers ─────────────────────────

  private async metas(kind: string, ids: string[]): Promise<Map<string, Json>> {
    if (!ids.length) return new Map();
    const rows = await this.db.adminRecord.findMany({ where: { kind, entityId: { in: [...new Set(ids)] } }, select: { entityId: true, code: true, data: true } });
    return new Map(rows.map(r => [r.entityId, { ...(r.data as Json), __code: r.code }]));
  }

  private async meta(db: Tx | PrismaService, kind: string, id: string): Promise<Json> {
    const row = await db.adminRecord.findUnique({ where: { kind_entityId: { kind, entityId: id } }, select: { data: true, code: true } });
    return row ? { ...(row.data as Json), __code: row.code } : {};
  }

  private async ownerOf(userId: string) {
    const owner = await this.db.owner.findUnique({ where: { userId }, select: { id: true, fullName: true } });
    if (!owner) throw new ForbiddenException("يجب ربط الحساب بملف مالك لدى الإدارة.");
    return owner;
  }

  private async workerOf(userId: string) {
    const worker = await this.db.worker.findUnique({ where: { userId }, select: { id: true, fullName: true, status: true } });
    if (!worker) throw new ForbiddenException("No worker profile is linked to this account");
    return worker;
  }

  private async notifyAdmins(db: Tx, title: string, body: string) {
    const admins = await db.user.findMany({ where: { role: Role.ADMIN, status: "ACTIVE" }, select: { id: true } });
    if (admins.length) await db.managementNotice.createMany({ data: admins.map(a => ({ recipientId: a.id, title, body })) });
  }

  // ───────────────────────── shared ─────────────────────────

  announcements() {
    return this.db.announcement.findMany({ orderBy: { publishedAt: "desc" }, take: 200 });
  }

  transport() {
    return this.db.busRoute.findMany({ orderBy: { name: "asc" } });
  }

  // ───────────────────────── owner ─────────────────────────

  async ownerProfile(userId: string) {
    const owner = await this.db.owner.findUnique({
      where: { userId },
      include: {
        user: { select: { email: true, phone: true, status: true, createdAt: true } },
        units: { orderBy: { number: "asc" } },
        vehicles: { orderBy: { createdAt: "desc" } },
        household: { include: { permissions: { select: { permission: true } }, user: { select: { email: true, status: true } } }, orderBy: { createdAt: "asc" } },
        _count: { select: { serviceRequests: true, complaints: true, qrInvites: true, payments: true } },
      },
    });
    if (!owner) throw new ForbiddenException("يجب ربط الحساب بملف مالك لدى الإدارة.");
    const m = await this.meta(this.db, "owners", owner.id);
    return {
      id: owner.id,
      fullName: owner.fullName,
      ownerCode: m.__code ?? m.code ?? null,
      email: owner.user.email,
      phone: owner.user.phone,
      secondaryPhone: m.secondaryPhone ?? null,
      status: owner.user.status,
      memberSince: owner.user.createdAt,
      nationality: m.nationality ?? null,
      nationalIdMasked: maskIdentity(m.nationalId),
      birthDate: m.birthDate ?? null,
      gender: m.gender ?? null,
      address: m.address ?? null,
      emergencyContactName: m.emergencyContactName ?? null,
      emergencyContact: m.emergencyContact ?? null,
      profilePhotoUrl: media(m.profilePhotoUrl),
      units: owner.units.map(u => ({ id: u.id, number: u.number, building: u.building, block: u.block, type: u.type })),
      vehicles: owner.vehicles.map(v => ({ id: v.id, plateNumber: v.plateNumber, color: v.color, model: v.model })),
      household: owner.household.map(h => ({ id: h.id, fullName: h.fullName, relationship: h.relationship, email: h.user.email, status: h.user.status, permissions: h.permissions.map(p => p.permission) })),
      counts: owner._count,
    };
  }

  async ownerProperties(userId: string) {
    const owner = await this.ownerOf(userId);
    const units = await this.db.unit.findMany({
      where: { ownerId: owner.id },
      include: { ownership: { where: { ownerId: owner.id }, orderBy: { validFrom: "desc" } } },
      orderBy: [{ block: "asc" }, { building: "asc" }, { number: "asc" }],
    });
    const metas = await this.metas("units", units.map(u => u.id));
    return units.map(u => {
      const m = metas.get(u.id) ?? {};
      const stint = u.ownership[0];
      return {
        id: u.id, number: u.number, building: u.building, block: u.block, type: u.type,
        code: m.__code ?? m.code ?? null, zone: m.zone ?? null, floor: m.floor ?? null,
        area: m.area ?? null, rooms: m.rooms ?? null, bathrooms: m.bathrooms ?? null, condition: m.condition ?? null,
        paymentPlan: m.paymentPlan ?? null, notes: m.notes ?? null,
        purchaseDate: iso(stint?.purchasedAt) ?? m.purchaseDate ?? null,
        deliveryDate: iso(stint?.deliveredAt) ?? m.deliveryDate ?? null,
        ownedSince: iso(stint?.validFrom),
        ownershipHistory: u.ownership.map(o => ({ validFrom: iso(o.validFrom), validTo: iso(o.validTo), purchasedAt: iso(o.purchasedAt), deliveredAt: iso(o.deliveredAt) })),
      };
    });
  }

  async ownerPayments(userId: string) {
    const owner = await this.ownerOf(userId);
    const rows = await this.db.payment.findMany({ where: { ownerId: owner.id }, orderBy: { dueDate: "desc" }, take: 500 });
    const metas = await this.metas("payments", rows.map(r => r.id));
    const now = Date.now();
    return rows.map(r => {
      const m = metas.get(r.id) ?? {};
      // A pending payment past its due date is reported as overdue; the stored status is preserved separately.
      const effectiveStatus = r.status === "PENDING" && +r.dueDate < now ? "OVERDUE" : r.status;
      return { id: r.id, amount: r.amount, dueDate: r.dueDate, paidAt: r.paidAt, status: r.status, effectiveStatus, reference: m.reference ?? null, description: m.description ?? null, receiptUrl: media(m.receiptUrl) };
    });
  }

  async ownerFinance(userId: string) {
    const payments = await this.ownerPayments(userId);
    const sum = (xs: typeof payments) => Math.round(xs.reduce((a, p) => a + (Number(p.amount) || 0), 0) * 100) / 100;
    const paid = payments.filter(p => p.status === "PAID");
    const overdue = payments.filter(p => p.effectiveStatus === "OVERDUE");
    const outstanding = payments.filter(p => p.status !== "PAID");
    const upcoming = outstanding.filter(p => p.effectiveStatus !== "OVERDUE").sort((a, b) => +new Date(a.dueDate) - +new Date(b.dueDate));
    return {
      summary: { total: sum(payments), paid: sum(paid), outstanding: sum(outstanding), overdue: sum(overdue), overdueCount: overdue.length, paidCount: paid.length, count: payments.length, nextDue: upcoming[0] ?? null },
      payments,
      onlinePayment: { available: false, reason: "لا توجد بوابة دفع إلكتروني مفعلة. يتم السداد عبر إدارة سايرين." },
    };
  }

  /** Owner service requests with an evidence-based stage and timeline. */
  async ownerRequests(userId: string, onlyId?: string) {
    const owner = await this.ownerOf(userId);
    const rows = await this.db.serviceRequest.findMany({
      where: { ownerId: owner.id, ...(onlyId ? { id: onlyId } : {}) },
      include: { serviceType: true, task: { include: { unit: true, worker: { select: { id: true, fullName: true, specialty: true } } } } },
      orderBy: { scheduledAt: "desc" },
      take: 200,
    });
    if (onlyId && !rows.length) throw new NotFoundException("الطلب غير موجود.");
    return this.enrichRequests(rows);
  }

  private async enrichRequests(rows: Array<Prisma.ServiceRequestGetPayload<{ include: { serviceType: true; task: { include: { unit: true; worker: { select: { id: true; fullName: true; specialty: true } } } } } }>>) {
    const requestIds = rows.map(r => r.id), taskIds = rows.flatMap(r => (r.task ? [r.task.id] : []));
    const [serviceMeta, taskMeta, workerMeta, logs] = await Promise.all([
      this.metas("services", requestIds),
      this.metas(TASK_EVENTS_KIND, taskIds),
      this.metas("workers", rows.flatMap(r => (r.task ? [r.task.worker.id] : []))),
      requestIds.length ? this.db.auditLog.findMany({
        where: { outcome: "SUCCESS", entityId: { in: [...requestIds, ...taskIds] }, action: { in: ["mobile.request.create", "services.create", "control.create", "services.assign", "operations.assign", "control.update", "services.cancel"] } },
        select: { action: true, entityId: true, occurredAt: true },
        orderBy: { occurredAt: "asc" },
      }) : Promise.resolve([] as { action: string; entityId: string | null; occurredAt: Date }[]),
    ]);
    const first = (id: string | undefined, actions: string[]) => (id ? logs.find(l => l.entityId === id && actions.includes(l.action))?.occurredAt ?? null : null);
    const now = Date.now();
    return rows.map(r => {
      const m = serviceMeta.get(r.id) ?? {}, t = r.task, ev = (t ? taskMeta.get(t.id) : undefined) as TaskEvents | undefined;
      const stage = requestStage(r.status, t, ev);
      const openIssues = (ev?.issues ?? []).filter(i => !i.resolvedAt);
      const deadline = m.deadline ? new Date(m.deadline) : r.scheduledAt;
      const done = stage === "COMPLETED" || stage === "CANCELLED";
      return {
        id: r.id, status: r.status, stage, scheduledAt: r.scheduledAt,
        serviceType: { id: r.serviceType.id, name: r.serviceType.name, category: r.serviceType.category },
        unitId: t?.unitId ?? m.unitId ?? null, unitNumber: t?.unit.number ?? m.unitNumber ?? null,
        description: m.description ?? null, priority: m.priority ?? null, attachments: Array.isArray(m.attachments) ? m.attachments : [],
        ownerReview: m.ownerReview ?? null,
        flags: { delayed: !done && (openIssues.some(i => i.type === "DELAY") || +deadline < now), blocked: !done && openIssues.some(i => i.type === "BLOCKED"), returned: t?.approvalStatus === "REJECTED" && !t.endedAt },
        task: t ? {
          id: t.id, startedAt: t.startedAt, endedAt: t.endedAt, approvalStatus: t.approvalStatus, supervisorNotes: t.supervisorNotes,
          beforePhotoUrl: media(t.beforePhotoUrl), afterPhotoUrl: media(t.afterPhotoUrl), notes: t.notes,
          ownerRating: t.ownerRating, ownerConfirmed: t.ownerConfirmed, acceptedAt: ev?.acceptedAt ?? null,
          // Only the authorised, non-sensitive worker identity is exposed to owners.
          worker: { fullName: t.worker.fullName, specialty: t.worker.specialty, code: workerMeta.get(t.worker.id)?.__code ?? null },
        } : null,
        issues: (ev?.issues ?? []).map(i => ({ type: i.type, note: i.note, at: i.at, resolvedAt: i.resolvedAt ?? null })),
        timeline: buildTimeline({
          createdAt: first(r.id, ["mobile.request.create", "services.create", "control.create"]),
          assignedAt: first(t?.id, ["services.assign", "operations.assign"]) ?? first(r.id, ["services.assign", "operations.assign", "control.update"]),
          cancelledAt: first(r.id, ["services.cancel"]),
          task: t, events: ev, status: r.status,
        }),
      };
    });
  }

  /** Aggregated, owner-scoped figures for the home dashboard. */
  async ownerDashboard(userId: string) {
    const owner = await this.ownerOf(userId);
    const now = new Date(), startOfDay = new Date(now), endOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0); endOfDay.setHours(23, 59, 59, 999);
    const [activeRequests, activeInvites, todayInvites, upcomingAppointments, upcomingBookings, unreadNotices, pendingParcels, openComplaints, overduePayments] = await Promise.all([
      this.db.serviceRequest.count({ where: { ownerId: owner.id, status: { in: ["PENDING", "ASSIGNED", "IN_PROGRESS"] } } }),
      this.db.qrInvite.count({ where: { ownerId: owner.id, status: "PENDING", validTo: { gte: now } } }),
      this.db.qrInvite.count({ where: { ownerId: owner.id, status: { in: ["PENDING", "USED"] }, validFrom: { lte: endOfDay }, validTo: { gte: startOfDay } } }),
      this.db.appointment.findMany({ where: { ownerId: owner.id, status: { in: ["PENDING", "CONFIRMED"] }, requestedAt: { gte: now } }, orderBy: { requestedAt: "asc" }, take: 3 }),
      this.db.facilityBooking.findMany({ where: { ownerId: owner.id, status: { in: ["PENDING", "CONFIRMED"] }, startsAt: { gte: now } }, include: { facility: { select: { name: true } } }, orderBy: { startsAt: "asc" }, take: 3 }),
      this.db.managementNotice.count({ where: { recipientId: userId, readAt: null } }),
      this.db.parcel.count({ where: { ownerId: owner.id, status: "PENDING" } }),
      this.db.complaint.count({ where: { ownerId: owner.id, status: { in: ["OPEN", "IN_PROGRESS"] } } }),
      this.db.payment.aggregate({ where: { ownerId: owner.id, status: { not: "PAID" }, dueDate: { lt: now } }, _sum: { amount: true }, _count: true }),
    ]);
    return {
      activeRequests, activeInvites, todayInvites, unreadNotices, pendingParcels, openComplaints,
      overdue: { amount: overduePayments._sum.amount ?? 0, count: overduePayments._count },
      upcomingAppointments, upcomingBookings: upcomingBookings.map(b => ({ id: b.id, facility: b.facility.name, startsAt: b.startsAt, endsAt: b.endsAt, status: b.status })),
    };
  }

  // ───────────────────────── staff ─────────────────────────

  async staffProfile(userId: string, role: Role) {
    const user = await this.db.user.findUnique({ where: { id: userId }, select: { email: true, phone: true, status: true, createdAt: true } });
    if (!user) throw new NotFoundException("Account not found");
    if (role === Role.WORKER) {
      const w = await this.db.worker.findUnique({ where: { userId }, include: { tasks: { select: { ownerRating: true, endedAt: true, approvalStatus: true } }, attendance: { orderBy: { checkInAt: "desc" }, take: 30 }, shifts: { where: { endsAt: { gte: new Date(Date.now() - 86400000) } }, orderBy: { startsAt: "asc" }, take: 10 } } });
      if (!w) throw new ForbiddenException("No worker profile is linked to this account");
      const m = await this.meta(this.db, "workers", w.id);
      const ratings = w.tasks.flatMap(t => (t.ownerRating == null ? [] : [t.ownerRating]));
      return {
        kind: "WORKER", fullName: w.fullName, employeeCode: m.__code ?? m.code ?? null, email: user.email, phone: w.phone ?? user.phone, status: w.status,
        nationality: m.nationality ?? null, specialty: w.specialty, skills: w.skills, profilePhotoUrl: media(m.profilePhotoUrl), memberSince: user.createdAt,
        stats: { totalTasks: w.tasks.length, completedTasks: w.tasks.filter(t => t.approvalStatus === "APPROVED").length, pendingReview: w.tasks.filter(t => t.approvalStatus === "PENDING").length, averageRating: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null, ratingsCount: ratings.length },
        onDuty: w.attendance.some(a => !a.checkOutAt),
        shifts: w.shifts.map(s => ({ id: s.id, startsAt: s.startsAt, endsAt: s.endsAt, status: s.status, notes: s.notes })),
        recentAttendance: w.attendance.slice(0, 10).map(a => ({ checkInAt: a.checkInAt, checkOutAt: a.checkOutAt })),
      };
    }
    const s = await this.db.securityStaff.findUnique({ where: { userId }, include: { shifts: { orderBy: { startedAt: "desc" }, take: 10 }, _count: { select: { patrols: true } } } });
    if (!s) throw new ForbiddenException("No security profile is linked to this account");
    const m = await this.meta(this.db, "security-staff", s.id);
    const current = s.shifts.find(x => !x.endedAt) ?? null;
    return {
      kind: "SECURITY", fullName: s.fullName, employeeCode: m.__code ?? m.code ?? null, email: user.email, phone: user.phone, status: user.status,
      nationality: m.nationality ?? null, assignedGate: m.gate ?? m.assignedGate ?? null, profilePhotoUrl: media(m.profilePhotoUrl), memberSince: user.createdAt,
      currentShift: current ? { id: current.id, startedAt: current.startedAt } : null,
      stats: { patrols: s._count.patrols, shifts: s.shifts.length },
      recentShifts: s.shifts.map(x => ({ id: x.id, startedAt: x.startedAt, endedAt: x.endedAt, handoverToName: x.handoverToName })),
    };
  }

  // ───────────────────────── security ─────────────────────────

  /** Exact unit-number lookup for gate staff. Returns only what is needed to route a visitor or parcel. */
  async unitLookup(number: string) {
    const n = number.trim();
    if (!n) throw new BadRequestException("Enter a unit number");
    const units = await this.db.unit.findMany({ where: { number: { equals: n, mode: "insensitive" } }, include: { owner: { select: { id: true, fullName: true } } }, take: 10 });
    return units.map(u => ({ id: u.id, number: u.number, building: u.building, block: u.block, type: u.type, occupied: !!u.ownerId, owner: u.owner ? { id: u.owner.id, fullName: u.owner.fullName } : null }));
  }

  /**
   * Read-only inspection of a scanned pass. Never consumes the invite: admission
   * still goes through POST /security/qr-invites/:id/verify, which is atomic and single-use.
   */
  async inspectInvite(rawCode: string) {
    const code = rawCode.trim();
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(code)) throw new BadRequestException("رمز QR غير صالح لتطبيق سايرين.");
    const invite = await this.db.qrInvite.findUnique({ where: { id: code }, include: { owner: { select: { id: true, fullName: true } }, visitorLog: true } });
    if (!invite) throw new NotFoundException("لا توجد دعوة مسجلة بهذا الرمز.");
    const m = await this.meta(this.db, "invitations", invite.id);
    const unit = m.unitId ? await this.db.unit.findUnique({ where: { id: m.unitId }, select: { id: true, number: true, building: true, block: true, ownerId: true } }) : null;
    const ownerMeta = await this.meta(this.db, "owners", invite.ownerId);
    const now = new Date();
    let verdict: "VALID" | "NOT_YET_VALID" | "EXPIRED" | "USED" | "CANCELLED" | "UNIT_CHANGED";
    if (invite.status === "USED") verdict = "USED";
    else if (invite.status === "CANCELLED") verdict = "CANCELLED";
    else if (invite.status === "EXPIRED" || now > invite.validTo) verdict = "EXPIRED";
    else if (now < invite.validFrom) verdict = "NOT_YET_VALID";
    else if (unit && unit.ownerId !== invite.ownerId) verdict = "UNIT_CHANGED";
    else verdict = "VALID";
    return {
      id: invite.id, verdict, canAdmit: verdict === "VALID",
      guestName: invite.guestName, guestPhone: m.guestPhone ?? null, plateNumber: m.plateNumber ?? null, purpose: m.purpose ?? null,
      maxGuests: invite.maxGuests, validFrom: invite.validFrom, validTo: invite.validTo, createdAt: invite.createdAt, usedAt: invite.usedAt,
      owner: { fullName: invite.owner.fullName, ownerCode: ownerMeta.__code ?? ownerMeta.code ?? null },
      unit: unit ? { id: unit.id, number: unit.number, building: unit.building, block: unit.block } : m.unitNumber ? { id: null, number: m.unitNumber, building: null, block: null } : null,
      visitorLog: invite.visitorLog ? { id: invite.visitorLog.id, enteredAt: invite.visitorLog.enteredAt, exitedAt: invite.visitorLog.exitedAt } : null,
    };
  }

  // ───────────────────────── worker ─────────────────────────

  async workerTasks(userId: string, scope: "active" | "all") {
    const worker = await this.workerOf(userId);
    const tasks = await this.db.task.findMany({
      where: { workerId: worker.id, ...(scope === "active" ? { endedAt: null, serviceRequest: { status: { notIn: ["COMPLETED", "CANCELLED"] } } } : {}) },
      include: { unit: true, serviceRequest: { include: { serviceType: true, owner: { select: { fullName: true } } } } },
      orderBy: { serviceRequest: { scheduledAt: "asc" } },
      take: 300,
    });
    const [serviceMeta, taskMeta] = await Promise.all([this.metas("services", tasks.map(t => t.serviceRequestId)), this.metas(TASK_EVENTS_KIND, tasks.map(t => t.id))]);
    const now = Date.now();
    return tasks.map(t => {
      const m = serviceMeta.get(t.serviceRequestId) ?? {}, ev = taskMeta.get(t.id) as TaskEvents | undefined;
      const stage = requestStage(t.serviceRequest.status, t, ev);
      const deadline = m.deadline ? new Date(m.deadline) : t.serviceRequest.scheduledAt;
      const done = stage === "COMPLETED" || stage === "CANCELLED";
      return {
        id: t.id, stage, requestStatus: t.serviceRequest.status, scheduledAt: t.serviceRequest.scheduledAt, deadline: m.deadline ?? null,
        service: { name: t.serviceRequest.serviceType.name, category: t.serviceRequest.serviceType.category },
        // Authorised unit information only: location and the resident's name for courtesy at the door.
        unit: { number: t.unit.number, building: t.unit.building, block: t.unit.block, type: t.unit.type },
        ownerName: t.serviceRequest.owner.fullName,
        description: m.description ?? null, priority: m.priority ?? null, attachments: Array.isArray(m.attachments) ? m.attachments : [],
        startedAt: t.startedAt, endedAt: t.endedAt, acceptedAt: ev?.acceptedAt ?? null,
        approvalStatus: t.approvalStatus, supervisorNotes: t.supervisorNotes, notes: t.notes,
        beforePhotoUrl: media(t.beforePhotoUrl), afterPhotoUrl: media(t.afterPhotoUrl),
        ownerRating: t.ownerConfirmed ? t.ownerRating : null, ownerReview: t.ownerConfirmed ? m.ownerReview ?? null : null,
        issues: (ev?.issues ?? []).map(i => ({ id: i.id, type: i.type, note: i.note, at: i.at, resolvedAt: i.resolvedAt ?? null })),
        delayed: !done && +deadline < now,
      };
    });
  }

  private async lockOwnTask(tx: Tx, workerId: string, taskId: string) {
    const task = await tx.task.findUnique({ where: { id: taskId }, include: { serviceRequest: { include: { serviceType: true, owner: { select: { userId: true } } } } } });
    // 404 for foreign tasks: never confirm that another crew's task exists.
    if (!task || task.workerId !== workerId) throw new NotFoundException("Task not found");
    if (["COMPLETED", "CANCELLED"].includes(task.serviceRequest.status)) throw new ConflictException("هذه المهمة مغلقة.");
    return task;
  }

  private async writeEvents(tx: Tx, taskId: string, events: TaskEvents) {
    const data = JSON.stringify(events);
    await tx.$executeRaw`INSERT INTO "AdminRecord" ("kind","entityId","code","data","updatedAt") VALUES (${TASK_EVENTS_KIND},${taskId},NULL,${data}::jsonb,CURRENT_TIMESTAMP) ON CONFLICT ("kind","entityId") DO UPDATE SET "data"=${data}::jsonb,"updatedAt"=CURRENT_TIMESTAMP`;
  }

  async acceptTask(userId: string, taskId: string, note?: string) {
    const worker = await this.workerOf(userId);
    if (worker.status !== "ACTIVE") throw new ForbiddenException("Worker profile is not active");
    const result = await this.db.$transaction(async tx => {
      const task = await this.lockOwnTask(tx, worker.id, taskId);
      const events = (await this.meta(tx, TASK_EVENTS_KIND, taskId)) as TaskEvents & Json;
      delete events.__code;
      if (events.acceptedAt) return { id: taskId, acceptedAt: events.acceptedAt, alreadyAccepted: true };
      if (task.endedAt) throw new ConflictException("تم تسليم المهمة بالفعل.");
      const acceptedAt = new Date().toISOString();
      await this.writeEvents(tx, taskId, { ...events, acceptedAt, acceptNote: note?.trim() || undefined });
      if (task.serviceRequest.status === "PENDING") await tx.serviceRequest.update({ where: { id: task.serviceRequestId }, data: { status: "ASSIGNED" } });
      await this.notifyAdmins(tx, "تم قبول مهمة", `${worker.fullName} • ${task.serviceRequest.serviceType.name}`);
      await tx.managementNotice.create({ data: { recipientId: task.serviceRequest.owner.userId, title: "تم قبول طلب الخدمة", body: task.serviceRequest.serviceType.name } });
      return { id: taskId, acceptedAt, alreadyAccepted: false, ownerUserId: task.serviceRequest.owner.userId, service: task.serviceRequest.serviceType.name };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!result.alreadyAccepted) {
      await this.audit.log({ actorId: userId, action: "mobile.task.accept", entityType: "Task", entityId: taskId, outcome: "SUCCESS" });
      if ("ownerUserId" in result && result.ownerUserId) await this.push.sendToUser(result.ownerUserId, "تم قبول طلب الخدمة", result.service ?? "", { type: "task_accept", taskId });
    }
    return { id: result.id, acceptedAt: result.acceptedAt, alreadyAccepted: result.alreadyAccepted };
  }

  async reportIssue(userId: string, taskId: string, dto: TaskIssueDto) {
    const worker = await this.workerOf(userId);
    const note = dto.note.trim();
    if (note.length < 3) throw new BadRequestException("اكتب وصفًا واضحًا للمشكلة.");
    if (dto.photoUrl) {
      const id = /^\/media\/([A-Za-z0-9_-]+)$/.exec(dto.photoUrl)?.[1];
      if (!id || !(await this.db.mediaAsset.findFirst({ where: { id, uploadedById: userId, mimeType: { in: ["image/jpeg", "image/png", "image/webp"] } }, select: { id: true } }))) {
        throw new BadRequestException("Task evidence must be an image uploaded by this account");
      }
    }
    const issue = { id: randomUUID(), type: dto.type, note, photoUrl: dto.photoUrl ?? null, at: new Date().toISOString(), resolvedAt: null };
    const result = await this.db.$transaction(async tx => {
      const task = await this.lockOwnTask(tx, worker.id, taskId);
      const events = (await this.meta(tx, TASK_EVENTS_KIND, taskId)) as TaskEvents & Json;
      delete events.__code;
      const issues = [...(events.issues ?? []), issue].slice(-50);
      await this.writeEvents(tx, taskId, { ...events, issues });
      const label = dto.type === "DELAY" ? "تأخير في مهمة" : dto.type === "BLOCKED" ? "مهمة متوقفة" : "مشكلة أثناء التنفيذ";
      await this.notifyAdmins(tx, label, `${worker.fullName} • ${task.serviceRequest.serviceType.name}: ${note.slice(0, 160)}`);
      // Residents are told about delays and blockers on their own request; technical notes stay with administration.
      if (dto.type !== "PROBLEM") await tx.managementNotice.create({ data: { recipientId: task.serviceRequest.owner.userId, title: dto.type === "DELAY" ? "تأخير في طلب الخدمة" : "طلب الخدمة متوقف مؤقتًا", body: note.slice(0, 300) } });
      return { ownerUserId: task.serviceRequest.owner.userId };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await this.audit.log({ actorId: userId, action: "mobile.task.issue", entityType: "Task", entityId: taskId, outcome: "SUCCESS", safeMetadata: { type: dto.type } });
    if (dto.type !== "PROBLEM") await this.push.sendToUser(result.ownerUserId, dto.type === "DELAY" ? "تأخير في طلب الخدمة" : "طلب الخدمة متوقف مؤقتًا", note.slice(0, 120), { type: "task_issue", taskId });
    return { taskId, issue };
  }
}
