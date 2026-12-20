import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit/audit.service';
import { ControlService } from './control.service';

type Row = Record<string, any>;
const account = { id: true, email: true, phone: true, status: true, role: true, mustChangePassword: true, createdAt: true } as const;
const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
const hours = (a?: Date | null, b?: Date | null) => (a && b ? (+b - +a) / 3600000 : null);
const monthKey = (d: Date) => d.toISOString().slice(0, 7);
const STAFF = ['owners', 'workers', 'security-staff'] as const;
type StaffKind = (typeof STAFF)[number];

/**
 * Read models for the admin web: one call per screen instead of the client
 * stitching dozens of list endpoints together. Every figure is computed from
 * stored rows; nothing here invents values. Writes stay in their existing
 * workflow services (assignment, review, booking status, QR verification).
 */
@Injectable()
export class AdminService {
  constructor(private readonly db: PrismaService, private readonly control: ControlService, private readonly audit: AuditService) {}

  private async metaOf(kind: string, id: string): Promise<Row> {
    const r = await this.db.$queryRaw<{ code: string | null; data: Row }[]>`SELECT "code","data" FROM "AdminRecord" WHERE "kind"=${kind} AND "entityId"=${id}`;
    return r[0] ? { ...r[0].data, code: r[0].code ?? undefined } : {};
  }

  private async lastSignIn(userId: string) {
    const s = await this.db.session.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
    return s?.createdAt ?? null;
  }

  /** Task state as staff talk about it, derived only from stored fields. */
  private taskState(status: string, approval: string | null | undefined, due: Date, now: Date) {
    if (status === 'COMPLETED' || status === 'CANCELLED') return status;
    if (approval === 'PENDING') return 'AWAITING_APPROVAL';
    if (approval === 'REJECTED') return 'RETURNED';
    if (due < now) return 'DELAYED';
    return status;
  }

  async commandCenter() {
    const now = new Date();
    const base = await this.control.dashboard();
    const sixMonths = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const [returned, appointments, bookings, trendRows, tasks, activity, announcements, pendingPay, overdueCount, unpaidPastDue] = await Promise.all([
      this.db.task.count({ where: { approvalStatus: 'REJECTED', serviceRequest: { status: { in: ['ASSIGNED', 'IN_PROGRESS'] } } } }),
      this.db.appointment.findMany({ where: { requestedAt: { gte: now }, status: { in: ['PENDING', 'CONFIRMED'] } }, include: { owner: { select: { id: true, fullName: true } } }, orderBy: { requestedAt: 'asc' }, take: 6 }),
      this.db.facilityBooking.findMany({ where: { startsAt: { gte: now }, status: { in: ['PENDING', 'CONFIRMED'] } }, include: { owner: { select: { id: true, fullName: true } }, facility: { select: { name: true } } }, orderBy: { startsAt: 'asc' }, take: 6 }),
      this.db.serviceRequest.findMany({ where: { scheduledAt: { gte: sixMonths } }, select: { scheduledAt: true, status: true } }),
      this.db.task.findMany({ select: { ownerRating: true, startedAt: true, endedAt: true, workerId: true, worker: { select: { fullName: true } }, serviceRequest: { select: { status: true } } } }),
      this.db.auditLog.findMany({ orderBy: { occurredAt: 'desc' }, take: 10, include: { actor: { select: { email: true, role: true } } } }),
      this.db.announcement.findMany({ orderBy: { publishedAt: 'desc' }, take: 4 }),
      this.db.payment.aggregate({ where: { status: 'PENDING' }, _sum: { amount: true }, _count: true }),
      this.db.payment.count({ where: { status: 'OVERDUE' } }),
      this.db.payment.aggregate({ where: { status: 'PENDING', dueDate: { lt: now } }, _sum: { amount: true }, _count: true }),
    ]);
    const months: { month: string; total: number; completed: number }[] = [];
    for (let i = 0; i < 6; i++) months.push({ month: monthKey(new Date(Date.UTC(sixMonths.getUTCFullYear(), sixMonths.getUTCMonth() + i, 1))), total: 0, completed: 0 });
    for (const r of trendRows) {
      const m = months.find(x => x.month === monthKey(r.scheduledAt));
      if (m) { m.total++; if (r.status === 'COMPLETED') m.completed++; }
    }
    const byWorker = new Map<string, { id: string; name: string; completed: number; active: number; ratings: number[]; durations: number[] }>();
    for (const t of tasks) {
      const w = byWorker.get(t.workerId) ?? { id: t.workerId, name: t.worker.fullName, completed: 0, active: 0, ratings: [], durations: [] };
      if (t.serviceRequest.status === 'COMPLETED') w.completed++;
      if (['ASSIGNED', 'IN_PROGRESS'].includes(t.serviceRequest.status)) w.active++;
      if (t.ownerRating != null) w.ratings.push(t.ownerRating);
      const h = hours(t.startedAt, t.endedAt); if (h != null) w.durations.push(h);
      byWorker.set(t.workerId, w);
    }
    const ratings = tasks.flatMap(t => (t.ownerRating == null ? [] : [t.ownerRating]));
    return {
      ...base,
      returned,
      trend: months,
      workerPerformance: [...byWorker.values()].map(w => ({ id: w.id, name: w.name, completed: w.completed, active: w.active, rating: avg(w.ratings), ratedTasks: w.ratings.length, averageHours: avg(w.durations) })).sort((a, b) => b.completed - a.completed || (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 6),
      satisfaction: { average: avg(ratings), rated: ratings.length, distribution: [1, 2, 3, 4, 5].map(n => ({ stars: n, count: ratings.filter(r => r === n).length })) },
      upcomingAppointments: appointments.map(a => ({ id: a.id, ownerId: a.owner.id, ownerName: a.owner.fullName, at: a.requestedAt, status: a.status, notes: a.notes })),
      upcomingBookings: bookings.map(b => ({ id: b.id, ownerId: b.owner.id, ownerName: b.owner.fullName, facility: b.facility.name, startsAt: b.startsAt, endsAt: b.endsAt, status: b.status })),
      activity: activity.map(a => ({ id: a.id, action: a.action, entityType: a.entityType, outcome: a.outcome, at: a.occurredAt, actor: a.actor?.email ?? null, actorRole: a.actor?.role ?? null })),
      announcements: announcements.map(a => ({ id: a.id, title: a.title, type: a.type, publishedAt: a.publishedAt })),
      payments: { paidThisMonth: base.paid, overdue: base.overdue, overdueCount, pending: pendingPay._sum.amount ?? 0, pendingCount: pendingPay._count, pastDueUnmarked: unpaidPastDue._sum.amount ?? 0, pastDueUnmarkedCount: unpaidPastDue._count },
    };
  }

  async ownerProfile(id: string) {
    const o = await this.db.owner.findUnique({
      where: { id },
      include: {
        user: { select: account },
        units: { include: { ownership: { include: { owner: { select: { id: true, fullName: true } } }, orderBy: { validFrom: 'desc' } } }, orderBy: { number: 'asc' } },
        ownershipStints: { include: { unit: true }, orderBy: { validFrom: 'desc' } },
        household: { include: { user: { select: { email: true, phone: true, status: true } }, permissions: { select: { permission: true } } } },
        vehicles: { orderBy: { createdAt: 'desc' } },
        payments: { orderBy: { dueDate: 'desc' } },
        serviceRequests: { orderBy: { scheduledAt: 'desc' }, include: { serviceType: { select: { name: true, category: true } }, task: { include: { unit: true, worker: { select: { id: true, fullName: true } } } } } },
        complaints: { orderBy: { createdAt: 'desc' } },
        appointments: { orderBy: { requestedAt: 'desc' } },
        qrInvites: { orderBy: { validFrom: 'desc' }, include: { visitorLog: true } },
        facilityBookings: { orderBy: { startsAt: 'desc' }, include: { facility: { select: { id: true, name: true } } } },
        parcels: { orderBy: { receivedAt: 'desc' } },
        residentCases: { orderBy: { createdAt: 'desc' }, include: { unit: true } },
        _count: { select: { communityPosts: true } },
      },
    });
    if (!o) throw new NotFoundException('Owner not found');
    const now = new Date();
    const [meta, unitMeta, serviceMeta, complaintMeta, paymentMeta, signIn, unitVisitors] = await Promise.all([
      this.metaOf('owners', id), this.control.meta(this.db, 'units'), this.control.meta(this.db, 'services'), this.control.meta(this.db, 'complaints'), this.control.meta(this.db, 'payments'),
      this.lastSignIn(o.userId),
      this.db.visitorLog.findMany({ where: { unitId: { in: o.units.map(u => u.id) }, qrInviteId: null }, orderBy: { enteredAt: 'desc' }, take: 100, include: { unit: true } }),
    ]);
    const { user, _count, ...owner } = o;
    const requests = o.serviceRequests.map(r => {
      const m = serviceMeta.get(r.id) ?? {};
      const due = m.deadline ? new Date(m.deadline) : r.scheduledAt;
      return { id: r.id, service: r.serviceType.name, category: r.serviceType.category, scheduledAt: r.scheduledAt, status: r.status, state: this.taskState(r.status, r.task?.approvalStatus, due, now), priority: m.priority ?? null, description: m.description ?? null, unit: r.task?.unit?.number ?? m.unitNumber ?? null,
        task: r.task ? { id: r.task.id, worker: r.task.worker, startedAt: r.task.startedAt, endedAt: r.task.endedAt, approvalStatus: r.task.approvalStatus, ownerRating: r.task.ownerRating, supervisorNotes: r.task.supervisorNotes, workerReport: r.task.notes, beforePhotoUrl: r.task.beforePhotoUrl, afterPhotoUrl: r.task.afterPhotoUrl } : null };
    });
    const ratings = o.serviceRequests.flatMap(r => (r.task?.ownerRating == null ? [] : [r.task.ownerRating]));
    const documents = [
      { key: 'idPhotoUrl', url: o.idPhotoUrl }, { key: 'contractUrl', url: o.contractUrl }, { key: 'documentUrl', url: meta.documentUrl },
      ...o.ownershipStints.filter(s => s.contractFileId).map(s => ({ key: 'ownershipContract', url: '/media/' + s.contractFileId, unit: s.unit.number })),
      ...o.payments.flatMap(p => (paymentMeta.get(p.id)?.receiptUrl ? [{ key: 'receiptUrl', url: paymentMeta.get(p.id)!.receiptUrl, reference: paymentMeta.get(p.id)!.reference ?? null }] : [])),
    ].filter(d => d.url);
    return {
      owner: { id: owner.id, fullName: owner.fullName, idPhotoUrl: owner.idPhotoUrl, contractUrl: owner.contractUrl, ...meta, age: meta.birthDate ? Math.floor((+now - +new Date(meta.birthDate)) / 31557600000) : null },
      account: { ...user, lastSignIn: signIn },
      summary: {
        units: o.units.length, household: o.household.length, vehicles: o.vehicles.length, openRequests: o.serviceRequests.filter(r => ['PENDING', 'ASSIGNED', 'IN_PROGRESS'].includes(r.status)).length,
        openComplaints: o.complaints.filter(c => c.status !== 'RESOLVED').length, invitations: o.qrInvites.length, bookings: o.facilityBookings.length, communityPosts: _count.communityPosts,
        paid: o.payments.filter(p => p.status === 'PAID').reduce((a, p) => a + p.amount, 0), overdue: o.payments.filter(p => p.status === 'OVERDUE').reduce((a, p) => a + p.amount, 0),
        pending: o.payments.filter(p => p.status === 'PENDING').reduce((a, p) => a + p.amount, 0), averageRating: avg(ratings),
      },
      units: o.units.map(u => ({ ...u, ...(unitMeta.get(u.id) ?? {}), id: u.id })),
      ownershipHistory: o.ownershipStints.map(s => ({ id: s.id, unitId: s.unitId, unit: s.unit.number, building: s.unit.building, block: s.unit.block, validFrom: s.validFrom, validTo: s.validTo, purchasedAt: s.purchasedAt, deliveredAt: s.deliveredAt, current: !s.validTo })),
      household: o.household.map(h => ({ id: h.id, fullName: h.fullName, relationship: h.relationship, email: h.user.email, phone: h.user.phone, status: h.user.status, permissions: h.permissions.map(p => p.permission), createdAt: h.createdAt })),
      vehicles: o.vehicles,
      payments: o.payments.map(p => ({ ...p, ...(paymentMeta.get(p.id) ?? {}), id: p.id, pastDue: p.status === 'PENDING' && p.dueDate < now })),
      requests,
      complaints: o.complaints.map(c => ({ ...c, ...(complaintMeta.get(c.id) ?? {}), id: c.id })),
      appointments: o.appointments,
      invitations: o.qrInvites.map(q => ({ id: q.id, guestName: q.guestName, maxGuests: q.maxGuests, createdAt: q.createdAt, validFrom: q.validFrom, validTo: q.validTo, usedAt: q.usedAt, status: q.status === 'PENDING' && q.validTo < now ? 'EXPIRED' : q.status, enteredAt: q.visitorLog?.enteredAt ?? null, exitedAt: q.visitorLog?.exitedAt ?? null, plateNumber: q.visitorLog?.plateNumber ?? null })),
      walkInVisitors: unitVisitors.map(v => ({ id: v.id, name: v.name, reason: v.reason, plateNumber: v.plateNumber, unit: v.unit?.number ?? null, enteredAt: v.enteredAt, exitedAt: v.exitedAt })),
      bookings: o.facilityBookings.map(b => ({ id: b.id, facility: b.facility.name, facilityId: b.facility.id, startsAt: b.startsAt, endsAt: b.endsAt, status: b.status, createdAt: b.createdAt })),
      parcels: o.parcels,
      residentCases: o.residentCases.map(c => ({ id: c.id, kind: c.kind, status: c.status, details: c.details, unit: c.unit.number, createdAt: c.createdAt })),
      documents,
    };
  }

  async unitProfile(id: string) {
    const u = await this.db.unit.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, fullName: true, user: { select: { phone: true, email: true } } } },
        ownership: { include: { owner: { select: { id: true, fullName: true } } }, orderBy: { validFrom: 'desc' } },
        tasks: { include: { worker: { select: { id: true, fullName: true } }, serviceRequest: { include: { serviceType: { select: { name: true, category: true } }, owner: { select: { id: true, fullName: true } } } } } },
        visitorLogs: { orderBy: { enteredAt: 'desc' }, take: 100 },
        residentCases: { orderBy: { createdAt: 'desc' }, include: { owner: { select: { fullName: true } } } },
      },
    });
    if (!u) throw new NotFoundException('Unit not found');
    const now = new Date();
    const [meta, serviceMeta] = await Promise.all([this.metaOf('units', id), this.control.meta(this.db, 'services')]);
    const linked = [...serviceMeta.entries()].filter(([, m]) => m.unitId === id).map(([k]) => k);
    const untasked = linked.length ? await this.db.serviceRequest.findMany({ where: { id: { in: linked }, task: null }, include: { serviceType: { select: { name: true, category: true } }, owner: { select: { id: true, fullName: true } } } }) : [];
    const requests = [
      ...u.tasks.map(t => ({ id: t.serviceRequestId, taskId: t.id, service: t.serviceRequest.serviceType.name, category: t.serviceRequest.serviceType.category, owner: t.serviceRequest.owner, worker: t.worker, scheduledAt: t.serviceRequest.scheduledAt, status: t.serviceRequest.status, approvalStatus: t.approvalStatus, startedAt: t.startedAt, endedAt: t.endedAt, ownerRating: t.ownerRating, state: this.taskState(t.serviceRequest.status, t.approvalStatus, serviceMeta.get(t.serviceRequestId)?.deadline ? new Date(serviceMeta.get(t.serviceRequestId)!.deadline) : t.serviceRequest.scheduledAt, now) })),
      ...untasked.map(r => ({ id: r.id, taskId: null, service: r.serviceType.name, category: r.serviceType.category, owner: r.owner, worker: null, scheduledAt: r.scheduledAt, status: r.status, approvalStatus: null, startedAt: null, endedAt: null, ownerRating: null, state: this.taskState(r.status, null, r.scheduledAt, now) })),
    ].sort((a, b) => +new Date(b.scheduledAt) - +new Date(a.scheduledAt));
    const { tasks, visitorLogs, residentCases, ownership, ...unit } = u;
    return {
      unit: { ...unit, ...meta, id: u.id },
      owner: u.owner ? { id: u.owner.id, fullName: u.owner.fullName, phone: u.owner.user.phone, email: u.owner.user.email } : null,
      ownership: ownership.map(s => ({ id: s.id, owner: s.owner, validFrom: s.validFrom, validTo: s.validTo, purchasedAt: s.purchasedAt, deliveredAt: s.deliveredAt, contractUrl: s.contractFileId ? '/media/' + s.contractFileId : null, current: !s.validTo })),
      requests,
      visitors: visitorLogs,
      residentCases: residentCases.map(c => ({ id: c.id, kind: c.kind, status: c.status, details: c.details, owner: c.owner.fullName, createdAt: c.createdAt })),
      activeTasks: requests.filter(r => ['ASSIGNED', 'IN_PROGRESS'].includes(r.status)).length,
    };
  }

  async staffProfile(kind: string, id: string) {
    if (kind === 'workers') {
      const w = await this.db.worker.findUnique({
        where: { id },
        include: {
          user: { select: account },
          attendance: { orderBy: { checkInAt: 'desc' }, take: 200 },
          shifts: { orderBy: { startsAt: 'desc' }, take: 100 },
          tasks: { include: { unit: true, serviceRequest: { include: { serviceType: { select: { name: true, category: true } }, owner: { select: { id: true, fullName: true } } } } } },
        },
      });
      if (!w) throw new NotFoundException('Worker not found');
      const now = new Date(), month = new Date(+now - 30 * 86400000);
      const [meta, serviceMeta, signIn] = await Promise.all([this.metaOf('workers', id), this.control.meta(this.db, 'services'), this.lastSignIn(w.userId)]);
      const tasks = w.tasks.map(t => {
        const m = serviceMeta.get(t.serviceRequestId) ?? {};
        return { id: t.id, requestId: t.serviceRequestId, service: t.serviceRequest.serviceType.name, owner: t.serviceRequest.owner, unit: t.unit.number, unitId: t.unitId, scheduledAt: t.serviceRequest.scheduledAt, status: t.serviceRequest.status, approvalStatus: t.approvalStatus, startedAt: t.startedAt, endedAt: t.endedAt, ownerRating: t.ownerRating, priority: m.priority ?? null, state: this.taskState(t.serviceRequest.status, t.approvalStatus, m.deadline ? new Date(m.deadline) : t.serviceRequest.scheduledAt, now) };
      }).sort((a, b) => +new Date(b.scheduledAt) - +new Date(a.scheduledAt));
      const ratings = tasks.flatMap(t => (t.ownerRating == null ? [] : [t.ownerRating]));
      const durations = w.tasks.flatMap(t => { const h = hours(t.startedAt, t.endedAt); return h == null ? [] : [h]; });
      const worked = w.attendance.filter(a => a.checkInAt >= month).reduce((s, a) => s + (hours(a.checkInAt, a.checkOutAt ?? now) ?? 0), 0);
      const { user, attendance, shifts, tasks: _t, ...worker } = w;
      return {
        kind, person: { ...worker, ...meta, age: meta.birthDate ? Math.floor((+now - +new Date(meta.birthDate)) / 31557600000) : null }, account: { ...user, lastSignIn: signIn },
        onDuty: attendance.some(a => !a.checkOutAt),
        performance: { assigned: tasks.length, completed: tasks.filter(t => t.status === 'COMPLETED').length, active: tasks.filter(t => ['ASSIGNED', 'IN_PROGRESS'].includes(t.status)).length, awaitingApproval: tasks.filter(t => t.approvalStatus === 'PENDING').length, returned: tasks.filter(t => t.approvalStatus === 'REJECTED').length, averageRating: avg(ratings), ratedTasks: ratings.length, averageHours: avg(durations), hoursLast30Days: Math.round(worked * 10) / 10 },
        tasks, attendance, shifts,
      };
    }
    if (kind === 'security-staff') {
      const s = await this.db.securityStaff.findUnique({
        where: { id },
        include: { user: { select: account }, shifts: { orderBy: { startedAt: 'desc' }, take: 100 }, patrols: { orderBy: { startedAt: 'desc' }, take: 100, include: { _count: { select: { visits: true } } } } },
      });
      if (!s) throw new NotFoundException('Security profile not found');
      const now = new Date();
      const [meta, signIn, incidents, emergencies] = await Promise.all([
        this.metaOf('security-staff', id), this.lastSignIn(s.userId),
        this.db.incident.findMany({ where: { reportedByUserId: s.userId }, orderBy: { createdAt: 'desc' }, take: 100 }),
        this.db.emergencyReport.findMany({ where: { acknowledgedBy: s.userId }, orderBy: { createdAt: 'desc' }, take: 100 }),
      ]);
      const { user, shifts, patrols, ...person } = s;
      return {
        kind, person: { ...person, ...meta, age: meta.birthDate ? Math.floor((+now - +new Date(meta.birthDate)) / 31557600000) : null }, account: { ...user, lastSignIn: signIn },
        onDuty: shifts.some(x => !x.endedAt),
        performance: { shifts: shifts.length, patrols: patrols.length, checkpointVisits: patrols.reduce((a, p) => a + p._count.visits, 0), incidentsReported: incidents.length, emergenciesHandled: emergencies.length, shiftHours: Math.round(shifts.reduce((a, x) => a + (hours(x.startedAt, x.endedAt ?? now) ?? 0), 0) * 10) / 10 },
        shifts, patrols: patrols.map(p => ({ id: p.id, startedAt: p.startedAt, endedAt: p.endedAt, status: p.status, notes: p.notes, visits: p._count.visits })), incidents, emergencies,
      };
    }
    throw new NotFoundException('Unknown staff type');
  }

  async taskDetail(id: string) {
    const t = await this.db.task.findUnique({
      where: { id },
      include: {
        unit: true, worker: { select: { id: true, fullName: true, specialty: true, user: { select: { phone: true } } } },
        supervisorApprovedBy: { select: { email: true } },
        serviceRequest: { include: { serviceType: true, owner: { select: { id: true, fullName: true, user: { select: { phone: true } } } } } },
        _count: { select: { locationPings: true } },
      },
    });
    if (!t) throw new NotFoundException('Task not found');
    const [meta, history] = await Promise.all([
      this.metaOf('services', t.serviceRequestId),
      this.db.auditLog.findMany({ where: { OR: [{ entityId: t.id }, { entityId: t.serviceRequestId }] }, orderBy: { occurredAt: 'asc' }, include: { actor: { select: { email: true, role: true } } } }),
    ]);
    const now = new Date();
    return {
      id: t.id, requestId: t.serviceRequestId, service: t.serviceRequest.serviceType.name, category: t.serviceRequest.serviceType.category,
      owner: { id: t.serviceRequest.owner.id, fullName: t.serviceRequest.owner.fullName, phone: t.serviceRequest.owner.user.phone },
      unit: { id: t.unit.id, number: t.unit.number, building: t.unit.building, block: t.unit.block },
      worker: { id: t.worker.id, fullName: t.worker.fullName, specialty: t.worker.specialty, phone: t.worker.user.phone },
      scheduledAt: t.serviceRequest.scheduledAt, confirmedTime: t.confirmedTime, priority: meta.priority ?? null, deadline: meta.deadline ?? null, description: meta.description ?? null,
      status: t.serviceRequest.status, state: this.taskState(t.serviceRequest.status, t.approvalStatus, meta.deadline ? new Date(meta.deadline) : t.serviceRequest.scheduledAt, now),
      startedAt: t.startedAt, endedAt: t.endedAt, checklist: t.checklist, beforePhotoUrl: t.beforePhotoUrl, afterPhotoUrl: t.afterPhotoUrl, workerReport: t.notes,
      approvalStatus: t.approvalStatus, supervisor: t.supervisorApprovedBy?.email ?? null, supervisorApprovedAt: t.supervisorApprovedAt, supervisorNotes: t.supervisorNotes,
      ownerRating: t.ownerRating, ownerConfirmed: t.ownerConfirmed, locationPings: t._count.locationPings,
      history: history.map(h => ({ id: h.id, action: h.action, outcome: h.outcome, at: h.occurredAt, actor: h.actor?.email ?? null, actorRole: h.actor?.role ?? null })),
    };
  }

  async setAccountStatus(kind: string, id: string, status: string, actorId: string) {
    if (!STAFF.includes(kind as StaffKind)) throw new BadRequestException('Unknown profile type');
    if (status !== 'ACTIVE' && status !== 'SUSPENDED') throw new BadRequestException('Status must be ACTIVE or SUSPENDED');
    const result = await this.db.$transaction(async tx => {
      const rec = kind === 'owners' ? await tx.owner.findUnique({ where: { id } }) : kind === 'workers' ? await tx.worker.findUnique({ where: { id } }) : await tx.securityStaff.findUnique({ where: { id } });
      if (!rec) throw new NotFoundException('Profile not found');
      const user = await tx.user.findUniqueOrThrow({ where: { id: rec.userId } });
      if (user.status === status) throw new ConflictException(status === 'ACTIVE' ? 'Account is already active' : 'Account is already suspended');
      await tx.user.update({ where: { id: user.id }, data: { status: status as 'ACTIVE' | 'SUSPENDED' } });
      if (kind === 'workers') await tx.worker.update({ where: { id }, data: { status: status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE' } });
      if (status === 'SUSPENDED') await tx.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      return { userId: user.id };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await this.audit.log({ actorId, action: status === 'SUSPENDED' ? 'accounts.suspend' : 'accounts.reactivate', entityType: kind, entityId: id, outcome: 'SUCCESS', safeMetadata: { userId: result.userId } });
    return { success: true, status };
  }

  /** Replaces only the profile photo of an owner or staff member. The file must be an image uploaded by an administrator. */
  async setPhoto(kind: string, id: string, url: string | null, actorId: string) {
    if (!STAFF.includes(kind as StaffKind)) throw new BadRequestException('Unknown profile type');
    const exists = kind === 'owners' ? await this.db.owner.count({ where: { id } }) : kind === 'workers' ? await this.db.worker.count({ where: { id } }) : await this.db.securityStaff.count({ where: { id } });
    if (!exists) throw new NotFoundException('Profile not found');
    if (url) {
      if (!/^\/media\/[a-zA-Z0-9_-]+$/.test(url)) throw new BadRequestException('Upload the photo first');
      const asset = await this.db.mediaAsset.findFirst({ where: { id: url.slice(7), uploadedBy: { role: 'ADMIN' } }, select: { mimeType: true } });
      if (!asset || !asset.mimeType.startsWith('image/')) throw new BadRequestException('The profile photo must be an image uploaded by administration');
    }
    const patch = JSON.stringify({ profilePhotoUrl: url });
    await this.db.$executeRaw`INSERT INTO "AdminRecord" ("kind","entityId","code","data","updatedAt") VALUES (${kind},${id},NULL,${patch}::jsonb,CURRENT_TIMESTAMP) ON CONFLICT ("kind","entityId") DO UPDATE SET "data"="AdminRecord"."data" || ${patch}::jsonb,"updatedAt"=CURRENT_TIMESTAMP`;
    await this.audit.log({ actorId, action: 'control.update', entityType: kind, entityId: id, outcome: 'SUCCESS', safeMetadata: { field: 'profilePhotoUrl' } });
    return { success: true, profilePhotoUrl: url };
  }

  async reports(fromRaw?: string, toRaw?: string) {
    const to = toRaw ? new Date(toRaw + 'T23:59:59.999Z') : new Date();
    const from = fromRaw ? new Date(fromRaw + 'T00:00:00.000Z') : new Date(+to - 365 * 86400000);
    if (!Number.isFinite(+from) || !Number.isFinite(+to) || from > to) throw new BadRequestException('Choose a valid date range');
    const range = { gte: from, lte: to };
    const db = this.db;
    const [units, owners, requests, complaints, complaintMeta, bookings, appointments, payments, visitors, invites, incidents, emergencies, audit, attendance] = await Promise.all([
      db.unit.findMany({ select: { type: true, ownerId: true, block: true, building: true } }),
      db.owner.count(),
      db.serviceRequest.findMany({ where: { scheduledAt: range }, select: { scheduledAt: true, status: true, serviceType: { select: { name: true, category: true } }, task: { select: { ownerRating: true, startedAt: true, endedAt: true, approvalStatus: true, worker: { select: { id: true, fullName: true } } } } } }),
      db.complaint.findMany({ where: { createdAt: range }, select: { id: true, status: true, createdAt: true } }),
      this.control.meta(db, 'complaints'),
      db.facilityBooking.findMany({ where: { startsAt: range }, select: { status: true, startsAt: true, endsAt: true, facility: { select: { name: true } } } }),
      db.appointment.findMany({ where: { requestedAt: range }, select: { status: true, requestedAt: true } }),
      db.payment.findMany({ where: { dueDate: range }, select: { status: true, amount: true, dueDate: true, paidAt: true } }),
      db.visitorLog.findMany({ where: { enteredAt: range }, select: { enteredAt: true, exitedAt: true, qrInviteId: true } }),
      db.qrInvite.findMany({ where: { createdAt: range }, select: { createdAt: true, status: true, validTo: true } }),
      db.incident.findMany({ where: { createdAt: range }, select: { severity: true, status: true } }),
      db.emergencyReport.findMany({ where: { createdAt: range }, select: { category: true, status: true } }),
      db.auditLog.groupBy({ by: ['action', 'outcome'], where: { occurredAt: range }, _count: { _all: true } }),
      db.attendance.findMany({ where: { checkInAt: range }, select: { workerId: true, checkInAt: true, checkOutAt: true } }),
    ]);
    const count = <T>(xs: T[], key: (x: T) => string) => Object.entries(xs.reduce<Record<string, number>>((a, x) => { const k = key(x) || '—'; a[k] = (a[k] ?? 0) + 1; return a; }, {})).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
    const byMonth = <T>(xs: T[], date: (x: T) => Date | null | undefined) => count(xs.filter(x => date(x)), x => monthKey(date(x)!)).sort((a, b) => a.name.localeCompare(b.name));
    const services = new Map<string, { name: string; category: string; requests: number; completed: number; ratings: number[] }>();
    const workers = new Map<string, { id: string; name: string; tasks: number; completed: number; returned: number; ratings: number[]; durations: number[] }>();
    for (const r of requests) {
      const s = services.get(r.serviceType.name) ?? { name: r.serviceType.name, category: r.serviceType.category, requests: 0, completed: 0, ratings: [] };
      s.requests++; if (r.status === 'COMPLETED') s.completed++; if (r.task?.ownerRating != null) s.ratings.push(r.task.ownerRating);
      services.set(s.name, s);
      if (r.task) {
        const w = workers.get(r.task.worker.id) ?? { id: r.task.worker.id, name: r.task.worker.fullName, tasks: 0, completed: 0, returned: 0, ratings: [], durations: [] };
        w.tasks++; if (r.status === 'COMPLETED') w.completed++; if (r.task.approvalStatus === 'REJECTED') w.returned++;
        if (r.task.ownerRating != null) w.ratings.push(r.task.ownerRating);
        const h = hours(r.task.startedAt, r.task.endedAt); if (h != null) w.durations.push(h);
        workers.set(w.id, w);
      }
    }
    const sum = (xs: { amount: number }[]) => Math.round(xs.reduce((a, x) => a + x.amount, 0) * 100) / 100;
    return {
      range: { from, to },
      property: { units: units.length, owned: units.filter(u => u.ownerId).length, unowned: units.filter(u => !u.ownerId).length, owners, byType: count(units, u => u.type), byBlock: count(units, u => u.block ?? '') },
      requests: { total: requests.length, byStatus: count(requests, r => r.status), byMonth: byMonth(requests, r => r.scheduledAt), byCategory: count(requests, r => r.serviceType.category) },
      services: [...services.values()].map(s => ({ name: s.name, category: s.category, requests: s.requests, completed: s.completed, rating: avg(s.ratings) })).sort((a, b) => b.requests - a.requests),
      workers: [...workers.values()].map(w => ({ id: w.id, name: w.name, tasks: w.tasks, completed: w.completed, returned: w.returned, rating: avg(w.ratings), averageHours: avg(w.durations), attendanceDays: new Set(attendance.filter(a => a.workerId === w.id).map(a => a.checkInAt.toISOString().slice(0, 10))).size })).sort((a, b) => b.completed - a.completed),
      complaints: { total: complaints.length, byStatus: count(complaints, c => c.status), byDirection: count(complaints, c => complaintMeta.get(c.id)?.direction ?? 'FROM_OWNER'), byMonth: byMonth(complaints, c => c.createdAt) },
      bookings: { total: bookings.length, byStatus: count(bookings, b => b.status), byFacility: count(bookings, b => b.facility.name), hoursBooked: Math.round(bookings.filter(b => b.status === 'CONFIRMED').reduce((a, b) => a + (hours(b.startsAt, b.endsAt) ?? 0), 0) * 10) / 10 },
      appointments: { total: appointments.length, byStatus: count(appointments, a => a.status), byMonth: byMonth(appointments, a => a.requestedAt) },
      payments: { total: payments.length, paid: sum(payments.filter(p => p.status === 'PAID')), pending: sum(payments.filter(p => p.status === 'PENDING')), overdue: sum(payments.filter(p => p.status === 'OVERDUE')), byStatus: count(payments, p => p.status), byMonth: Object.values(payments.reduce<Record<string, { name: string; paid: number; due: number }>>((a, p) => { const k = monthKey(p.dueDate); a[k] ??= { name: k, paid: 0, due: 0 }; a[k].due += p.amount; if (p.status === 'PAID') a[k].paid += p.amount; return a; }, {})).sort((a, b) => a.name.localeCompare(b.name)) },
      security: { visitors: visitors.length, viaQr: visitors.filter(v => v.qrInviteId).length, walkIn: visitors.filter(v => !v.qrInviteId).length, stillInside: visitors.filter(v => !v.exitedAt).length, visitorsByMonth: byMonth(visitors, v => v.enteredAt), invitations: invites.length, invitationsByStatus: count(invites, q => (q.status === 'PENDING' && q.validTo < new Date() ? 'EXPIRED' : q.status)), invitationsByMonth: byMonth(invites, q => q.createdAt), incidentsBySeverity: count(incidents, i => i.severity), incidentsByStatus: count(incidents, i => i.status), emergenciesByCategory: count(emergencies, e => e.category), emergenciesByStatus: count(emergencies, e => e.status) },
      audit: { total: audit.reduce((a, x) => a + x._count._all, 0), failures: audit.filter(a => a.outcome !== 'SUCCESS').reduce((a, x) => a + x._count._all, 0), byAction: audit.reduce<Record<string, number>>((a, x) => { a[x.action] = (a[x.action] ?? 0) + x._count._all; return a; }, {}) },
    };
  }

  /** Cross-entity search for the top bar: names, reference numbers, unit numbers, emails, phones. */
  async search(q: string) {
    const term = (q ?? '').trim();
    if (term.length < 2) return [];
    const like = { contains: term, mode: 'insensitive' as const };
    const codes = await this.db.$queryRaw<{ kind: string; entityId: string; code: string }[]>`SELECT "kind","entityId","code" FROM "AdminRecord" WHERE "code" ILIKE ${'%' + term + '%'} LIMIT 20`;
    const codeIds = (k: string) => codes.filter(c => c.kind === k).map(c => c.entityId);
    const [owners, units, workers, guards] = await Promise.all([
      this.db.owner.findMany({ where: { OR: [{ fullName: like }, { user: { email: like } }, { user: { phone: like } }, { id: { in: codeIds('owners') } }] }, select: { id: true, fullName: true, user: { select: { email: true } } }, take: 8 }),
      this.db.unit.findMany({ where: { OR: [{ number: like }, { building: like }, { block: like }, { id: { in: codeIds('units') } }] }, select: { id: true, number: true, building: true, block: true, owner: { select: { fullName: true } } }, take: 8 }),
      this.db.worker.findMany({ where: { OR: [{ fullName: like }, { specialty: like }, { user: { email: like } }, { id: { in: codeIds('workers') } }] }, select: { id: true, fullName: true, specialty: true }, take: 6 }),
      this.db.securityStaff.findMany({ where: { OR: [{ fullName: like }, { user: { email: like } }, { id: { in: codeIds('security-staff') } }] }, select: { id: true, fullName: true }, take: 4 }),
    ]);
    return [
      ...owners.map(o => ({ type: 'owner', id: o.id, title: o.fullName, subtitle: o.user.email, href: '/owners/' + o.id })),
      ...units.map(u => ({ type: 'unit', id: u.id, title: u.number, subtitle: [u.building, u.block, u.owner?.fullName].filter(Boolean).join(' / '), href: '/units/' + u.id })),
      ...workers.map(w => ({ type: 'worker', id: w.id, title: w.fullName, subtitle: w.specialty, href: '/workers/' + w.id })),
      ...guards.map(g => ({ type: 'security', id: g.id, title: g.fullName, subtitle: '', href: '/security/staff/' + g.id })),
    ];
  }
}
